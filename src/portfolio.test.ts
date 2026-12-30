import { expect, it } from "vitest";
import { briefing } from "./briefing";
import { portfolio, distribution, executiveFiles } from "./portfolio";
import { demo } from "./examples";
import { practice, parse } from "./store";
import { draft, link } from "./domain";
const clock = Date.parse("2026-12-30T12:00Z");
const filter = { type: "Practice" as const };
const make = () =>
  parse({
    schema: 2,
    outcomes: briefing().map((o) => ({ ...o, edges: o.edges ?? [] })),
  }).outcomes;
it("reconciles exclusive results and overlapping statuses with the six source records", () => {
  const r = portfolio(make(), filter, clock);
  expect(r.status.map((x) => x.count)).toEqual([1, 2, 1, 1, 1]);
  expect(r.counts).toMatchObject({
    approved: 6,
    total: 6,
    active: 1,
    pending: 2,
    unresolved: 2,
    verified: 2,
    guardMiss: 1,
    invalidated: 1,
    held: 0,
  });
  expect(r.cohorts).toHaveLength(1);
  expect(r.cohorts[0]).toMatchObject({ n: 2, median: 16.5, p90: 17 });
  expect(r.coverage).toEqual({ validated: 4, mandatory: 6 });
  expect(r.learning).toEqual({
    documented: 4,
    approved: 3,
    applied: 1,
    subsequent: 1,
    outstanding: 3,
    revisions: 1,
  });
  expect(r.records[1]).toMatchObject({
    primary: true,
    guardMiss: true,
    technical: 4,
    elapsed: 18,
    tvo: null,
  });
  expect(r.records[2]).toMatchObject({ primary: null, age: 29, tvo: null });
  expect(r.records[3]).toMatchObject({
    elapsed: 2,
    technical: null,
    tvo: null,
  });
});
it("isolates record types, selected ids, and pending drafts", () => {
  const rows = [...make(), demo(1), draft()];
  expect(portfolio(rows, { type: "Live" }, clock).counts).toMatchObject({
    approved: 0,
    total: 1,
    drafts: 1,
  });
  expect(
    portfolio(rows, { type: "Live", from: "2026-01-01" }, clock).counts.total,
  ).toBe(0);
  expect(
    portfolio(rows, { ...filter, ids: [rows[1].id, rows[6].id] }, clock).counts
      .total,
  ).toBe(1);
});
it("uses inclusive UTC approval periods and rejects reversed ranges", () => {
  const rows = make();
  rows[1].approvedAt = "2026-11-01T19:00:00-05:00";
  expect(
    portfolio(
      rows,
      { ...filter, from: "2026-11-02", to: "2026-11-02" },
      clock,
    ).records.map((r) => r.id),
  ).toEqual([rows[1].id]);
  const r = portfolio(
    rows,
    { ...filter, from: "2026-11-02", to: "2026-10-01" },
    clock,
  );
  expect(r.invalid).toBe(true);
  expect(() => executiveFiles(r)).toThrow();
});
it("uses nearest rank and exact medians, excluding blanks and non-finite input", () => {
  expect(distribution([0, null, NaN, Infinity, -1])).toEqual({
    n: 1,
    median: 0,
    p90: 0,
  });
  expect(distribution([null])).toEqual({ n: 0, median: null, p90: null });
  expect(distribution([10, 9, 0, 6, 7, 2, 4, 1, 5, 3, 8])).toEqual({
    n: 11,
    median: 5,
    p90: 9,
  });
});
it.each(["category", "window", "risk", "metric", "unit"] as const)(
  "separates dissimilar %s",
  (key) => {
    const a = practice(demo(0)),
      b = practice(demo(0));
    b[key] = "Other";
    expect(portfolio([a, b], filter, clock).cohorts).toHaveLength(2);
  },
);
it("preserves zero-day achievements and holds unsupported claims outside TVO", () => {
  const [a, b] = [practice(demo(0)), practice(demo(0))];
  a.technicalDeliveryAt = a.resolvedAt = a.approvedAt;
  b.evidenceVerified = false;
  const r = portfolio([a, b], filter, clock);
  expect(r.cohorts[0]).toMatchObject({ median: 0, p90: 0, n: 1 });
  expect(r.counts.held).toBe(1);
  expect(r.records[1].tvo).toBeNull();
});
it("does not infer subsequent application from a version or an unrelated record", () => {
  const rows = make();
  rows[5].contexts[0].reference = "Something else";
  expect(portfolio(rows, filter, clock).learning).toMatchObject({
    approved: 3,
    applied: 1,
    subsequent: 0,
  });
});
it("separates failed, untested and unsupported passes, requiring repeated failures across initiatives", () => {
  const a = practice(demo(1)),
    b = practice(demo(1));
  a.validations[0].evidence = "";
  b.validations[0].reviewer = b.packets[0].owner;
  a.validations.push({ ...a.validations[1], ...link(a) });
  const r = portfolio([a, b], filter, clock);
  expect(r.evaluations[0]).toMatchObject({
    total: 2,
    independent: 1,
    complete: 1,
    unsupported: 2,
  });
  expect(r.evaluations[1].fail).toBe(3);
  expect(r.patterns[0].ids).toHaveLength(2);
  expect(portfolio([a], filter, clock).patterns).toHaveLength(0);
});
it("reports the same scope, trace IDs and reasons, blocking credential-like text", () => {
  const rows = make(),
    r = portfolio(rows, filter, clock);
  const { json, markdown } = executiveFiles(r);
  expect(JSON.parse(json).counts).toEqual(r.counts);
  for (const x of r.records) expect(markdown).toContain(x.id);
  expect(markdown).toContain("Median 16.5 d / P90 17 d");
  expect(json).not.toMatch(/Internal workshop|localNotes|Private evaluation/);
  rows[0].title = "token=redacted";
  expect(() => executiveFiles(portfolio(rows, filter, clock))).toThrow();
});
it("separates historical stops from active blockers and counts sample sizes", () => {
  const r = portfolio(make(), filter, clock);
  expect(r.counts.blocked).toBe(1);
  expect(r.records[3].blocked).toBe(false);
  expect(r.samples).toEqual({ technical: 4, disposition: 2, age: 2 });
});
it("keeps later work and shared-reference findings outside a filtered export", () => {
  const rows = make();
  const r = portfolio(rows, { ...filter, to: "2026-10-01" }, clock);
  expect(r.learning.subsequent).toBe(0);
  expect(executiveFiles(r).json).not.toContain(rows[5].id);
});
it("distinguishes unobserved work history and conclusive checks", () => {
  const report = portfolio(make(), filter, clock);
  expect(report.rework).toEqual({ revised: 1, observed: 1, unknown: 4 });
  expect(report.evaluations.map((e) => e.conclusive)).toEqual([5, 3, 1]);
});
it("exports the sorted scope and neutralizes spreadsheet expressions", () => {
  const rows = make();
  rows[1].title = "=DANGEROUS";
  const r = portfolio(
    rows,
    { ...filter, sort: "Newest approval", from: "2026-11-01" },
    clock,
  );
  expect(r.records[0].title).toBe("Safe publication");
  const csv = executiveFiles(r).csv;
  expect(csv).toContain("'=DANGEROUS");
  expect(csv).not.toContain(rows[0].id);
  expect(csv.split("\r\n")).toHaveLength(5);
});
it("retains recorded passes when independent support is lost", () => {
  const rows = make();
  const r = portfolio(rows, filter, clock);
  expect(r.evaluations.map(e => [e.pass, e.supported, e.total])).toEqual([[5,4,5],[2,2,4],[0,0,1]]);
  const v = rows[0].validations.find(v => v.kind === "Implementation");
  if (!v) throw new Error("Missing implementation fixture");
  v.reviewer = rows[0].packets[0].owner;
  const updated = portfolio(rows,filter,clock);
  expect(updated.evaluations[0]).toMatchObject({pass:5,supported:3,unsupported:2});
  expect(JSON.parse(executiveFiles(updated).json).evaluations).toEqual(updated.evaluations);
});
