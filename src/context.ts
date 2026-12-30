import type { Outcome } from "./domain";
import { link, time, stale } from "./identity";
import type { Assignment } from "./graph";

export type Source = Outcome["contexts"][number];
export type Managed = Source & Required<Pick<Source, "policy" | "content">>;
export const governed = (o: Outcome) =>
  o.contexts.some((c) => c.policy && c.approved) ||
  o.packets.some(
    (p) =>
      p.grants !== undefined ||
      !!p.requiredTopics?.length ||
      o.contexts.some((c) => c.policy && p.contextIds.includes(c.id)),
  );
export const managed = (c: Source): c is Managed => !!c.policy && !!c.content;
const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
export function version(o: Outcome, previous?: Source): Managed {
  return {
    ...link(o),
    title: previous?.title ?? "",
    version: "",
    owner: previous?.owner ?? "",
    authority: previous?.authority ?? "",
    reference: previous?.reference ?? "",
    priority: previous?.priority ?? "",
    approved: false,
    reviewedAt: null,
    freshDays: previous?.freshDays ?? null,
    conflict: "",
    applicability: previous?.applicability ?? "",
    access: previous?.access ?? "",
    policy: {
      kind: previous?.policy?.kind ?? "Policy",
      topic: previous?.policy?.topic ?? "",
      previous: previous?.id ?? null,
      provenance: previous?.policy?.provenance ?? "",
      trust: previous?.policy?.trust ?? "",
      distribution: "Restricted",
      effectiveAt: null,
      expiresAt: null,
      approver: "",
    },
    content: { rule: previous?.content?.rule ?? "", localNotes: "" },
  };
}
export function missing(c: Managed) {
  const values = {
    name: c.title,
    version: c.version,
    owner: c.owner,
    type: c.policy.kind,
    "source reference": c.reference,
    provenance: c.policy.provenance,
    authority: c.authority,
    "trust basis": c.policy.trust,
    "policy topic": c.policy.topic,
    applicability: c.applicability,
    "access conditions": c.access,
    instruction: c.content.rule,
    approver: c.policy.approver,
  };
  const result = Object.entries(values)
    .filter(([, value]) => !value.trim())
    .map(([name]) => name);
  if (!Number.isSafeInteger(Number(c.priority)) || Number(c.priority) < 1)
    result.push("positive priority");
  if (!c.freshDays || !Number.isSafeInteger(c.freshDays) || c.freshDays < 1)
    result.push("positive review interval");
  if (!Number.isFinite(time(c.policy.effectiveAt, true)))
    result.push("effective date");
  if (
    c.policy.expiresAt &&
    !(time(c.policy.expiresAt, true) > time(c.policy.effectiveAt, true))
  )
    result.push("expiry after start");
  return result;
}
export function sourceState(o: Outcome, c: Source, clock: number) {
  if (
    o.contexts.some(
      (n) =>
        n.policy?.previous === c.id &&
        n.approved &&
        time(n.policy.effectiveAt) <= clock,
    )
  )
    return "Superseded";
  if (!managed(c)) return "Needs classification";
  if (!c.approved) return "Draft";
  if (missing(c).length) return "Incomplete";
  if (time(c.policy.effectiveAt) > clock) return "Scheduled";
  if (c.policy.expiresAt && time(c.policy.expiresAt) <= clock) return "Expired";
  if (stale(c, clock)) return "Review overdue";
  return "Approved";
}
export function approve(o: Outcome, c: Managed, clock: number) {
  const needs = missing(c);
  if (needs.length) throw Error("Complete " + needs.join(", ") + ".");
  if (c.approved) throw Error("Create a new version.");
  if (
    o.contexts.some(
      (s) =>
        s.id !== c.id &&
        s.approved &&
        (s.id === c.policy.previous ||
          normalize(s.reference) === normalize(c.reference)) &&
        normalize(s.version) === normalize(c.version),
    )
  )
    throw Error("Use a distinct version for this reference.");
  if (
    c.policy.previous &&
    o.contexts.some(
      (s) => s.approved && s.policy?.previous === c.policy.previous,
    )
  )
    throw Error("Revise the latest approved version.");
  c.approved = true;
  c.reviewedAt = c.updatedAt = new Date(clock).toISOString();
}
export function grant(p: Assignment, id: string, reason: string, by: string) {
  if (!p.contextIds.includes(id)) p.contextIds.push(id);
  p.grants = [
    ...(p.grants ?? []).filter((g) => g.sourceId !== id),
    {
      sourceId: id,
      role: p.role,
      scope: p.scope,
      reason,
      by,
      actor: p.actor ?? "",
      owner: p.owner,
    },
  ];
}
export function detach(p: Assignment, id: string) {
  p.contextIds = p.contextIds.filter((x) => x !== id);
  p.grants = p.grants?.filter((g) => g.sourceId !== id);
  p.rulings = p.rulings?.filter((r) => !r.sourceIds.includes(id));
}
export function resolveGroup(
  p: Assignment,
  sources: Managed[],
  winner: string,
  by: string,
  reason: string,
  clock: number,
) {
  if (!sources.some((c) => c.id === winner) || !by.trim() || !reason.trim())
    throw Error("Choose a governing version and name the reviewer and reason.");
  p.rulings = [
    ...(p.rulings ?? []),
    {
      sourceIds: sources.map((c) => c.id).sort(),
      winner,
      by,
      reason,
      date: new Date(clock).toISOString(),
    },
  ];
}
export function inspect(o: Outcome, p: Assignment, clock: number) {
  const issues: string[] = [],
    groups = new Map<string, Managed[]>(),
    included: Managed[] = [];
  if (!p.contextIds.length) issues.push("Missing required context");
  for (const id of p.contextIds) {
    const c = o.contexts.find((x) => x.id === id);
    if (!c) {
      issues.push("Missing linked source");
      continue;
    }
    const state = sourceState(o, c, clock);
    if (state !== "Approved" || !managed(c)) {
      issues.push(c.title + " · " + state);
      continue;
    }
    const g = p.grants?.find((x) => x.sourceId === id);
    if (
      !p.actor ||
      !p.owner.trim() ||
      !g?.reason.trim() ||
      !g.by.trim() ||
      g.actor !== p.actor ||
      g.role !== p.role ||
      g.scope !== p.scope ||
      g.owner !== p.owner
    )
      issues.push(c.title + " · confirm applicability and access");
    if (
      c.policy.distribution === "Restricted" ||
      (c.policy.distribution === "Human only" && p.actor !== "Human")
    )
      issues.push(c.title + " · access restricted");
    const topic = normalize(c.policy.topic);
    groups.set(topic, [...(groups.get(topic) ?? []), c]);
  }
  for (const topic of new Set(p.requiredTopics?.map(normalize))) {
    if (!groups.has(topic)) issues.push("Missing required topic · " + topic);
  }
  if (p.requiredTopics?.length)
    for (const topic of groups.keys()) {
      if (!p.requiredTopics.some((t) => normalize(t) === topic))
        issues.push("Outside required topics · " + topic);
    }
  const conflicts: { topic: string; sources: Managed[] }[] = [];
  const decisions: NonNullable<Assignment["rulings"]> = [];
  for (const [topic, sources] of groups) {
    sources.sort(rank);
    const ids = sources
      .map((c) => c.id)
      .sort()
      .join();
    const disagreement =
      new Set(sources.map((c) => c.content.rule.trim())).size > 1 ||
      sources.filter((c) => Number(c.priority) === Number(sources[0].priority))
        .length > 1;
    if (disagreement) {
      const resolution = p.rulings?.findLast(
        (r) =>
          r.sourceIds.slice().sort().join() === ids &&
          r.reason.trim() &&
          r.by.trim() &&
          time(r.date) <= clock,
      );
      const winner = sources.find((c) => c.id === resolution?.winner);
      if (!winner || !resolution) {
        conflicts.push({ topic, sources });
        issues.push("Unresolved conflict · " + topic);
        continue;
      }
      included.push(winner);
      decisions.push(resolution);
    } else included.push(sources[0]);
  }
  return { issues, conflicts, included: included.sort(rank), decisions };
}
function rank(a: Source, b: Source) {
  return Number(a.priority) - Number(b.priority) || a.id.localeCompare(b.id);
}
export function contextBlockers(o: Outcome, clock: number) {
  if (!governed(o)) return [];
  if (!o.packets.length) return ["Assign a responsible role before work."];
  return o.packets.flatMap((p) =>
    inspect(o, p, clock).issues.map(
      (issue) => (p.role || "Assignment") + " · " + issue,
    ),
  );
}
export function affected(rows: Outcome[], o: Outcome, c: Source) {
  return rows
    .filter((x) => x.type === o.type)
    .flatMap((x) =>
      x.packets
        .filter((p) =>
          x.contexts.some(
            (s) =>
              p.contextIds.includes(s.id) &&
              (x.id === o.id
                ? s.id === c.id
                : !!c.reference.trim() &&
                  s.reference.trim() === c.reference.trim()),
          ),
        )
        .map((p) => ({ outcome: x.title, role: p.role, local: o.id === x.id })),
    );
}
