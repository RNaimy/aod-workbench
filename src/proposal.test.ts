import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import {
  patterns,
  choices,
  start,
  matches,
  suggest,
  read,
  preview,
  numberValue,
  problems,
} from "./proposal";
import { draft, hasApproval, measure, ready } from "./domain";
import { demo } from "./examples";
import { storage, seed, parse, restore, StaleWorkspace } from "./store";

it("requires clarification when vague or multiple metrics fit", () => {
  expect(matches("Help customers")).toEqual([]);
  expect(matches("Increase activation and reduce errors")).toEqual([
    "uptake",
    "quality",
  ]);
  expect(matches("faster shortlists")).toEqual(["speed"]);
});
for (const pattern of choices)
  it("suggests structure only for " + pattern, () => {
    const o = start(false),
      raw = {
        ...read(o),
        intent: "Improve",
        metric: "Existing metric",
        baseline: "0",
      };
    const f = suggest(raw, pattern);
    expect(patterns[pattern].why.length).toBeGreaterThan(50);
    expect(f.metric).toBe(raw.metric);
    expect(f.baseline).toBe("0");
    expect(f).toMatchObject({
      target: "",
      threshold: "",
      owner: "",
      window: "",
    });
    const { o: next } = preview(o, f, false);
    expect(next).toMatchObject({
      actual: null,
      evidenceVerified: false,
      approvedAt: null,
      decisions: [],
      baseline: 0,
    });
    expect(ready(next)).toBe(false);
    expect(next.guards[0].actual).toBeNull();
  });
it("accepts decimal and zero inputs without coercing blanks or ranges", () => {
  expect(numberValue(" ")).toBeNull();
  expect(numberValue("0")).toBe(0);
  expect(numberValue("-0.05")).toBe(-0.05);
  for (const s of ["3-5", "NaN", "Infinity", "1e309", "0x80", "7%"])
    expect(numberValue(s)).toBeNaN();
  for (const direction of ["At most", "At least"]) {
    const f = {
      ...read(draft()),
      direction,
      baseline: "0",
      target: direction === "At most" ? "5" : "-5",
    };
    expect(problems(f).target).toMatch(/beats/);
    expect(() => preview(draft(), f, false)).toThrow();
  }
});
it("previews five renewals without mutating the original or losing evidence", () => {
  const o = parse({ schema: 1, outcomes: [demo(0)] }).outcomes[0];
  expect(() => preview(o, read(o), true)).toThrow(/Practice/);
  o.history = [];
  for (const r of [
    o,
    ...o.contexts,
    ...o.specs,
    ...o.validations,
    ...o.packets,
    ...o.lessons,
    ...o.decisions,
  ])
    r.type = "Live";
  o.guards.push({ ...o.guards[0] });
  const original = structuredClone(o);
  const { o: next, affected } = preview(o, { ...read(o), target: "7" }, true);
  expect(o).toEqual(original);
  expect(affected).toEqual(o.decisions.map((d) => d.checkpoint));
  expect(next.revision).toBe(o.revision + 1);
  expect(hasApproval(next)).toBe(false);
  expect(next.decisions).toEqual(o.decisions);
  expect(next.guards).toEqual(o.guards);
  expect(next.history[0]).toMatchObject({
    contract: { target: 8 },
    disposition: "Achieved",
  });
  expect(next.history[0].archive).toMatchObject({
    actual: 7.8,
    validations: o.validations,
    decisions: o.decisions,
  });
  expect(measure(next, Date.parse("2026-12-29T23:59Z")).tvo).toBeNull();
  expect(
    restore(JSON.stringify({ schema: 1, outcomes: [next] })).outcomes[0],
  ).toEqual(next);
});
it("allows one writer when two tabs race to commit", async () => {
  const w = await storage(seed());
  const write = (title: string) =>
    storage({ ...w, outcomes: [...w.outcomes, { ...draft(), title }] }, w);
  const outcomes = await Promise.allSettled([write("One"), write("Two")]);
  expect(outcomes.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(outcomes.find((r) => r.status === "rejected")?.reason).toBeInstanceOf(
    StaleWorkspace,
  );
  expect((await storage()).outcomes).toHaveLength(5);
});
