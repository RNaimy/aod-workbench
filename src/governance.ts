import {
  completed,
  definition,
  material,
  drift,
  expired,
  gates,
  hasApproval,
  latest,
  measure,
  path,
  readiness,
  reviewGaps,
  time,
  type Outcome,
} from "./domain";
import { inspect, sourceState } from "./context";
import { credential } from "./contextPackage";
import { fresh } from "./workflow";

export type Evaluation = Outcome["validations"][number];
export function evaluation(o: Outcome, v?: Evaluation) {
  return {
    ...(v ?? { ...fresh(o).validations, result: "Not evaluated" as const }),
    evaluation: v?.evaluation ?? {
      mode: "Manual review" as const,
      inputs: "",
      reference: "",
      rubric: "",
      severity: "Moderate" as const,
      limitations: "",
      modelFinding: "",
      biasCheck: "",
      verification: "",
    },
  };
}
const needs = [
  "",
  "Measurable terms, owner and evidence plan",
  "Scope, permissions, source access and dependencies",
  "Independent passing evidence for every mandatory requirement",
  "Accepted implementation, risk and recovery review",
  "Business measurements and independent verification, or a documented stop",
];
export function checkpoints(o: Outcome, clock: number) {
  const at =
    o.resolvedAt && time(o.resolvedAt) <= clock ? time(o.resolvedAt) : clock;
  return gates.slice(1).map((checkpoint, k) => {
    const i = k + 1,
      d = latest(o, i),
      reason = d?.invalidated || drift(o, i);
    const status = reason
      ? "Invalidated"
      : d && d.decision !== "Proceed"
        ? d.decision
        : !path(o).includes(i)
          ? "Excepted"
          : !d
            ? "Pending"
            : expired(o, i, at)
              ? "Expired"
              : !path(o).some((n) => n < i && expired(o, n, at)) &&
                  time(d.date) <= at &&
                  completed(o, i, d.date)
                ? "Approved"
                : "Review required";
    return {
      checkpoint,
      status,
      required: needs[i],
      approver: d?.approver,
      date: d?.date,
      expiresAt: d?.expiresAt,
      evidence: d?.evidence,
      reason:
        reason ||
        d?.rationale ||
        (status === "Excepted" ? o.noReleaseReason || o.disposition : ""),
    };
  });
}
// Compare local records by reference only. Never copy source text from another outcome.
export function related(o: Outcome, rows: Outcome[], clock: number) {
  const findings = new Set<string>();
  for (const c of o.contexts.filter(
    (c) =>
      c.approved &&
      c.reference.trim() &&
      o.packets.some((p) => p.contextIds.includes(c.id)),
  )) {
    for (const x of rows) {
      if (x.id === o.id || x.type !== o.type) continue;
      for (const v of x.contexts) {
        if (
          v.approved &&
          v.reference.trim() === c.reference.trim() &&
          sourceState(x, v, clock) !== "Superseded" &&
          (c.version !== v.version ||
            c.content?.rule !== v.content?.rule ||
            c.access !== v.access ||
            c.policy?.distribution !== v.policy?.distribution ||
            c.priority !== v.priority ||
            c.policy?.expiresAt !== v.policy?.expiresAt)
        )
          findings.add(
            "Review shared reference with " +
              x.title +
              " · " +
              c.id.slice(0, 8) +
              " · versions or controls differ. Decisions remain independent.",
          );
      }
    }
  }
  return [...findings];
}
// Compare the captured facts with the prior snapshot, using the same categories as renewal.
function changed(o: Outcome, index: number) {
  const h = o.history[index],
    prev = o.history[index - 1];
  if (!prev) return [];
  const changes: string[] = [];
  const state = (s: typeof h) => ({
    ...o,
    ...s.contract,
    ...s.archive,
    edges: s.archive?.edges ?? [],
  });
  const before = state(prev),
    after = state(h);
  if (definition(before) !== definition(after))
    changes.push("Outcome contract");
  if (h.archive && prev.archive) {
    const original = material(before);
    for (const [i, [gate, label, value]] of material(after).entries()) {
      if (value !== original[i][2])
        changes.push(label + " · review from " + gates[gate]);
    }
  }
  return changes;
}
export function dossier(o: Outcome, rows: Outcome[], clock: number) {
  const r = readiness(o, clock),
    m = measure(o, clock),
    steps = checkpoints(o, clock);
  const {
    id,
    title,
    intent,
    revision,
    owner,
    type,
    approvedAt,
    metric,
    unit,
    direction,
    baseline,
    target,
    scope,
    window,
    plan,
    criteria,
    exceptions,
    risk,
    noReleaseReason,
  } = o;
  const requirements = r.rows.map(({ spec, current, issues }) => ({
    ...spec,
    evaluations: current.map((v) => v.id),
    issues,
  }));
  const risks = [
    ...new Set([
      ...r.blockers,
      ...o.validations.flatMap((v) =>
        v.result === "Pass"
          ? reviewGaps(o, v, clock).map((g) => v.kind + " · " + g)
          : [],
      ),
      ...r.evidence,
      ...m.flags,
      ...requirements.filter((s) => s.mandatory).flatMap((s) => s.issues),
      ...o.validations.flatMap((v) =>
        v.result === "Pass" ? [] : [v.kind + " · " + v.result],
      ),
      ...steps
        .filter((s) =>
          [
            "Invalidated",
            "Expired",
            "Block",
            "Escalate",
            "Review required",
          ].includes(s.status),
        )
        .map((s) => s.checkpoint + " · " + s.status),
    ]),
  ];
  return {
    format: "aod-decision/1",
    generated: new Date(clock).toISOString(),
    purpose: "Internal review only. No permissions granted.",
    outcome: {
      id,
      title,
      intent,
      type,
      revision,
      owner,
      disposition: o.disposition,
    },
    contract: {
      approved: hasApproval(o),
      approvedAt,
      metric,
      unit,
      direction,
      baseline,
      target,
      scope,
      window,
      plan,
      criteria,
      exceptions,
      risk,
      noReleaseReason,
      guards: o.guards.map(({ metric, unit, direction, threshold }) => ({
        metric,
        unit,
        direction,
        threshold,
      })),
    },
    results: {
      actual: o.actual,
      guardActuals: o.guards.map((g) => g.actual),
      verified: o.evidenceVerified,
      criteria: o.criteriaResult,
      delivery: o.technicalDeliveryAt,
      resolution: o.resolvedAt,
      ...m,
    },
    checkpoints: steps,
    coverage: {
      validated: r.done,
      mandatory: r.total,
      denominator:
        "Mandatory requirements with complete independent implementation passes / all mandatory requirements. Optional and business evaluations excluded.",
    },
    requirements,
    evaluations: o.validations.map((v) => ({
      ...v,
      gaps: reviewGaps(o, v, clock),
    })),
    assignments: o.packets.map((p) => {
      const inspection = inspect(o, p, clock);
      const ids = new Set(
        inspection.issues.length ? [] : inspection.included.map((c) => c.id),
      );
      return {
        id: p.id,
        role: p.role,
        actor: p.actor,
        owner: p.owner,
        scope: p.scope,
        allowed: p.allowed,
        prohibited: p.prohibited,
        reviewer: p.reviewer,
        dependencies: p.dependencies,
        handoff: p.handoff,
        requirements: p.specIds,
        context: o.contexts
          .filter((c) => p.contextIds.includes(c.id))
          .map((c) =>
            ids.has(c.id) && c.policy?.distribution === "Assigned roles"
              ? { id: c.id, name: c.title, version: c.version }
              : { id: c.id, review: "Consult registry" },
          ),
      };
    }),
    dependencies: o.edges ?? [],
    decisions: o.decisions,
    history: o.history.map((h, i) => ({
      id: h.id,
      changes: changed(o, i),
      metric: h.contract.metric,
      baseline: h.contract.baseline,
      direction: h.contract.direction,
      resolvedAt: h.resolvedAt,
      verified: h.archive?.evidenceVerified,
      date: h.createdAt,
      event: h.event,
      revision: h.revision,
      disposition: h.disposition,
      approvedAt: h.approvedAt,
      target: h.contract.target,
      unit: h.contract.unit,
      guards: h.contract.guards,
      actual: h.archive?.actual,
      evidence: h.archive?.validations.map((v) => v.evidence),
    })),
    relatedReviews: related(o, rows, clock),
    risks,
    next: r.action,
  };
}
export function files(d: ReturnType<typeof dossier>) {
  const json = JSON.stringify(d, null, 2);
  if (credential(json))
    throw Error(
      "Possible credential detected. Review the record before sharing.",
    );
  const title = (k: string) =>
    k[0].toUpperCase() +
    k.slice(1).replace(/[A-Z]/g, (m) => " " + m.toLowerCase());
  // User text stays inside literal Markdown blocks, including multiline references.
  function render(value: unknown, indent = "    "): string {
    if (value === null || value === "") return "—";
    if (typeof value !== "object")
      return String(value).replaceAll(/\r\n?|\n/g, "\n" + indent);
    const entries = Object.entries(value).filter(([, v]) => v !== undefined);
    if (!entries.length) return "None recorded";
    const prefix = indent + "  ";
    return entries
      .map(([key, v]) => {
        const label = Array.isArray(value)
          ? String(Number(key) + 1)
          : title(key);
        return (
          indent +
          label +
          (v && typeof v === "object" && Object.keys(v).length
            ? "\n" + render(v, prefix)
            : " · " + render(v, prefix))
        );
      })
      .join("\n");
  }
  const { format, generated, purpose, next, ...sections } = d;
  const markdown = [
    "# Decision dossier",
    render({ format, generated, purpose }),
    "## Recommended next action",
    "    " + render(next),
    ...Object.entries(sections).map(
      ([key, value]) => "## " + title(key) + "\n\n" + render(value),
    ),
  ].join("\n\n");
  return { json, markdown };
}
