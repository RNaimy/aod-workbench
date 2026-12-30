import { it, expect } from "vitest";
import { demo } from "./examples";
import { measure, now } from "./domain";
import { decide, revise, stale } from "./workflow";
import { csv, bundle, packet } from "./export";
it("material revisions retain old target and need new approval", () => {
  const old = demo(0);
  old.type = "Live";
  const o = structuredClone(old);
  o.target = 9;
  revise(old, o);
  expect(o.history.at(-2)?.contract.target).toBe(8);
  expect(o.revision).toBe(2);
  expect(o.approvedAt).toBeNull();
  expect(o.disposition).toBe("Open");
  expect(measure(o, Date.now()).tvo).toBeNull();
  decide(
    o,
    { ...o.decisions[0], revision: 2, date: now() },
    "Open",
    Date.now(),
  );
  expect(o.approvedRevision).toBe(2);
});
it("independent acceptance", () => {
  const o = demo(0);
  o.type = "Live";
  const review = o.decisions[2];
  o.decisions.length = 2;
  expect(() =>
    decide(
      o,
      { ...review, date: now(), approver: " lee " },
      "Open",
      Date.now(),
    ),
  ).toThrow(/independent/);
});
it("staleness", () =>
  expect(stale(demo(0).contexts[0], Date.UTC(2028, 0))).toBe(true));
it("spreadsheet formulas escaped and sample rows excluded", () => {
  const o = demo(0);
  o.type = "Live";
  o.title = " =1+2";
  o.owner = "@SUM(A1)";
  const value = csv([o, demo(1)], Date.now());
  expect(value).toContain("' =1+2");
  expect(value).toContain("'@SUM");
  expect(value).not.toContain("Speed without");
});
it("markdown includes full trace and boundaries", () => {
  const o = demo(1);
  expect(bundle(o)).toContain(o.decisions[0].id);
  expect(packet(o, o.packets[0])).toContain(o.specs[0].id);
  expect(bundle(o)).toContain("Stop and escalate");
});
it("preserves a contradictory Live designation but excludes it from TVO", () => {
  const o = demo(0);
  o.type = "Live";
  const clock = Date.UTC(2026, 11, 29);
  expect(measure(o, clock).tvo).toBe(17);
  o.validations = [];
  expect(measure(o, clock).tvo).toBeNull();
  expect(measure(o, clock).flag).toBe("Achievement unsupported");
});
