import { contextBlockers } from "./context";
import { requirePlan } from "./graph";
import {
  type Outcome,
  expired,
  ready,
  completed,
  gates,
  path,
  latest,
  definition,
  material,
  drift,
  outsideAssignments,
  accepted,
  link,
  measure,
  time,
  snapshot,
  now,
} from "./domain";
export const collections = [
  "contexts",
  "specs",
  "packets",
  "validations",
  "decisions",
  "lessons",
] as const;
export function fresh(o: Outcome) {
  const b = link(o);
  return {
    contexts: {
      ...b,
      title: "",
      reference: "",
      version: "",
      authority: "",
      priority: "",
      reviewedAt: null,
      freshDays: null,
      conflict: "",
      applicability: "",
      access: "",
      owner: "",
      approved: false,
    },
    specs: {
      ...b,
      version: "1",
      scope: "",
      mandatory: true,
      behavior: "",
      tests: "",
      edge: "",
      exclusions: "",
      dependencies: "",
      approval: "",
    },
    packets: {
      ...b,
      specIds: [],
      contextIds: [],
      role: "",
      owner: "",
      scope: "",
      allowed: "",
      prohibited: "",
      dependencies: "",
      handoff: "",
      retry: "",
      status: "Draft",
      reviewer: "",
    },
    validations: {
      ...b,
      specIds: [],
      kind: "Implementation",
      method: "",
      expected: "",
      actual: "",
      result: "Inconclusive",
      reviewer: "",
      role: "",
      date: null,
      evidence: "",
      reproduce: "",
      blockers: "",
      exceptions: "",
    },
    decisions: {
      ...b,
      expiresAt: null,
      checkpoint: "Approve outcome",
      decision: "Proceed",
      approver: "",
      date: now(),
      scope: "",
      rationale: "",
      evidence: "",
      risk: "",
      recovery: "",
      revision: o.revision,
    },
    lessons: {
      ...b,
      observation: "",
      evidence: "",
      classification: "Hypothesis",
      applicability: "",
      owner: "",
      change: "",
      destination: "Context",
      approval: "",
      applied: "",
      later: "",
      recurrence: "",
    },
  } satisfies { [K in (typeof collections)[number]]: Outcome[K][number] };
}
export { stale } from "./identity";
function invalidate(o: Outcome, from: number, reason: string) {
  let affected = false;
  for (const d of o.decisions) {
    if (
      d.revision === o.revision &&
      gates.indexOf(d.checkpoint) >= from &&
      d.decision === "Proceed" &&
      !d.invalidated
    ) {
      d.invalidated = reason;
      affected = true;
    }
  }
  if (affected) {
    o.checkpoint = gates[from];
    o.disposition = "Open";
    o.resolvedAt = null;
  }
  return affected;
}
export function revise(before: Outcome, o: Outcome) {
  if (o.type !== "Live") return;
  const previous = { ...before, history: o.history };
  if (definition(before) !== definition(o)) {
    snapshot(previous, "Before edit");
    o.revision++;
    delete o.deliveryReview;
    o.approvedAt = null;
    o.approvedRevision = null;
    o.evidenceVerified = false;
    o.resolvedAt = null;
    o.technicalDeliveryAt = null;
    o.criteriaResult = "Pending";
    o.disposition = "Open";
    o.checkpoint = "Draft";
    snapshot(o, "Revised draft");
    return;
  }
  const old = material(before);
  const changes = material(o).filter((entry, i) => entry[2] !== old[i][2]);
  if (!changes.length) return;
  const reason = "Changed " + changes.map((x) => x[1]).join(", ");
  snapshot(previous, "Before edit · " + reason);
  const from = changes[0][0];
  if (invalidate(o, from, reason)) o.evidenceVerified = false;
  snapshot(o, reason);
}
type Decision = Outcome["decisions"][number];
export function decide(
  o: Outcome,
  d: Decision,
  status: Outcome["disposition"],
  clock: number,
) {
  if (
    ![
      d.approver,
      d.rationale,
      d.evidence,
      d.date,
      d.risk,
      d.recovery,
      d.scope,
    ].every((v) => v?.trim()) ||
    !(time(d.date, o.type === "Live") <= clock)
  )
    throw Error(
      "Complete every decision field with a valid, non-future timestamp.",
    );
  const step = d.checkpoint,
    go = d.decision === "Proceed";
  const index = gates.indexOf(step);
  if (
    d.expiresAt &&
    (!go ||
      index < 2 ||
      index > 4 ||
      !(
        time(d.expiresAt, true) > clock &&
        time(d.expiresAt, true) > time(d.date)
      ))
  )
    throw Error(
      "Use a future expiry with UTC offset only for Proceed at work, acceptance or release.",
    );
  if (o.type === "Live") {
    if (
      go &&
      index > 1 &&
      !(index === 5 && status === "Stopped") &&
      path(o).some((i) => i < index && expired(o, i, clock))
    )
      throw Error("Renew expired approval before proceeding.");
    if (!index || d.revision !== o.revision)
      throw Error("Select a checkpoint for the current revision.");
    const previous = o.decisions.findLast((x) => x.revision === o.revision);
    if (previous && time(d.date) < time(previous.date))
      throw Error("The decision precedes an earlier checkpoint.");
    const stopping = step === "Resolve outcome" && status === "Stopped" && go;
    const route = path(o, stopping ? "Stopped" : "Open");
    if (!route.includes(index))
      throw Error(
        "This contract documents no technical release. Review the exception before recording technical gates.",
      );
    if (
      index > 1 &&
      !completed(o, index - 1, d.date, stopping ? "Stopped" : "Open")
    )
      throw Error(
        "Complete earlier checkpoints in order. Resolve any blocks or renewed reviews first.",
      );
    if (index === 1 && go && !ready(o))
      throw Error(
        "Complete the contract, scope, evaluation window, guardrails and evidence plan first.",
      );
    if (o.noReleaseReason.trim() && o.technicalDeliveryAt && !stopping)
      throw Error(
        "Remove the delivery timestamp or revise the no-release exception.",
      );
    if (
      go &&
      index < 5 &&
      !expired(o, index, clock) &&
      !drift(o, index) &&
      latest(o, index)?.decision === "Proceed" &&
      !latest(o, index)?.invalidated
    )
      throw Error(
        "Checkpoint already approved. Record a block or revise the underlying work to reopen it.",
      );
    if (go && index >= 2 && (index < 5 || status === "Achieved")) {
      const problems = contextBlockers(o, clock);
      if (problems.length)
        throw Error("Review assignment context. " + problems[0]);
    }
    if (go && index === 2) requirePlan(o, clock);
    if (go && index === 5 && status === "Open")
      throw Error(
        "Choose a final disposition or escalate inconclusive evidence.",
      );
    if (go && index === 5 && status === "Not Achieved") {
      const r = measure(
        { ...o, disposition: status, resolvedAt: d.date },
        clock,
      );
      if (
        !o.evidenceVerified ||
        r.check === "Missing inputs" ||
        r.flags.includes("Review miss vs contract")
      )
        throw Error(
          "Record a verified miss or use Inconclusive until evidence is available.",
        );
    }
    if (
      go &&
      index === 5 &&
      o.technicalDeliveryAt &&
      !(
        time(o.approvedAt) <= time(o.technicalDeliveryAt) &&
        time(o.technicalDeliveryAt) <= time(d.date)
      )
    )
      throw Error("Delivery must fall between approval and resolution.");
    if (
      go &&
      index === 4 &&
      o.validations.some((v) => v.kind !== "Business" && v.blockers.trim())
    )
      throw Error("Clear implementation blockers before release.");
  }
  if (o.type === "Live" && go) {
    if (
      step === "Accept implementation" &&
      (!outsideAssignments(o, d.approver) ||
        !accepted(o, "Implementation", d.date))
    )
      throw Error(
        "Provide a linked, independent passing implementation review for every mandatory requirement and a separate approver from the implementer.",
      );
    if (step === "Resolve outcome" && status === "Achieved") {
      const test = measure(
        {
          ...o,
          decisions: [...o.decisions, d],
          disposition: status,
          resolvedAt: d.date,
        },
        clock,
      );
      if (
        test.tvo === null ||
        !ready(o) ||
        !accepted(o, "Business", d.date) ||
        o.validations.some((v) => v.blockers.trim())
      )
        throw Error(
          "Achievement unsupported. Check thresholds, dates and additional criteria, clear blockers and record a complete independent Business pass with verified evidence.",
        );
    }
  }
  if (o.type === "Live") {
    snapshot(o, "Before decision · " + step);
    if (go && expired(o, index, clock))
      invalidate(o, index, "Expired approval renewed");
    if (go && drift(o, index))
      invalidate(o, index, "Replaced after renewed review");
    if (!go) {
      invalidate(o, index, d.decision + " at " + step);
      if (index === 1) {
        o.approvedAt = null;
        o.approvedRevision = null;
        o.evidenceVerified = false;
      }
    }
  }
  o.decisions.push(d);
  o.checkpoint = step;
  if (go && step === "Approve outcome") {
    o.approvedAt = d.date;
    o.approvedRevision = o.revision;
  }
  if (step === "Resolve outcome" && (go || d.decision === "Escalate")) {
    o.disposition = go ? status : "Inconclusive";
    o.resolvedAt = ["Open", "Inconclusive"].includes(o.disposition)
      ? null
      : d.date;
  }
  snapshot(o, step + " · " + d.decision);
}
export function feed(o: Outcome, l: Outcome["lessons"][number]) {
  if (
    !l.change.trim() ||
    !l.approval.trim() ||
    !l.evidence.trim() ||
    l.classification !== "Verified lesson"
  )
    throw Error(
      "Verify the lesson and record evidence, approval and a proposed change first.",
    );
  const rows = fresh(o),
    ref = "Lesson " + l.id;
  if (l.destination === "Context")
    o.contexts.push({
      ...rows.contexts,
      title: l.change,
      reference: ref,
      owner: l.owner,
    });
  else if (l.destination === "Specification")
    o.specs.push({ ...rows.specs, behavior: l.change, dependencies: ref });
  else
    o.validations.push({
      ...rows.validations,
      expected: l.change,
      method: ref,
    });
}

// Both editors use the same revision and disposition history path.
export function reviseEdit(before: Outcome, next: Outcome) {
  revise(before, next);
  if (before.disposition !== next.disposition)
    snapshot(next, "Disposition changed");
}
