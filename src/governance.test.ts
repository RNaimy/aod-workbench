import { expect, it } from "vitest";
import { demo } from "./examples";
import {
  type Outcome,
  measure,
  readiness,
  coverage,
  gates,
  link,
  now,
} from "./domain";
import { decide, revise } from "./workflow";
import { parse, restore } from "./store";
const clock = Date.parse("2026-12-29T23:59:00Z");
function live(n = 5) {
  const o = parse({ schema: 1, outcomes: [demo(0)] }).outcomes[0];
  o.history = [];
  for (const row of [
    o,
    ...o.specs,
    ...o.contexts,
    ...o.validations,
    ...o.decisions,
    ...o.lessons,
    ...o.packets,
  ])
    row.type = "Live";
  o.decisions.length = n;
  if (n < 5) {
    o.disposition = "Open";
    o.resolvedAt = null;
  }
  if (n < 4) o.technicalDeliveryAt = null;
  return o;
}
function record(
  o: Outcome,
  index: number,
  status: Outcome["disposition"] = "Open",
  vote: Outcome["decisions"][number]["decision"] = "Proceed",
) {
  const d = {
    ...o.decisions[0],
    ...link(o),
    decision: vote,
    checkpoint: gates[index],
    date: new Date(clock).toISOString(),
  };
  decide(o, d, status, clock);
}
it("rejects duplicate, skipped and reversed decisions", () => {
  const o = live(1);
  expect(() => record(o, 1)).toThrow(/already/);
  for (const i of [3, 4, 5])
    expect(() => record(o, i, "Achieved")).toThrow(/earlier/);
  expect(() =>
    decide(
      o,
      {
        ...o.decisions[0],
        checkpoint: "Authorize work",
        date: "2026-09-30T00:00Z",
      },
      "Open",
      clock,
    ),
  ).toThrow(/precedes/);
  expect(o.decisions).toHaveLength(1);
});
it("blocks and escalations cannot serve as approvals", () => {
  for (const vote of ["Block", "Escalate"] as const) {
    const o = live(1);
    record(o, 2, "Open", vote);
    expect(readiness(o, clock).blockers.join()).toContain(vote);
    expect(() => record(o, 3)).toThrow(/earlier/);
    record(o, 5, "Stopped");
    expect(o.disposition).toBe("Stopped");
    expect(measure(o, clock).tvo).toBeNull();
  }
});
it("no technical release needs a reason and work approval", () => {
  const o = live(1);
  o.noReleaseReason = "Policy-only change";
  expect(() => record(o, 5, "Achieved")).toThrow(/earlier/);
  o.decisions.push({ ...demo(0).decisions[1] });
  expect(() => record(o, 3)).toThrow(/no technical release/);
  record(o, 5, "Achieved");
  expect(measure(o, clock).tvo).toBeGreaterThan(0);
  o.noReleaseReason = "";
  expect(measure(o, clock).tvo).toBeNull();
});
it("independent passing evidence must cover each mandatory requirement", () => {
  const o = live(2);
  const s = { ...o.specs[0], ...link(o) };
  o.specs.push(s);
  expect(coverage(o, clock).done).toBe(1);
  expect(() => record(o, 3)).toThrow(/every mandatory/);
  s.mandatory = false;
  expect(coverage(o, clock).total).toBe(1);
  s.mandatory = true;
  o.validations[0].specIds.push(s.id);
  o.validations[0].reviewer = " LEE ";
  expect(() => record(o, 3)).toThrow(/independent/);
  o.validations[0].reviewer = "Independent";
  o.validations[0].result = "Fail";
  expect(() => record(o, 3)).toThrow(/every mandatory/);
  o.validations[0].result = "Pass";
  record(o, 3);
  expect(readiness(o, clock).pending).toBe(4);
});
const edits: [string, number, (o: Outcome) => void][] = [
  ["context", 2, (o) => (o.contexts[0].reference = "Changed")],
  ["requirements", 2, (o) => (o.specs[0].tests = "New test")],
  ["permissions", 2, (o) => (o.packets[0].allowed = "Write")],
  [
    "implementation evidence",
    3,
    (o) => (o.validations[0].evidence = "Changed"),
  ],
  ["business evidence", 5, (o) => (o.validations[1].evidence = "Changed")],
  ["measurements", 5, (o) => (o.actual = 0)],
];
for (const [label, gate, edit] of edits)
  it("renews " + label + " and retains original records through backup", () => {
    const before = live(),
      o = structuredClone(before);
    edit(o);
    revise(before, o);
    const saved = restore(JSON.stringify({ schema: 1, outcomes: [o] }))
      .outcomes[0];
    const h = saved.history[0];
    expect(h.archive?.actual).toBe(7.8);
    expect(h.archive?.validations).toEqual(before.validations);
    expect(h.archive?.decisions).toEqual(before.decisions);
    expect(h.contract.guards).toEqual(before.guards);
    expect(h.disposition).toBe("Achieved");
    expect(saved.disposition).toBe("Open");
    expect(measure(saved, clock).tvo).toBeNull();
    expect(readiness(saved, clock).pending).toBe(gate);
    expect(readiness(saved, clock).renewal).toContain(label);
    expect(saved.decisions[gate - 2].invalidated).toBeUndefined();
  });
it("preserves approvals on a metadata-only update", () => {
  const o = live(),
    next = structuredClone(o);
  next.contexts[0].updatedAt = now();
  revise(o, next);
  expect(measure(next, clock).tvo).toBe(17);
});
it("missing release in historical Live data suppresses TVO", () => {
  const o = live();
  o.decisions.splice(3, 1);
  expect(measure(o, clock).flags).toContain("Governance review required");
  expect(measure(o, clock).tvo).toBeNull();
});
it("compares restored changes to the work approval snapshot", () => {
  const o = live(1);
  record(o, 2);
  const w = restore(JSON.stringify({ schema: 1, outcomes: [o] }));
  expect(readiness(w.outcomes[0], clock).pending).toBe(3);
  w.outcomes[0].packets[0].prohibited = "Replaced outside the editor";
  expect(readiness(w.outcomes[0], clock).renewal).toContain(
    "Renew Authorize work",
  );
});
it("rejects an unsupported negative disposition", () => {
  const o = live(4);
  expect(() => record(o, 5, "Not Achieved")).toThrow(/verified miss/);
  o.guards[0].actual = 74;
  record(o, 5, "Not Achieved");
  expect(o.disposition).toBe("Not Achieved");
});
it("requires a new test after work authorization changes", () => {
  const o = live();
  const next = structuredClone(o);
  next.packets[0].allowed = "Read-only staging";
  revise(o, next);
  expect(coverage(next, clock).done).toBe(0);
  record(next, 2);
  expect(() => record(next, 3)).toThrow(/mandatory/);
  next.validations[0].date = new Date(clock).toISOString();
  record(next, 3);
  expect(readiness(next, clock).pending).toBe(4);
});
