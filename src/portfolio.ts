import {
  type Outcome,
  dispositions,
  evidenceGaps,
  gates,
  hasApproval,
  independent,
  latest,
  measure,
  ready,
  readiness,
  reviewGaps,
  time,
} from "./domain";
import { checkpoints, related } from "./governance";
import { csvText } from "./export";
import { credential } from "./contextPackage";

export type Filter = {
  type: Outcome["type"];
  from?: string;
  to?: string;
  ids?: string[];
  sort?: string;
};
export const days = (n: number | null) => (n === null ? "—" : n + " d");
export function distribution(values: (number | null)[]) {
  const a = values
      .filter((v): v is number => v !== null && Number.isFinite(v) && v >= 0)
      .sort((a, b) => a - b),
    n = a.length;
  return {
    n,
    median: n
      ? Number(
          ((a[Math.floor(n / 2)] + a[Math.floor((n - 1) / 2)]) / 2).toFixed(2),
        )
      : null,
    p90: n ? a[Math.ceil(0.9 * n) - 1] : null,
  };
}
const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
function revisions(o: Outcome) {
  return o.history
    .filter((h, i) => {
      const next = o.history[i + 1];
      if (!next || !h.archive || !h.event.startsWith("Before edit"))
        return false;
      const work = h.archive.decisions.findLast(
        (d) => d.revision === h.revision && d.checkpoint === "Authorize work",
      );
      return (
        work?.decision === "Proceed" &&
        !work.invalidated &&
        (next.event.startsWith("Changed ") || next.event === "Revised draft")
      );
    })
    .map((h) => ({ id: h.id, event: h.event, revision: h.revision }));
}
function describe(o: Outcome, pool: Outcome[], clock: number) {
  const {
    id,
    title,
    owner,
    revision,
    disposition,
    approvedAt,
    category,
    risk,
    window,
    metric,
    unit,
    direction,
    target,
    actual,
  } = o;
  const approved = !!approvedAt && time(approvedAt) <= clock && hasApproval(o);
  const m = measure(o, clock),
    r = readiness(o, clock),
    steps = checkpoints(o, clock);
  const stamp =
    o.resolvedAt && time(o.resolvedAt) <= clock ? time(o.resolvedAt) : clock;
  const work = latest(o, 2);
  const edits = revisions(o);
  const hasWork = o.decisions.some(
    (d) => d.checkpoint === "Authorize work" && d.decision === "Proceed",
  );
  const observed =
    edits.length > 0 ||
    o.history.some(
      (h) =>
        h.event === "Authorize work · Proceed" &&
        h.archive?.decisions.at(-1)?.checkpoint === "Authorize work",
    );
  const evaluations = o.validations.map((v) => {
    const issues = reviewGaps(o, v, stamp);
    if (
      v.kind === "Implementation" &&
      (!v.specIds.length ||
        steps[1].status !== "Approved" ||
        !work ||
        work.invalidated ||
        work.decision !== "Proceed" ||
        time(v.date) < time(work.date))
    )
      issues.push("Check requirement link and work authorization");
    return {
      id: v.id,
      kind: v.kind,
      result: v.result,
      specIds: v.specIds,
      date: v.date,
      independent: independent(o, v.reviewer, v.specIds),
      complete: !evidenceGaps(v).length,
      unsupported: v.result === "Pass" && !!issues.length,
      issues,
    };
  });
  const requirements = r.rows
    .filter((x) => x.spec.mandatory)
    .map((x) => ({ id: x.spec.id, issues: x.issues }));
  const lessons = o.lessons.map((l) => {
    const documented = !!l.observation.trim(),
      verified =
        documented &&
        l.classification === "Verified lesson" &&
        !!l.evidence.trim();
    const approved = verified && !!l.approval.trim(),
      applied = approved && !!l.applied.trim();
    const dest = pool.find(
      (x) =>
        x.id === l.later.trim() &&
        x.id !== id &&
        hasApproval(x) &&
        time(x.approvedAt) <= clock &&
        time(x.approvedAt) > time(o.resolvedAt),
    );
    const key = "Lesson " + l.id;
    const trace =
      dest &&
      (l.destination === "Context"
        ? dest.contexts.find(
            (c) => c.reference === key && c.version === l.applied && c.approved,
          )
        : l.destination === "Specification"
          ? dest.specs.find(
              (s) => s.dependencies === key && s.version === l.applied,
            )
          : dest.validations.find(
              (v) => v.method === key && v.expected === l.change,
            ));
    return {
      id: l.id,
      documented,
      verified,
      approved,
      applied,
      version: l.applied,
      subsequent: applied && trace ? dest?.id : null,
      artifact: applied && trace ? trace.id : null,
      change: l.change,
      owner: l.owner,
      outstanding: !!l.change.trim() && !applied,
    };
  });
  const verified = approved && o.evidenceVerified;
  const guards = o.guards.map((g, i) => ({
    ...g,
    pass: verified ? m.checks[i] : null,
  }));
  const guardMiss = guards.some((g) => g.pass === false);
  const conflict = related(o, pool, clock);
  const pending = r.pending ? gates[r.pending] : null;
  const decisions = steps.map((s, i) => ({
    gate: s.checkpoint,
    status: s.status,
    id: latest(o, i + 1)?.id,
  }));
  const issues = [
    ...new Set([
      ...m.flags,
      ...r.blockers,
      ...r.evidence,
      ...conflict,
      ...(r.renewal ? [r.renewal] : []),
      ...evaluations
        .filter((e) => e.unsupported)
        .map((e) => "Unsupported pass · " + e.id.slice(0, 8)),
      ...(guardMiss ? ["Verified guardrail miss"] : []),
    ]),
  ];
  const active = approved && disposition === "Open" && !o.resolvedAt;
  return {
    id,
    title,
    revision,
    owner,
    category,
    risk,
    window,
    approved,
    approvedAt,
    disposition,
    active,
    unresolved:
      active || (approved && disposition === "Inconclusive" && !o.resolvedAt),
    verifiedAchievement: approved && m.tvo !== null,
    metric,
    unit,
    direction,
    target,
    actual,
    primary: verified ? m.primary : null,
    guards,
    guardMiss,
    verified,
    contract: m.check,
    technicalDeliveryAt: o.technicalDeliveryAt,
    resolvedAt: o.resolvedAt,
    tvo: approved ? m.tvo : null,
    technical: approved ? m.technical : null,
    elapsed: approved ? m.elapsed : null,
    age: approved ? m.age : null,
    decisions,
    pending,
    blocked: !!pending && (!!r.blocked || !!r.blockers.length),
    contractReady: ready(o),
    evidenceNeeded:
      disposition !== "Stopped" &&
      (!!r.evidence.length || evaluations.some((e) => !e.complete)),
    issues,
    action:
      guardMiss && disposition === "Not Achieved"
        ? "Review the failed guardrail and agree on remediation"
        : r.action,
    requirements,
    evaluations,
    lessons,
    revisions: edits,
    workHistory: !hasWork
      ? "No authorization"
      : observed
        ? "Observed"
        : "Unknown",
  };
}
export const methods = {
  cohort:
    "Approval dates are inclusive UTC. Without dates, drafts remain in the operational view. Only approved outcomes enter disposition and elapsed measures.",
  dispositions:
    "One disposition per approval. Unsupported achievement claims and missing dispositions are held for review. An approved resolution can record a miss or stop.",
  operational:
    "Active means approved Open without resolution. Unresolved adds unresolved Inconclusive. One next human checkpoint per initiative. Blocked means a pending checkpoint with a blocker, Block or Escalate. Ready drafts have complete contract fields only. Operational counts overlap.",
  time: "UTC days rounded to two decimals. TVO runs from approval to verified achievement. Delivery ends at technical delivery. Disposition time covers Not Achieved and Stopped only. Age is floored through the reporting instant. A dash means unavailable.",
  distribution:
    "Sort valid TVOs within outcome type, risk, window, metric, unit and direction. Median averages the middle pair. P90 takes rank ceil(0.9 × n). Fewer than ten observations give limited information.",
  evidence:
    "Evaluation counts use all recorded reviews within each evidence type. Complete means all required evidence fields supplied. Reviewers may own only Independent validation assignments covering the reviewed requirements. Recorded and independently supported passes each use all evaluations of that type. Supported passes require independent review, complete evidence, valid dates and no recorded blocker. Implementation also requires a requirement link and valid work authorization. This tests records, not reviewer identity or business achievement. Failure denominators include recorded Pass and Fail only, even when a pass lacks support. Coverage counts validated mandatory requirements once each.",
  learning:
    "Approval requires a verified lesson, observation, evidence and approval reference. Applied requires an applied version. Subsequent use requires a later approved initiative ID in scope and a matching Lesson reference. Outstanding actions have a proposed change without supported application.",
  rework:
    "Count paired material edit snapshots following a recorded work authorization. The rework proxy counts revised initiatives over authorized initiatives with a captured authorization or paired edit. Missing history is unknown. Repeated failures share evidence type and normalized expected text across initiatives.",
};
export function portfolio(rows: Outcome[], filter: Filter, clock: number) {
  const { type, from = "", to = "", ids } = filter;
  const invalid = !!(
    (from && !Number.isFinite(time(from))) ||
    (to && !Number.isFinite(time(to))) ||
    (from && to && from > to)
  );
  const pool = rows.filter(
    (o) => o.type === type && (!ids || ids.includes(o.id)),
  );
  const selected = pool.filter((x) => {
    if (invalid) return false;
    if (!hasApproval(x) || !(time(x.approvedAt) <= clock)) return !from && !to;
    const day = new Date(time(x.approvedAt)).toISOString().slice(0, 10);
    return (!from || day >= from) && (!to || day <= to);
  });
  const records = selected.map((o) => describe(o, selected, clock));
  if (filter.sort === "Title")
    records.sort((a, b) => a.title.localeCompare(b.title));
  if (filter.sort === "Newest approval")
    records.sort(
      (a, b) =>
        (b.approved ? time(b.approvedAt) : 0) -
        (a.approved ? time(a.approvedAt) : 0),
    );
  if (filter.sort === "Oldest unresolved")
    records.sort((a, b) => (b.age ?? -1) - (a.age ?? -1));
  const approved = records.filter((x) => x.approved);
  const status = dispositions.map((label) => ({
    label,
    count: approved.filter((x) =>
      label === "Achieved" ? x.verifiedAchievement : x.disposition === label,
    ).length,
  }));
  const held = approved.length - status.reduce((n, x) => n + x.count, 0);
  const groups = new Map<string, typeof records>();
  for (const x of approved) {
    if (!x.verifiedAchievement) continue;
    const key = JSON.stringify([
      x.category,
      x.risk,
      x.window,
      x.metric,
      x.unit,
      x.direction,
    ]);
    const g = groups.get(key) ?? [];
    g.push(x);
    groups.set(key, g);
  }
  const cohorts = Array.from(groups, ([key, g]) => ({
    terms: JSON.parse(key) as string[],
    ids: g.map((x) => x.id),
    ...distribution(g.map((x) => x.tvo)),
  }));
  const evals = records.flatMap((x) => x.evaluations);
  const evaluations = (
    ["Implementation", "Business", "Permissions"] as const
  ).map((kind) => {
    const a = evals.filter((e) => e.kind === kind);
    return {
      kind,
      total: a.length,
      conclusive: a.filter((e) => e.result === "Pass" || e.result === "Fail")
        .length,
      pass: a.filter((e) => e.result === "Pass").length,
      supported: a.filter((e) => e.result === "Pass" && !e.unsupported).length,
      fail: a.filter((e) => e.result === "Fail").length,
      inconclusive: a.filter((e) => e.result === "Inconclusive").length,
      untested: a.filter((e) => e.result === "Not evaluated").length,
      unsupported: a.filter((e) => e.unsupported).length,
      independent: a.filter((e) => e.independent).length,
      complete: a.filter((e) => e.complete).length,
    };
  });
  const failures = new Map<string, Set<string>>();
  const included = new Set(records.map((x) => x.id));
  for (const o of pool.filter((x) => included.has(x.id)))
    for (const v of o.validations) {
      if (v.result !== "Fail" || !v.expected.trim()) continue;
      const key = v.kind + " · " + norm(v.expected);
      const hits = failures.get(key) ?? new Set<string>();
      hits.add(o.id);
      failures.set(key, hits);
    }
  const patterns = Array.from(failures, ([criterion, hits]) => ({
    criterion,
    ids: [...hits],
  })).filter((x) => x.ids.length > 1);
  const l = records.flatMap((x) => x.lessons),
    req = records.flatMap((x) => x.requirements);
  const counts = {
    total: records.length,
    approved: approved.length,
    drafts: records.length - approved.length,
    active: records.filter((x) => x.active).length,
    unresolved: records.filter((x) => x.unresolved).length,
    pending: records.filter((x) => x.pending).length,
    evidenceNeeded: records.filter((x) => x.evidenceNeeded).length,
    readyDrafts: records.filter((x) => !x.approved && x.contractReady).length,
    blocked: records.filter((x) => x.blocked).length,
    expired: records.filter((x) =>
      x.decisions.some((d) => d.status === "Expired"),
    ).length,
    invalidated: records.filter((x) =>
      x.decisions.some((d) => d.status === "Invalidated"),
    ).length,
    review: records.filter((x) => x.issues.length).length,
    guardMiss: records.filter((x) => x.guardMiss).length,
    verified: approved.filter((x) => x.verifiedAchievement).length,
    held,
  };
  const coverage = {
    mandatory: req.length,
    validated: req.filter((x) => !x.issues.length).length,
  };
  const learning = {
    revisions: records.flatMap((x) => x.revisions).length,
    documented: l.filter((x) => x.documented).length,
    approved: l.filter((x) => x.approved).length,
    applied: l.filter((x) => x.applied).length,
    subsequent: l.filter((x) => x.subsequent).length,
    outstanding: l.filter((x) => x.outstanding).length,
  };
  return {
    format: "aod-executive/1",
    asOf: new Date(clock).toISOString(),
    type,
    sort: filter.sort || "Workspace order",
    rework: {
      revised: records.filter((x) => x.revisions.length).length,
      observed: records.filter((x) => x.workHistory === "Observed").length,
      unknown: records.filter((x) => x.workHistory === "Unknown").length,
    },
    from,
    to,
    invalid,
    methods,
    excluded: pool.length - records.length,
    counts,
    status,
    coverage,
    samples: {
      technical: records.filter((x) => x.technical !== null).length,
      disposition: records.filter((x) => x.elapsed !== null).length,
      age: records.filter((x) => x.age !== null).length,
    },
    cohorts,
    evaluations,
    learning,
    patterns,
    records,
  };
}
export type Report = ReturnType<typeof portfolio>;
export function executiveFiles(report: Report) {
  const json = JSON.stringify(report, null, 2);
  if (report.invalid || credential(json))
    throw Error(
      "Check the period and remove possible credentials before exporting.",
    );
  const literal = (text: string) =>
    "    " + text.replaceAll(/\r\n?|\n/g, "\n    ");
  const totals = (obj: object) =>
    Object.entries(obj)
      .map(([key, n]) => key + " · " + n)
      .join("  /  ");
  const markdown = [
    "# Executive intelligence",
    literal(
      report.type +
        (report.type === "Live" ? "" : " · Fictional") +
        " · " +
        report.asOf +
        "\nApproved from " +
        (report.from || "beginning") +
        " through " +
        (report.to || "report date") +
        " UTC · " +
        report.excluded +
        " excluded",
    ),
    "## Portfolio",
    literal(
      totals(report.counts) +
        "\n" +
        report.status.map((s) => s.label + " · " + s.count).join(" / "),
    ),
    "## Time to Validated Outcome",
    literal("Sample sizes · " + totals(report.samples)),
    ...report.cohorts.map((g) =>
      literal(
        g.terms.join(" · ") +
          "\nMedian " +
          days(g.median) +
          " / P90 " +
          days(g.p90) +
          " / n = " +
          g.n +
          (g.n < 10 ? " · Small sample" : "") +
          "\n" +
          g.ids.join(", "),
      ),
    ),
    ...(!report.cohorts.length
      ? ["No verified achievements in this cohort."]
      : []),
    "## Evaluation and learning",
    literal("Initiative rework · " + totals(report.rework)),
    literal(
      "Mandatory validated · " +
        report.coverage.validated +
        " / " +
        report.coverage.mandatory,
    ),
    ...report.evaluations.map((x) => literal(totals(x))),
    literal(totals(report.learning)),
    ...report.patterns.map((x) =>
      literal("Repeated failure · " + x.criterion + " · " + x.ids.join(", ")),
    ),
    "## Leadership review",
    ...report.records.map(
      (x, i) =>
        "### Initiative " +
        (i + 1) +
        "\n\n" +
        literal(
          [
            x.title + " · " + x.id + " · r" + x.revision + " · " + x.owner,
            (x.approved ? "Approved" : "Unapproved") +
              " · " +
              x.disposition +
              " · " +
              x.contract +
              " · " +
              (x.verifiedAchievement
                ? "Verified achievement"
                : "No verified achievement"),
            "Approved " +
              (x.approvedAt ?? "—") +
              " / Delivered " +
              (x.technicalDeliveryAt ?? "—") +
              " / Resolved " +
              (x.resolvedAt ?? "—"),
            "Technical " +
              days(x.technical) +
              " / Disposition " +
              days(x.elapsed) +
              " / TVO " +
              days(x.tvo) +
              " / Age " +
              days(x.age),
            x.metric +
              " · " +
              (x.actual ?? "—") +
              " " +
              x.unit +
              " / " +
              x.direction +
              " " +
              (x.target ?? "—"),
            ...x.guards.map(
              (g) =>
                g.metric +
                " · " +
                (g.actual ?? "—") +
                " " +
                g.unit +
                " / " +
                g.direction +
                " " +
                (g.threshold ?? "—") +
                " · " +
                (g.pass === null
                  ? "Unverified or incomplete"
                  : g.pass
                    ? "Pass"
                    : "Miss"),
            ),
            ...x.decisions.map(
              (d) => d.gate + " · " + d.status + " · " + (d.id ?? "—"),
            ),
            ...x.requirements.map(
              (s) =>
                "Requirement " +
                s.id +
                " · " +
                (s.issues.join(", ") || "Validated"),
            ),
            ...x.evaluations.map(
              (e) =>
                e.kind +
                " · " +
                e.id +
                " · " +
                e.result +
                " · " +
                (e.issues.join(", ") || "No recorded gaps"),
            ),
            ...x.revisions.map((h) => h.id + " · " + h.event),
            ...x.lessons.map(
              (l) =>
                "Lesson " +
                l.id +
                " · " +
                l.change +
                " · " +
                (l.subsequent ||
                  (l.applied
                    ? "Applied " + l.version
                    : l.approved
                      ? "Approved"
                      : "Review")),
            ),
            "Review · " + (x.issues.join(" / ") || "No recorded gaps"),
            "Next · " + x.action,
          ].join("\n"),
        ),
    ),
    "## Measurement notes",
    ...Object.values(methods),
  ].join("\n\n");
  const csv = csvText(
    report.records.map((r) => ({
      workspace: report.type,
      id: r.id,
      revision: r.revision,
      title: r.title,
      owner: r.owner,
      approved: r.approved,
      approvedAt: r.approvedAt,
      disposition: r.disposition,
      verifiedAchievement: r.verifiedAchievement,
      metric: r.metric,
      unit: r.unit,
      direction: r.direction,
      target: r.target,
      actual: r.actual,
      contract: r.contract,
      guardMiss: r.guardMiss,
      technicalDays: r.technical,
      dispositionDays: r.elapsed,
      tvoDays: r.tvo,
      ageDays: r.age,
      decision: r.pending,
      issues: r.issues.join(" | "),
      next: r.action,
    })),
  );
  return { json, markdown, csv };
}
