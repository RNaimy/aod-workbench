import { teachingSource } from "./contextPackage";
import { type Outcome, latest, gates, completed, now } from "./domain";
import { connect, topology, planIssues, label } from "./graph";
import { packet } from "./export";
import { practice } from "./store";
import { demo } from "./examples";
import { reviseEdit } from "./workflow";

// Explicit fictional exercise. Never infer dependencies from an imported record.
export function exercise(): Outcome {
  const o = practice(demo(0));
  // This new exercise starts before work. EX-01 remains untouched.
  Object.assign(o, {
    title: "Shortlist pilot · sandbox evaluation",
    approvedAt: null,
    approvedRevision: null,
    technicalDeliveryAt: null,
    resolvedAt: null,
    actual: null,
    disposition: "Open",
    checkpoint: "Draft",
    evidenceVerified: false,
    criteriaResult: "Pending",
    history: [],
    decisions: [],
    validations: [],
    lessons: [],
  });
  for (const g of o.guards) g.actual = null;
  const [a, b, c, d] = o.packets;
  const stages = [
    [
      "AI",
      "Research",
      "Approved pilot rules",
      "Eligibility brief",
      "Compare eligibility constraints with relevance guidance.",
    ],
    [
      "AI",
      "Implementation",
      "Eligibility brief",
      "Sandbox patch",
      "Build a shortlist filter in the isolated sandbox.",
    ],
    [
      "Human",
      "Test design",
      "Eligibility brief",
      "Edge-case fixtures",
      "Define empty-result and eligibility checks before inspecting the patch.",
    ],
    [
      "Human",
      "Evaluation",
      "Sandbox patch and fixtures",
      "Independent test report",
      "Replay fixtures against the patch and document failures for review.",
    ],
  ];
  for (const [i, p] of o.packets.entries()) {
    const [actor, role, inputs, output, scope] = stages[i];
    Object.assign(p, {
      actor,
      role,
      inputs,
      output,
      scope,
      handoff: output,
      status: "Planned",
      dependencies: "",
    });
  }
  c.allowed = "Draft fixtures in the test workspace";
  d.allowed = "Run sandbox tests and read fixture outputs";
  o.edges = [
    connect(o, a.id, b.id, a.output ?? ""),
    connect(o, a.id, c.id, a.output ?? ""),
    connect(o, b.id, d.id, b.output ?? ""),
    connect(o, c.id, d.id, c.output ?? ""),
  ];
  return o;
}
export function revision(source: Outcome, draft: Outcome) {
  const next = structuredClone(draft);
  reviseEdit(source, next);
  const affected = gates.slice(1).filter((_, i) => {
    const d = latest(source, i + 1);
    return (
      d?.decision === "Proceed" &&
      !d.invalidated &&
      !!latest(next, i + 1)?.invalidated
    );
  });
  return { next, affected };
}
export function portable(o: Outcome) {
  const { ordered } = topology(o);
  const issues = planIssues(o);
  const authorized =
    o.type === "Live" &&
    o.disposition === "Open" &&
    completed(o, 2, now(), "Open");
  const status = issues.length
    ? "Incomplete plan"
    : authorized
      ? "Work authorization recorded"
      : o.type === "Practice"
        ? "Fictional exercise"
        : "Review work authorization";
  const packets = ordered.map((p, index) => ({
    order: index + 1,
    assignment: { ...p, grants: undefined, rulings: undefined },
    predecessors: (o.edges ?? []).filter((e) => e.to === p.id),
    requirements: o.specs.filter((s) => p.specIds.includes(s.id)),
    context: o.contexts
      .filter((c) => p.contextIds.includes(c.id))
      .map((c) =>
        teachingSource(o, c)
          ? c
          : { id: c.id, review: "Context Studio review required" },
      ),
    instructions: packet(o, p),
  }));
  return {
    format: "aod-plan/1",
    mode: "Planning only. No execution or permissions.",
    outcomeId: o.id,
    title: o.title,
    type: o.type,
    revision: o.revision,
    status,
    issues,
    decisions: o.decisions,
    edges: o.edges ?? [],
    packets,
  };
}
export function markdown(o: Outcome) {
  const plan = portable(o);
  return [
    "# " + plan.title,
    plan.mode,
    plan.type + " · " + plan.status,
    ...plan.issues,
    "## Human checkpoints",
    ...gates.slice(1).map((gate, i) => {
      const decision = latest(o, i + 1);
      return (
        "- " +
        gate +
        " · " +
        (decision?.invalidated
          ? "Review required"
          : (decision?.decision ?? "Pending"))
      );
    }),
    ...plan.packets.map(
      ({ order, assignment, instructions }) =>
        "## " + order + ". " + label(assignment) + "\n\n" + instructions,
    ),
  ]
    .join("\n\n")
    .replaceAll("<", "&lt;");
}
