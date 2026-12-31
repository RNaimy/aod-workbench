import { contextBlockers } from "./context";
import { deliveryReview } from "./delivery";
import { z } from "zod";
export const dispositions = [
  "Open",
  "Achieved",
  "Not Achieved",
  "Inconclusive",
  "Stopped",
] as const;
export const gates = [
  "Draft",
  "Approve outcome",
  "Authorize work",
  "Accept implementation",
  "Authorize release",
  "Resolve outcome",
] as const;
export const stages = [
  "Outcome Contract",
  "Context Engineering",
  "Work Specification",
  "Agent Orchestration",
  "Independent Validation",
  "Human Governance",
  "Continuous Learning",
];
export const directions = ["", "At most", "At least"] as const;
import { time, link, meta } from "./identity";
export { now, time, link, meta } from "./identity";
const str = z.string().max(8000),
  id = z.uuid(),
  stamp = str.refine((s) => Number.isFinite(time(s))),
  date = stamp.nullable(),
  num = z.number().nullable(),
  direction = z.enum(directions);
const base = {
  id,
  schema: z.literal(1),
  type: z.enum(["Live", "Demo", "Practice"]),
  createdAt: stamp,
  updatedAt: stamp,
};
const child = { ...base, outcomeId: id };
const guard = z.strictObject({
  metric: str,
  unit: str,
  direction,
  threshold: num,
  actual: num,
});
export const blankGuard = {
  metric: "",
  unit: "",
  direction: "At least",
  threshold: null,
  actual: null,
} satisfies z.infer<typeof guard>;
const fields = {
  title: str,
  intent: str,
  owner: str,
  metric: str,
  unit: str,
  direction,
  baseline: num,
  target: num,
  guards: z.array(guard).min(1).max(50),
  criteria: str,
  scope: str,
  window: str,
  plan: str,
  exceptions: str,
  noReleaseReason: str.default(""),
  risk: str,
  category: str,
};
const contract = z.strictObject(fields);
const many = <T extends z.ZodType>(s: T) => z.array(s).max(1000);
const core = z.strictObject({
  deliveryReview: deliveryReview.optional(),
  ...base,
  ...fields,
  actual: num,
  disposition: z.enum([...dispositions, ""]),
  checkpoint: z.enum(gates),
  revision: z.number().int().positive(),
  approvedRevision: z.number().int().positive().nullable(),
  approvedAt: date,
  technicalDeliveryAt: date,
  resolvedAt: date,
  evidenceVerified: z.boolean(),
  criteriaResult: z.enum(["Pending", "Pass", "Fail"]),
  contexts: many(
    z.strictObject({
      ...child,
      title: str,
      reference: str,
      version: str,
      authority: str,
      priority: str,
      reviewedAt: date,
      freshDays: num,
      conflict: str,
      applicability: str,
      access: str,
      owner: str,
      approved: z.boolean(),
      policy: z
        .strictObject({
          kind: str,
          provenance: str,
          trust: str,
          topic: str,
          distribution: z.enum(["Restricted", "Human only", "Assigned roles"]),
          effectiveAt: date,
          expiresAt: date,
          previous: id.nullable(),
          approver: str,
        })
        .optional(),
      content: z.strictObject({ rule: str, localNotes: str }).optional(),
    }),
  ),
  specs: many(
    z.strictObject({
      ...child,
      version: str,
      scope: str,
      mandatory: z.boolean().default(true),
      behavior: str,
      tests: str,
      edge: str,
      exclusions: str,
      dependencies: str,
      approval: str,
    }),
  ),
  edges: z
    .array(
      z.strictObject({
        ...child,
        schema: z.literal(2),
        from: id,
        to: id,
        handoff: str,
      }),
    )
    .max(5000)
    .optional(),
  packets: many(
    z.strictObject({
      ...child,
      specIds: many(id),
      contextIds: many(id),
      requiredTopics: many(str).optional(),
      grants: many(
        z.strictObject({
          sourceId: id,
          role: str,
          scope: str,
          reason: str,
          by: str,
          actor: str,
          owner: str,
        }),
      ).optional(),
      rulings: many(
        z.strictObject({
          sourceIds: many(id),
          winner: id,
          by: str,
          reason: str,
          date: stamp,
        }),
      ).optional(),
      actor: z.enum(["", "Human", "AI"]).optional(),
      inputs: str.optional(),
      output: str.optional(),
      role: str,
      owner: str,
      scope: str,
      allowed: str,
      prohibited: str,
      dependencies: str,
      handoff: str,
      retry: str,
      status: str,
      reviewer: str,
    }),
  ),
  validations: many(
    z.strictObject({
      ...child,
      specIds: many(id),
      kind: z.enum(["Implementation", "Business", "Permissions"]),
      method: str,
      expected: str,
      actual: str,
      result: z.enum(["Pass", "Fail", "Inconclusive", "Not evaluated"]),
      evaluation: z
        .strictObject({
          mode: z.enum([
            "Deterministic test",
            "Manual review",
            "Model-assisted",
          ]),
          inputs: str,
          reference: str,
          rubric: str,
          limitations: str,
          severity: z.enum(["Low", "Moderate", "High", "Critical"]),
          modelFinding: str,
          biasCheck: str,
          verification: str,
        })
        .optional(),
      reviewer: str,
      role: str,
      date,
      evidence: str,
      reproduce: str,
      blockers: str,
      exceptions: str,
    }),
  ),
  decisions: many(
    z.strictObject({
      ...child,
      checkpoint: z.enum(gates),
      decision: z.enum(["Proceed", "Block", "Escalate"]),
      invalidated: str.optional(),
      expiresAt: date.optional(),
      approver: str,
      date,
      scope: str,
      rationale: str,
      evidence: str,
      risk: str,
      recovery: str,
      revision: z.number().int().positive(),
    }),
  ),
  lessons: many(
    z.strictObject({
      ...child,
      observation: str,
      evidence: str,
      classification: z.enum(["Hypothesis", "Verified lesson"]),
      applicability: str,
      owner: str,
      change: str,
      destination: z.enum(["Context", "Specification", "Validation"]),
      approval: str,
      applied: str,
      later: str,
      recurrence: str,
    }),
  ),
});
const archive = z.object(
  core.pick({
    deliveryReview: true,
    actual: true,
    technicalDeliveryAt: true,
    evidenceVerified: true,
    criteriaResult: true,
    checkpoint: true,
    approvedRevision: true,
    contexts: true,
    specs: true,
    packets: true,
    edges: true,
    validations: true,
    decisions: true,
  }).shape,
);
const outcome = core.extend({
  packages: many(
    z.strictObject({
      ...child,
      assignmentId: id,
      reviewer: str,
      revision: z.number().int().positive(),
      payload: z.string().max(500000),
    }),
  ).optional(),
  history: many(
    z.strictObject({
      ...child,
      revision: z.number().int().positive(),
      event: str,
      archive: archive.optional(),
      contract,
      disposition: z.enum([...dispositions, ""]),
      approvedAt: date,
      resolvedAt: date,
    }),
  ),
});
export type Outcome = z.infer<typeof outcome>;
export const workspace = z.strictObject({
  schema: z.union([z.literal(1), z.literal(2)]),
  outcomes: many(outcome),
});
export type Workspace = z.infer<typeof workspace>;
export function snapshot(o: Outcome, event: string) {
  o.history.push({
    ...link(o),
    event,
    archive: archive.parse(o),
    revision: o.revision,
    contract: contract.parse(
      Object.fromEntries(
        Object.keys(fields).map((k) => [k, o[k as keyof Outcome]]),
      ),
    ),
    disposition: o.disposition,
    approvedAt: o.approvedAt,
    resolvedAt: o.resolvedAt,
  });
}
export function draft(): Outcome {
  return {
    ...meta("Live"),
    title: "",
    intent: "",
    owner: "",
    metric: "",
    unit: "",
    direction: "At most",
    baseline: null,
    target: null,
    actual: null,
    guards: [{ ...blankGuard }],
    criteria: "",
    scope: "",
    window: "",
    plan: "",
    exceptions: "",
    noReleaseReason: "",
    risk: "",
    category: "",
    disposition: "Open",
    checkpoint: "Draft",
    revision: 1,
    approvedRevision: null,
    approvedAt: null,
    technicalDeliveryAt: null,
    resolvedAt: null,
    evidenceVerified: false,
    criteriaResult: "Pending",
    contexts: [],
    specs: [],
    packets: [],
    validations: [],
    decisions: [],
    lessons: [],
    history: [],
  };
}
export function compare(a: number | null, t: number | null, d: string) {
  if (
    a === null ||
    t === null ||
    !Number.isFinite(a) ||
    !Number.isFinite(t) ||
    !d
  )
    return null;
  return d === "At most" ? a <= t : a >= t;
}
export function measure(o: Outcome, clock: number) {
  const a = time(o.approvedAt),
    b = time(o.technicalDeliveryAt),
    c = time(o.resolvedAt),
    d = o.disposition;
  const g = o.guards[0],
    primary = compare(o.actual, o.target, o.direction),
    checks = o.guards.map((x) =>
      x.metric.trim() && x.unit.trim()
        ? compare(x.actual, x.threshold, x.direction)
        : null,
    );
  const check = !o.evidenceVerified
    ? "Unverified"
    : !Number.isFinite(o.baseline) ||
        !o.metric.trim() ||
        !o.unit.trim() ||
        !g ||
        primary === null ||
        checks[0] === null
      ? "Missing inputs"
      : primary && checks[0]
        ? "Both pass"
        : "Miss";
  const extra = checks.slice(1);
  const failed =
    extra.includes(false) ||
    (!!o.criteria.trim() && o.criteriaResult === "Fail");
  const supported =
    check === "Both pass" &&
    extra.every(Boolean) &&
    (!o.criteria.trim() || o.criteriaResult === "Pass") &&
    hasApproval(o) &&
    (o.type !== "Live" ||
      (ready(o) &&
        accepted(o, "Business", o.resolvedAt) &&
        !o.validations.some((v) => v.blockers.trim()) &&
        completed(o, 5, o.resolvedAt)));
  const miss = d === "Not Achieved",
    closed = miss || d === "Stopped" || d === "Achieved";
  const valid =
    a <= clock &&
    a <= c &&
    c <= clock &&
    (!o.technicalDeliveryAt || (a <= b && b <= c));
  const days = (end: number) => Math.round((end - a) / 864000) / 100;
  const flags: string[] = [];
  if (!d) flags.push("Missing disposition");
  if (!o.approvedAt) flags.push("Missing approval");
  if (closed && !o.resolvedAt) flags.push("Missing resolution date");
  if (d === "Open" && o.resolvedAt) flags.push("Open with resolution date");
  if (a > clock) flags.push("Future approval");
  if (b > clock) flags.push("Future delivery");
  if (c > clock) flags.push("Future resolution");
  if (c < a) flags.push("Resolution before approval");
  if (b < a) flags.push("Delivery before approval");
  if (c < b) flags.push("Resolution before delivery");
  if (o.technicalDeliveryAt && !o.approvedAt)
    flags.push("Delivery without approval");
  if (check === "Missing inputs") flags.push("Missing verified inputs");
  if (d === "Achieved" && (!supported || !valid))
    flags.push("Achievement unsupported");
  if (miss && !o.evidenceVerified) flags.push("Miss without verified evidence");
  if (miss && check === "Both pass" && !failed)
    flags.push("Review miss vs contract");
  if (o.approvedAt && o.approvedRevision !== o.revision)
    flags.push("Reapprove changed contract");
  if (o.approvedAt && o.approvedRevision === o.revision && !hasApproval(o))
    flags.push("Missing approval decision");
  if (o.type === "Live") {
    const state = readiness(o, clock);
    if (state.renewal) flags.push(state.renewal);
    if (state.blocked) flags.push(state.blocked);
    if (closed && !completed(o, 5, o.resolvedAt))
      flags.push("Governance review required");
  }
  return {
    check,
    primary,
    checks,
    tvo: d === "Achieved" && supported && valid ? days(c) : null,
    technical:
      a <= b && b <= clock && (!o.resolvedAt || b <= c) ? days(b) : null,
    elapsed: (miss || d === "Stopped") && valid ? days(c) : null,
    age:
      (d === "Open" || d === "Inconclusive") && !o.resolvedAt && a <= clock
        ? Math.floor((clock - a) / 86400000)
        : null,
    flags,
    flag: flags[0] ?? "OK",
  };
}
const identityKey = (s: string) =>
  s.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");

export function outsideAssignments(o: Outcome, name: string) {
  const key = identityKey(name);
  return !!key && !o.packets.some((p) => identityKey(p.owner) === key);
}

// Only a validation-only owner can review assigned work. Unknown and mixed
// responsibilities remain conflicting. Names do not authenticate identities.
export function independent(o: Outcome, name: string, specIds?: string[]) {
  const key = identityKey(name);
  if (!key) return false;
  const owned = o.packets.filter((p) => identityKey(p.owner) === key);
  if (!owned.length) return true;
  if (
    owned.some(
      (p) =>
        identityKey(p.role) !== "independent validation" ||
        !p.specIds.length ||
        p.specIds.some((id) => !o.specs.some((s) => s.id === id)),
    )
  )
    return false;
  const scope = specIds ?? o.specs.map((s) => s.id);
  return (
    scope.length > 0 &&
    scope.every((id) => owned.some((p) => p.specIds.includes(id)))
  );
}
export function ready(o: Outcome) {
  return (
    [
      o.title,
      o.intent,
      o.owner,
      o.metric,
      o.unit,
      o.direction,
      o.scope,
      o.window,
      o.plan,
    ].every((x) => x.trim()) &&
    o.baseline !== null &&
    o.target !== null &&
    o.guards.every(
      (g) =>
        g.metric.trim() && g.unit.trim() && g.direction && g.threshold !== null,
    )
  );
}
function documented(
  o: Outcome,
  checkpoint: Outcome["checkpoint"],
  date: string | null,
) {
  const record = o.decisions.findLast(
    (d) => d.revision === o.revision && d.checkpoint === checkpoint,
  );
  return (
    !record?.invalidated &&
    record?.decision === "Proceed" &&
    time(record.date) === time(date) &&
    [
      record.approver,
      record.evidence,
      record.rationale,
      record.scope,
      record.risk,
      record.recovery,
    ].every((v) => v.trim())
  );
}
export function hasApproval(o: Outcome) {
  return (
    !!o.approvedAt &&
    o.approvedRevision === o.revision &&
    (o.type !== "Live" ||
      (documented(o, "Approve outcome", o.approvedAt) && !drift(o, 1)))
  );
}
export function latest(o: Outcome, index: number) {
  return o.decisions.findLast(
    (d) => d.revision === o.revision && d.checkpoint === gates[index],
  );
}
export function expired(o: Outcome, index: number, clock: number) {
  const d = latest(o, index);
  return !!(
    d?.decision === "Proceed" &&
    d.expiresAt &&
    time(d.expiresAt) <= clock
  );
}
export function reviewGaps(
  o: Outcome,
  v: Outcome["validations"][number],
  end: number,
) {
  const gaps: string[] = [];
  if (!(time(v.date) >= time(o.approvedAt) && time(v.date) <= end))
    gaps.push("Check evaluation date against approval and review time");
  if (!independent(o, v.reviewer, v.specIds))
    gaps.push(v.reviewer.trim() ? "Reviewer conflict" : "Missing reviewer");
  gaps.push(...evidenceGaps(v));
  if (v.blockers.trim()) gaps.push(v.blockers);
  return gaps;
}
export function evidenceGaps(v: Outcome["validations"][number]) {
  const gaps: string[] = [];
  const e = v.evaluation;
  const fields: Record<string, string> = {
    evidence: v.evidence,
    "reviewer role": v.role,
    method: v.method,
    expected: v.expected,
    observation: v.actual,
    "reproduction steps": v.reproduce,
  };
  if (e) {
    Object.assign(fields, {
      "test inputs": e.inputs,
      "reference example or answer key": e.reference,
      rubric: e.rubric,
      limitations: e.limitations,
    });
    if (e.mode === "Model-assisted")
      Object.assign(fields, {
        "model finding": e.modelFinding,
        "bias review": e.biasCheck,
        "human verification": e.verification,
      });
  }
  for (const [key, val] of Object.entries(fields))
    if (!val.trim()) gaps.push("Missing " + key);
  return gaps;
}
export function coverage(o: Outcome, end: number) {
  const work = latest(o, 2);
  const authorized =
    work?.decision === "Proceed" &&
    !work.invalidated &&
    completed(
      o,
      2,
      new Date(Number.isFinite(end) ? end : 0).toISOString(),
      "Open",
    ) &&
    time(work.date) <= end &&
    !expired(o, 2, end);
  const rows = o.specs.map((spec) => {
    const linked = o.validations.filter(
      (v) => v.kind === "Implementation" && v.specIds.includes(spec.id),
    );
    const current = linked.filter(
      (v) => !work || !(time(v.date) < time(work.date)),
    );
    const issues: string[] = [];
    if (!authorized) issues.push("Work authorization required");
    if (!spec.behavior.trim() || !spec.tests.trim())
      issues.push("Incomplete acceptance criteria");
    if (!current.length)
      issues.push(
        linked.length ? "Repeat after work authorization" : "Not evaluated",
      );
    for (const v of current) {
      if (v.result !== "Pass") issues.push(v.result);
      issues.push(...reviewGaps(o, v, end));
    }
    return { spec, current, issues: [...new Set(issues)] };
  });
  const required = rows.filter((x) => x.spec.mandatory !== false);
  const missing = required.filter((x) => x.issues.length).map((x) => x.spec);
  return {
    total: required.length,
    done: required.length - missing.length,
    missing,
    rows,
  };
}
export function accepted(
  o: Outcome,
  kind: "Implementation" | "Business",
  end: string | null,
) {
  if (kind === "Implementation") {
    const c = coverage(o, time(end));
    return (
      c.total > 0 &&
      c.done === c.total &&
      !o.validations.some((v) => v.kind !== "Business" && v.blockers.trim())
    );
  }
  const reviews = o.validations.filter(
    (v) => v.kind === kind && time(v.date) >= time(o.approvedAt),
  );
  return (
    reviews.length > 0 &&
    reviews.every(
      (v) => v.result === "Pass" && !reviewGaps(o, v, time(end)).length,
    )
  );
}
export function path(o: Outcome, status = o.disposition) {
  if (status === "Stopped") return [1, 5];
  return o.noReleaseReason?.trim() && !o.technicalDeliveryAt
    ? [1, 2, 5]
    : [1, 2, 3, 4, 5];
}
export function completed(
  o: Outcome,
  through: number,
  end: string | null,
  status = o.disposition,
) {
  if (!hasApproval(o)) return false;
  let previous = -1,
    when = time(o.approvedAt);
  for (const i of path(o, status)) {
    if (i > through) break;
    const d = latest(o, i);
    if (
      !d ||
      expired(o, i, time(end)) ||
      drift(o, i) ||
      !documented(o, gates[i], d.date) ||
      o.decisions.indexOf(d) <= previous ||
      !(when <= time(d.date) && time(d.date) <= time(end))
    )
      return false;
    if (
      i === 3 &&
      (!outsideAssignments(o, d.approver) ||
        !accepted(o, "Implementation", d.date))
    )
      return false;
    if (i === 5 && time(d.date) !== time(end)) return false;
    previous = o.decisions.indexOf(d);
    when = time(d.date);
  }
  return true;
}
export function readiness(o: Outcome, clock: number) {
  const asOf =
    o.resolvedAt && time(o.resolvedAt) <= clock ? time(o.resolvedAt) : clock;
  const c = coverage(o, asOf);
  const steps = path(o);
  const pending = steps.find((i) => {
    const d = latest(o, i);
    return (
      !d ||
      expired(o, i, asOf) ||
      d.invalidated ||
      d.decision !== "Proceed" ||
      time(d.date) > clock ||
      !completed(o, i, d.date) ||
      (i === 5 && o.disposition === "Open")
    );
  });
  const record = pending ? latest(o, pending) : undefined;
  const reason =
    record?.invalidated ||
    (pending &&
      (expired(o, pending, asOf) ? "Approval expired" : drift(o, pending)));
  const renewal =
    record && reason ? "Renew " + record.checkpoint + " · " + reason : "";
  const blocked =
    record && !renewal && record.decision !== "Proceed"
      ? record.checkpoint + " · " + record.decision + " · " + record.rationale
      : "";
  const problems = contextBlockers(o, clock);
  const blockers = o.validations.map((v) => v.blockers.trim()).filter(Boolean);
  blockers.push(...problems);
  if (blocked) blockers.unshift(blocked);
  const evidence: string[] = [];
  if (steps.includes(3)) {
    if (!c.total) evidence.push("Add a mandatory requirement");
    evidence.push(
      ...c.missing.map((s) => "Independent test for " + s.id.slice(0, 8)),
    );
  }
  if (o.disposition !== "Stopped") {
    if (!o.evidenceVerified) evidence.push("Verify business evidence");
    if (
      !accepted(o, "Business", new Date(clock).toISOString()) &&
      o.disposition !== "Not Achieved"
    )
      evidence.push("Independent business review");
    if (o.actual === null || o.guards.some((g) => g.actual === null))
      evidence.push("Record measured results");
    if (o.criteria.trim() && o.criteriaResult === "Pending")
      evidence.push("Review additional criteria");
  }
  const [action, stage]: [string, number] =
    pending && pending >= 3 && blockers.length && !problems.length && !blocked
      ? ["Review unresolved blockers", 4]
      : problems.length && pending && pending >= 2
        ? ["Review assignment context", 1]
        : !pending
          ? ["Review lessons", 6]
          : pending === 1 && !ready(o)
            ? ["Complete the contract", 0]
            : pending === 3 && !c.total
              ? ["Define requirements", 2]
              : pending === 3 && c.missing.length
                ? ["Complete requirement validation", 4]
                : pending === 5 && evidence.length
                  ? ["Review evidence before resolution", 4]
                  : [gates[pending], 5];
  return {
    ...c,
    renewal,
    blocked,
    blockers: [...new Set(blockers)],
    evidence,
    pending,
    action,
    stage,
  };
}
export const definition = (o: Outcome) =>
  JSON.stringify([
    o.title,
    o.intent,
    o.owner,
    o.metric,
    o.unit,
    o.direction,
    o.baseline,
    o.target,
    o.scope,
    o.plan,
    o.window,
    o.criteria,
    o.exceptions,
    o.noReleaseReason,
    o.category,
    o.risk,
    o.guards.map((g) => [g.metric, g.unit, g.direction, g.threshold]),
  ]);
export function material(o: Outcome) {
  const clean = (items: object[]) =>
    JSON.stringify(items, (k, v) =>
      k === "updatedAt"
        ? undefined
        : typeof v === "string" &&
            ["date", "reviewedAt", "createdAt", "delivery"].includes(k)
          ? time(v)
          : v && typeof v === "object" && !Array.isArray(v)
            ? Object.fromEntries(
                Object.keys(v)
                  .sort()
                  .map((key) => [key, v[key]]),
              )
            : v,
    );
  return [
    [2, "context", clean(o.contexts.filter((c) => !c.policy || c.approved))],
    [2, "requirements", clean(o.specs)],
    [2, "permissions or assignments", clean(o.packets)],
    [
      2,
      "dependencies",
      JSON.stringify(
        (o.edges ?? [])
          .map((e) => [e.from, e.to, e.handoff])
          .sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1])),
      ),
    ],
    [
      2,
      "permission evidence",
      clean(o.validations.filter((v) => v.kind === "Permissions")),
    ],
    [
      3,
      "implementation evidence",
      clean(o.validations.filter((v) => v.kind === "Implementation")),
    ],
    [
      5,
      "business evidence",
      clean(o.validations.filter((v) => v.kind === "Business")),
    ],
    [
      5,
      "measurements",
      clean([
        {
          actual: o.actual,
          guards: o.guards.map((g) => g.actual),
          verified: o.evidenceVerified,
          criteria: o.criteriaResult,
          delivery: o.technicalDeliveryAt,
        },
      ]),
    ],
  ] as const;
}

// Compare only the facts reviewed at each gate. Old backups lack archives.
export function drift(o: Outcome, index: number) {
  if (o.type !== "Live") return "";
  const decision = latest(o, index);
  if (decision?.decision !== "Proceed" || decision.invalidated) return "";
  const h = o.history.findLast(
    (h) =>
      h.event === decision.checkpoint + " · Proceed" &&
      h.archive?.decisions.at(-1)?.id === decision.id,
  );
  if (!h?.archive) return "";
  const then = {
    ...o,
    ...h.contract,
    ...h.archive,
    edges: h.archive.edges ?? [],
  };
  if (index === 1 && definition(o) !== definition(then))
    return "Changed contract";
  const original = material(then);
  const change = material(o).find(
    ([gate, , v], i) => gate === index && original[i][2] !== v,
  );
  return change ? "Changed " + change[1] : "";
}
