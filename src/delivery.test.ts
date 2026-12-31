import { expect, it } from "vitest";
import {
  review,
  deliveryLines,
  deliveryReview,
  type Delivery,
} from "./delivery";
import { draft, measure, material } from "./domain";
import { restore } from "./store";
import { revise } from "./workflow";
import { bundle } from "./export";
const fixture: Delivery = {
  deliveryMinutes: 12,
  governanceMinutes: 3,
  validationMinutes: 5,
  correctionMinutes: 0,
  laborBasis: "Measured",
  rate: 90,
  cash: 1.25,
  allocation: 2.75,
  costBasis: "Estimated",
  costSource: "Worksheet",
  acceptedUnits: 2,
  reviewSource: "Review log",
  controls: "Matched",
  comparisonSource: "Sprint 2",
  technical: "Accepted",
  independentPassed: 8,
  independentTotal: 8,
  submittedPassed: 4,
  submittedTotal: 5,
  testExit: 1,
  input: 500,
  cached: 300,
  generated: 160,
  reasoning: 40,
  tokenSource: "Model A log",
  tokenBasis: "Measured",
};
const lines = (x: Delivery) => Object.fromEntries(deliveryLines(x));
it("allocates each minute once and preserves the reported decision", () => {
  expect(review(fixture)).toMatchObject({
    active: 20,
    labor: 30,
    total: 34,
    comparison: "Eligible under recorded controls",
  });
  expect(lines(fixture)).toMatchObject({
    "Cost per acceptance": "$17.00",
    "Governance labor (included)": "$4.50",
    "Technical decision": "Accepted",
    "Independent tests": "8 / 8",
    "Submitted tests": "4 / 5 · Failed",
    "Economic evidence": "Complete with estimates",
    "Uncached input": "200",
    "Generated excluding reasoning": "120",
  });
});
it("distinguishes zero from unknown without inventing a denominator", () => {
  for (const k of [
    "cash",
    "rate",
    "laborBasis",
    "costBasis",
    "costSource",
    "allocation",
    "correctionMinutes",
    "governanceMinutes",
    "validationMinutes",
    "deliveryMinutes",
  ]) {
    expect(review({ ...fixture, [k]: undefined }).total).toBeNull();
  }
  expect(review({ ...fixture, cash: 0, allocation: 0, rate: 0 }).total).toBe(0);
  for (const acceptedUnits of [undefined, 0])
    expect(lines({ ...fixture, acceptedUnits })["Cost per acceptance"]).toBe(
      "Unavailable",
    );
  expect(lines({})["Token evidence"]).toBe("Unavailable or incomplete");
  expect(
    lines({ ...fixture, controls: "Retrospective only" })["Cost comparison"],
  ).toBe("Descriptive only");
  expect(review({ ...fixture, comparisonSource: " " }).comparison).toBe(
    "Unresolved",
  );
});
it("rejects malformed totals, rates and impossible subsets", () => {
  for (const patch of [
    { submittedPassed: 6 },
    { independentPassed: 9 },
    { reasoning: 161 },
    { cached: 501 },
    { rate: -1 },
    { input: 1.25 },
    { extra: 1 },
  ])
    expect(deliveryReview.safeParse({ ...fixture, ...patch }).success).toBe(
      false,
    );
});
it("round-trips both backup formats without conferring approval or business TVO", () => {
  for (const schema of [1, 2]) {
    const o = draft();
    if (schema === 2) o.edges = [];
    const round = () =>
      restore(JSON.stringify({ schema, outcomes: [o] })).outcomes[0];
    const before = round();
    expect(before.deliveryReview).toBeUndefined();
    o.deliveryReview = fixture;
    const updated = round();
    expect(updated.deliveryReview).toEqual(fixture);
    expect(material(updated)).toEqual(material(before));
    expect(measure(updated, Date.now()).tvo).toBeNull();
    expect(bundle(updated)).toContain("4 / 5 · Failed");
    updated.title = "Revised";
    revise(o, updated);
    expect(updated.deliveryReview).toBeUndefined();
    expect(updated.history[0].archive?.deliveryReview).toEqual(fixture);
  }
});
it("rejects invalid draft reports and requires a source for token differences", () => {
  for (const changes of [
    { independentPassed: 9 },
    { rate: -10 },
    { acceptedUnits: 0.5 },
  ]) {
    const x = { ...fixture, ...changes };
    expect(() => review(x)).toThrow();
    expect(() => bundle({ ...draft(), deliveryReview: x })).toThrow();
  }
  expect(lines({ ...fixture, tokenSource: " " })["Uncached input"]).toBe(
    "Unavailable",
  );
});
