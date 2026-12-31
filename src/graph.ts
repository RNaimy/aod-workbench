import { contextBlockers } from "./context";
import { independent, outsideAssignments, link, type Outcome } from "./domain";

export type Assignment = Outcome["packets"][number];
export type Edge = NonNullable<Outcome["edges"]>[number];
export const label = (p: Assignment) => p.role.trim() || p.id.slice(0, 8);

export function connect(
  o: Outcome,
  from: string,
  to: string,
  handoff: string,
): Edge {
  return { ...link(o), schema: 2, from, to, handoff: handoff.trim() };
}

// A structural error makes the graph unsafe to store, even in a draft.
export function topology(o: Outcome) {
  const nodes = new Map(o.packets.map((p) => [p.id, p]));
  const next = new Map(o.packets.map((p) => [p.id, new Set<string>()]));
  const counts = new Map(o.packets.map((p) => [p.id, 0]));
  for (const { from, to, handoff } of o.edges ?? []) {
    const outgoing = next.get(from);
    if (!outgoing || !nodes.has(to))
      throw Error("Choose two assignments from this outcome.");
    if (from === to) throw Error("An assignment cannot depend on itself.");
    if (outgoing.has(to)) throw Error("This connection already exists.");
    if (!handoff.trim()) throw Error("Describe the handoff before connecting.");
    outgoing.add(to);
    counts.set(to, (counts.get(to) ?? 0) + 1);
  }
  const queue = o.packets
    .filter((p) => !counts.get(p.id))
    .map((p) => p.id)
    .sort();
  const ordered: Assignment[] = [];
  const depth = new Map<string, number>();
  while (queue.length) {
    const id = queue.shift() as string;
    ordered.push(nodes.get(id) as Assignment);
    for (const dest of next.get(id) ?? []) {
      depth.set(dest, Math.max(depth.get(dest) ?? 0, (depth.get(id) ?? 0) + 1));
      const n = (counts.get(dest) ?? 0) - 1;
      counts.set(dest, n);
      if (!n) {
        queue.push(dest);
        queue.sort();
      }
    }
  }
  if (ordered.length !== nodes.size) {
    const seen = new Map<string, number>(),
      path: string[] = [];
    let id = o.packets.find((p) => counts.get(p.id))?.id as string;
    while (!seen.has(id)) {
      seen.set(id, path.length);
      path.push(id);
      const incoming = o.edges?.find((e) => e.to === id && counts.get(e.from));
      if (!incoming) throw Error("Unresolved dependency.");
      id = incoming.from;
    }
    const loop = [...path.slice(seen.get(id)), id].reverse();
    throw Error(
      "Circular dependency · " +
        loop.map((k) => label(nodes.get(k) as Assignment)).join(" → "),
    );
  }
  return { ordered, depth };
}
export function gaps(o: Outcome, p: Assignment) {
  const issues: string[] = [];
  const required = {
    actor: "role type",
    role: "assignment name",
    owner: "owner",
    scope: "scope",
    inputs: "inputs",
    output: "expected output",
    allowed: "permitted tools and actions",
    prohibited: "restricted actions",
    handoff: "handoff",
    retry: "retry or escalation policy",
  };
  for (const [key, name] of Object.entries(required))
    if (!p[key as keyof typeof required]?.trim()) issues.push(name);
  if (!p.specIds.length) issues.push("specification");
  if (!p.contextIds.length) issues.push("context");
  if (
    !independent(o, p.reviewer, p.specIds) ||
    !outsideAssignments({ ...o, packets: [p] }, p.reviewer)
  )
    issues.push("independent reviewer");
  return issues;
}
export function planIssues(o: Outcome, clock = Date.now()) {
  if (!o.packets.length) return ["Add an assignment."];
  return contextBlockers(o, clock).concat(
    o.packets.flatMap((p) => {
      const missing = gaps(o, p);
      return missing.length
        ? [label(p) + " needs " + missing.join(", ") + "."]
        : [];
    }),
  );
}
export function requirePlan(o: Outcome, clock = Date.now()) {
  // Preserve V1 decisions and the V1 editor path. Removing the final node
  // of an adopted plan must not bypass work review.
  const structured = (p: Assignment) =>
    p.actor !== undefined || p.inputs !== undefined || p.output !== undefined;
  if (
    !o.edges?.length &&
    !o.packets.some(structured) &&
    !o.history.some((h) => h.archive?.packets.some(structured))
  )
    return;
  topology(o);
  const issues = planIssues(o, clock);
  if (issues.length) throw Error("Review the orchestration plan. " + issues[0]);
}
