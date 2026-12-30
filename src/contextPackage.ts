import { type Outcome, completed, link, hasApproval } from "./domain";
import { type Assignment, gaps } from "./graph";
import { inspect, managed, type Source } from "./context";

// Only reviewed summaries leave the Studio. Local notes and whole records never enter this projection.
export function credential(text: string) {
  return /(?:bearer\s+\S+|(?:api[_ -]?key|access[_ -]?token|authorization|password|secret|token|signature|credential|passwd|private[_ -]?key)["']?\s*[:=]\s*\S+|-----BEGIN [\w ]*PRIVATE KEY|(?:sk-|gh[pousr]_|github_pat_|AKIA)[a-zA-Z0-9_-]{10,}|eyJ[\w-]+\.[\w-]+\.[\w-]+|:\/\/[^\s/]+@)/i.test(
    text,
  );
}
export function previewPackage(o: Outcome, p: Assignment, clock: number) {
  const { included, issues, decisions } = inspect(o, p, clock);
  const missing = gaps(o, p);
  if (missing.length)
    issues.push("Complete assignment · " + missing.join(", "));
  if (!o.intent.trim() || !o.plan.trim())
    issues.push("Complete the business objective and evidence plan.");
  const review =
    completed(o, 2, new Date(clock).toISOString(), "Open") &&
    o.type === "Live" &&
    o.disposition === "Open";
  if (issues.length) return { issues, json: "", markdown: "" };
  const data = {
    format: "aod-context/1",
    purpose: "Reference only. No permission or execution granted.",
    workStatus: review
      ? "Work decision recorded. Check current governance."
      : "No active Live work authorization",
    outcome: {
      id: o.id,
      revision: o.revision,
      type: o.type,
      title: o.title,
      objective: o.intent,
      contractStatus: hasApproval(o) ? "Approved" : "Unapproved",
      metric: o.metric,
      direction: o.direction,
      target: o.target,
      unit: o.unit,
      window: o.window,
      criteria: o.criteria,
      constraints: o.scope,
      guardrails: o.guards.map(({ metric, unit, direction, threshold }) => ({
        metric,
        unit,
        direction,
        threshold,
      })),
    },
    assignment: {
      id: p.id,
      role: p.role,
      actor: p.actor,
      owner: p.owner,
      scope: p.scope,
      allowed: p.allowed,
      prohibited: p.prohibited,
      requiredInputs: p.inputs,
      incomingHandoffs: (o.edges ?? [])
        .filter((edge) => edge.to === p.id)
        .map((edge) => ({ from: edge.from, artifact: edge.handoff })),
      expectedOutput: p.output,
      reviewer: p.reviewer,
    },
    specifications: o.specs
      .filter((s) => p.specIds.includes(s.id))
      .map(({ id, version, behavior, tests, exclusions, edge }) => ({
        id,
        version,
        behavior,
        tests,
        exclusions,
        edge,
      })),
    sources: included.map((c) => {
      const grant = p.grants?.find((g) => g.sourceId === c.id);
      return {
        id: c.id,
        name: c.title,
        type: c.policy.kind,
        version: c.version,
        topic: c.policy.topic,
        priority: c.priority,
        instruction: c.content.rule,
        authority: c.authority,
        reference: c.reference,
        restrictions: c.access,
        applicability: grant?.reason,
        approvedBy: c.policy.approver,
        reviewedAt: c.reviewedAt,
        reviewDays: c.freshDays,
        effectiveAt: c.policy.effectiveAt,
        expiresAt: c.policy.expiresAt,
      };
    }),
    requiredEvidence: o.plan,
    outstandingConflicts: [],
    resolutions: decisions.map((r) => ({
      winner: r.winner,
      reviewer: r.by,
      reason: r.reason,
      date: r.date,
    })),
  };
  const json = JSON.stringify(data, null, 2);
  if (credential(json) || included.some((c) => /[?#]/.test(c.reference)))
    return {
      issues: [
        "Possible credential or URL parameters. Remove sensitive values and use a plain reference.",
      ],
      json: "",
      markdown: "",
    };
  if (json.length > 500000)
    return {
      issues: ["Reduce the package to 500,000 characters or fewer."],
      json: "",
      markdown: "",
    };
  // Indent all imported text so Markdown renders it as inert literal data.
  const section = (title: string, fields: object) =>
    "## " +
    title +
    "\n\n" +
    Object.entries(fields)
      .map(
        ([k, v]) =>
          "    " +
          k +
          " · " +
          (typeof v === "object" && v !== null
            ? JSON.stringify(v)
            : String(v ?? "Open")
          ).replaceAll(/\r\n?|\n/g, "\n    "),
      )
      .join("\n");
  const markdown = [
    "# Assignment context",
    section("Review", {
      format: data.format,
      purpose: data.purpose,
      workStatus: data.workStatus,
      requiredEvidence: o.plan,
      outstandingConflicts: "None",
    }),
    section("Outcome", data.outcome),
    section("Assignment", data.assignment),
    ...data.specifications.map((s, i) =>
      section("Specification " + (i + 1), s),
    ),
    ...data.sources.map((s, i) => section("Governing source " + (i + 1), s)),
    ...data.resolutions.map((r) => section("Resolution", r)),
  ].join("\n\n");
  return { issues, json, markdown };
}
export function reviewed(
  o: Outcome,
  p: Assignment,
  shown: string,
  reviewer: string,
  checked: boolean,
  clock: number,
) {
  const view = previewPackage(o, p, clock);
  if (!checked || !reviewer.trim() || credential(reviewer))
    throw Error("Record your review and confirm the complete contents.");
  if (view.issues.length || !view.json || shown !== view.json)
    throw Error("Package changed or blocked. Reopen review.");
  const record = {
    ...link(o),
    assignmentId: p.id,
    revision: o.revision,
    reviewer: reviewer.trim(),
    payload: view.json,
  };
  return {
    ...o,
    packages: [...(o.packages ?? []), record],
    updatedAt: record.createdAt,
  };
}

// Preserve the original fictional lesson only. Real and governed packets use identifiers.
export function teachingSource(o: Outcome, c: Source) {
  return (
    !managed(c) &&
    o.type !== "Live" &&
    c.access === "Read-only fictional extracts" &&
    /^EX-\d+\/source-\d+$/.test(c.reference) &&
    !credential(JSON.stringify(c))
  );
}
