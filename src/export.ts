import { deliveryLines } from "./delivery";
import { teachingSource } from "./contextPackage";
import {
  type Outcome,
  hasApproval,
  completed,
  readiness,
  measure,
} from "./domain";
import { collections, stale } from "./workflow";
export function packet(o: Outcome, p: Outcome["packets"][number]) {
  return [
    "Outcome: " +
      o.title +
      " / " +
      o.id +
      " r" +
      o.revision +
      (hasApproval(o) ? " approved" : " UNAPPROVED — stop"),
    o.type === "Live" &&
    (!completed(o, 2, new Date().toISOString(), "Open") ||
      o.disposition === "Stopped")
      ? "STOP — work authorization missing, stopped or under review."
      : "Review the latest governance decision before execution.",
    "Next review: " + readiness(o, Date.now()).action,
    "Context: see reviewed assignment package for controlled sources. " +
      o.contexts
        .filter((c) => p.contextIds.includes(c.id) && teachingSource(o, c))
        .map((c) =>
          [
            c.id,
            c.title,
            c.version,
            "priority " + c.priority,
            c.reference,
            c.conflict,
            c.access,
            !c.approved || stale(c, Date.now())
              ? "STOP — review source"
              : "approved",
          ].join(" / "),
        )
        .join("; "),
    ...(o.edges
      ? [
          "Planning only. No permissions granted.",
          "Assignment: " + p.id + " / " + (p.actor || "Role type pending"),
          "Inputs: " + (p.inputs || "Pending"),
          "Expected output: " + (p.output || "Pending"),
          ...o.edges
            .filter((e) => e.to === p.id)
            .map((e) => "Receive from " + e.from + " / " + e.handoff),
          ...o.edges
            .filter((e) => e.from === p.id)
            .map((e) => "Hand off to " + e.to + " / " + e.handoff),
        ]
      : []),
    "Task: " + p.role + " — " + p.scope + " / dependencies " + p.dependencies,
    ...o.specs
      .filter((s) => p.specIds.includes(s.id))
      .map(
        (s) =>
          "Requirement " +
          s.id +
          " v" +
          s.version +
          " " +
          s.behavior +
          " / tests " +
          s.tests +
          " / edge " +
          s.edge +
          " / excludes " +
          s.exclusions,
      ),
    "Acceptance criteria: " +
      [o.metric, o.direction, o.target, o.unit].join(" ") +
      " / " +
      o.guards
        .map((g) => [g.metric, g.direction, g.threshold, g.unit].join(" "))
        .join(", ") +
      " " +
      o.criteria,
    "Allowed tools and permissions: " + p.allowed,
    "Prohibited actions: production writes, publication, sensitive data. " +
      p.prohibited,
    "Evidence to return: test output, sources, changes, unresolved risks. " +
      o.plan,
    "Handoff: " +
      [p.handoff, p.owner, p.reviewer, o.checkpoint, p.retry].join(" / "),
    "Stop and escalate if context conflicts, requirements are ambiguous, permissions exceed scope, or validation fails.",
    "Do not approve your own work or claim business achievement.",
  ].join("\n");
}
export function bundle(o: Outcome) {
  const lines = (r: object) =>
    Object.entries(r)
      .filter(
        ([k]) =>
          ![
            "deliveryReview",
            "archive",
            "policy",
            "content",
            "packages",
            "grants",
            "rulings",
          ].includes(k),
      )
      .filter(
        ([, v]) => !Array.isArray(v) || v.every((x) => typeof x === "string"),
      )
      .map(
        ([k, v]) =>
          "- " +
          k +
          " — " +
          (typeof v === "object" && v ? JSON.stringify(v) : (v ?? "—")),
      )
      .join("\n");
  return [
    "# " + o.title,
    "## Outcome contract",
    lines(o),
    ...o.guards.map((g) => "### Guardrail\n" + lines(g)),
    ...(o.deliveryReview
      ? [
          "## Delivery evidence",
          ...deliveryLines(o.deliveryReview).map(
            ([k, v]) => "- " + k + " — " + v,
          ),
          lines(o.deliveryReview),
        ]
      : []),
    ...[...collections, "history" as const].flatMap((k) => [
      "## " + k,
      ...o[k].map((r) =>
        k === "contexts"
          ? "- Context ID " + r.id + " · use reviewed package"
          : lines(r),
      ),
    ]),
    ...o.packets.map((p) => "## Agent work packet\n" + packet(o, p)),
  ]
    .join("\n\n")
    .replaceAll("<", "&lt;");
}
export function download(name: string, value: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([value], { type: "text/plain;charset=utf-8" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function csv(rows: Outcome[], clock: number) {
  const data = rows
    .filter((o) => o.type === "Live")
    .map((o) => {
      const r = measure(o, clock);
      return {
        id: o.id,
        title: o.title,
        owner: o.owner,
        revision: o.revision,
        status: o.disposition,
        checkpoint: o.checkpoint,
        category: o.category,
        risk: o.risk,
        window: o.window,
        approved: o.approvedAt,
        delivery: o.technicalDeliveryAt,
        resolution: o.resolvedAt,
        metric: o.metric,
        unit: o.unit,
        direction: o.direction,
        baseline: o.baseline,
        target: o.target,
        actual: o.actual,
        guardrails: JSON.stringify(o.guards),
        criteria: o.criteria,
        review: o.criteriaResult,
        verified: o.evidenceVerified,
        contract: r.check,
        tvoDays: r.tvo,
        technicalDays: r.technical,
        dispositionDays: r.elapsed,
        ageDays: r.age,
        flags: r.flags.join(" | "),
      };
    });
  return csvText(data);
}
export function csvText(data: Record<string, unknown>[]) {
  function quote(v: unknown) {
    const value = String(v ?? "");
    return (
      '"' +
      (typeof v === "string" && /^[\s\p{Cc}]*[=+@\-]/u.test(value) ? "'" : "") +
      value.replaceAll('"', '""') +
      '"'
    );
  }
  return data.length
    ? [Object.keys(data[0]), ...data.map((r) => Object.values(r))]
        .map((row) => row.map(quote).join(","))
        .join("\r\n")
    : "";
}
