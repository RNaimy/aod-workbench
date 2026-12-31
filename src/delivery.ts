import { z } from "zod";

const amount = z.number().min(0).max(100000000).optional();
const count = z.int().min(0).max(1e12).optional();
const basis = z.enum(["Measured", "Estimated"]).optional();
const ref = z.string().max(300).optional();
export const deliveryReview = z
  .strictObject({
    deliveryMinutes: amount,
    governanceMinutes: amount,
    validationMinutes: amount,
    correctionMinutes: amount,
    laborBasis: basis,
    rate: amount,
    acceptedUnits: count,
    cash: amount,
    allocation: amount,
    costBasis: basis,
    costSource: ref,
    technical: z.enum(["Accepted", "Rejected", "Pending"]).optional(),
    reviewSource: ref,
    independentPassed: count,
    independentTotal: count,
    submittedPassed: count,
    submittedTotal: count,
    testExit: z.int().min(0).max(255).optional(),
    input: count,
    cached: count,
    generated: count,
    reasoning: count,
    tokenSource: ref,
    tokenBasis: basis,
    controls: z.enum(["Matched", "Different", "Retrospective only"]).optional(),
    comparisonSource: ref,
  })
  .refine((x) => errors(x).length === 0, "Check counts and subsets");
export type Delivery = z.infer<typeof deliveryReview>;
export const phases = {
  deliveryMinutes: "Preparation, context and delivery",
  governanceMinutes: "Governance and documentation",
  validationMinutes: "Independent validation",
  correctionMinutes: "Remediation",
} as const;
type Values = Partial<
  Record<
    | "input"
    | "cached"
    | "generated"
    | "reasoning"
    | "independentPassed"
    | "independentTotal"
    | "submittedPassed"
    | "submittedTotal",
    number
  >
>;
export function errors(x: Values) {
  const result: string[] = [];
  for (const [part, total, label] of [
    ["cached", "input", "Cached tokens exceed input"],
    ["reasoning", "generated", "Reasoning exceeds generated tokens"],
    ["submittedPassed", "submittedTotal", "Submitted passes exceed test count"],
    [
      "independentPassed",
      "independentTotal",
      "Independent passes exceed test count",
    ],
  ] as const) {
    const a = x[part],
      b = x[total];
    if (a !== undefined && b !== undefined && a > b) result.push(label);
  }
  return result;
}
export function deliveryIssue(x?: Delivery) {
  if (!x || deliveryReview.safeParse(x).success) return "";
  return (
    errors(x).join(". ") ||
    "Use nonnegative amounts and whole counts within the allowed limits."
  );
}
export function review(x: Delivery) {
  deliveryReview.parse(x);
  const missing: string[] = [];
  let minutes = 0;
  for (const k of Object.keys(phases) as (keyof typeof phases)[]) {
    const v = x[k];
    if (v === undefined) missing.push(phases[k]);
    else minutes += v;
  }
  const active = missing.length ? null : minutes;
  if (!x.laborBasis) missing.push("time basis");
  if (x.rate === undefined) missing.push("hourly rate");
  if (x.cash === undefined) missing.push("direct spending");
  if (x.allocation === undefined) missing.push("allocated costs");
  if (!x.costBasis) missing.push("cost basis");
  if (!x.costSource?.trim()) missing.push("cost reference");
  const labor =
    active !== null && x.rate !== undefined ? (active * x.rate) / 60 : null;
  const total =
    missing.length ||
    labor === null ||
    x.cash === undefined ||
    x.allocation === undefined
      ? null
      : labor + x.cash + x.allocation;
  const comparison =
    !x.comparisonSource?.trim() || !x.controls
      ? "Unresolved"
      : x.controls !== "Matched"
        ? "Descriptive only"
        : total === null || !x.acceptedUnits || !x.reviewSource?.trim()
          ? "Unresolved"
          : "Eligible under recorded controls";
  return { active, labor, total, missing, comparison };
}
const money = (v: number | null | undefined) =>
  v == null
    ? "Unavailable"
    : v > 0 && v < 0.000001
      ? "< $0.000001"
      : v.toLocaleString("en-US", {
          style: "currency",
          currency: "USD",
          maximumFractionDigits: 6,
        });
function score(p?: number, n?: number) {
  return p === undefined || n === undefined
    ? "Unavailable"
    : n === 0
      ? "No tests"
      : p + " / " + n;
}
export function deliveryLines(x: Delivery) {
  const { active, labor, total, missing, comparison } = review(x);
  const quality =
    x.testExit !== undefined && x.testExit !== 0
      ? "Failed"
      : x.submittedPassed !== undefined &&
          x.submittedTotal !== undefined &&
          x.submittedPassed < x.submittedTotal
        ? "Incomplete or failed"
        : x.testExit === 0 &&
            x.submittedTotal &&
            x.submittedPassed === x.submittedTotal
          ? "Passed"
          : "Unverified";
  const diff = (n?: number, p?: number) =>
    !x.tokenSource?.trim() ||
    !x.tokenBasis ||
    n === undefined ||
    p === undefined ||
    p > n
      ? "Unavailable"
      : n - p;
  return [
    ["Technical decision", x.technical ?? "Unavailable"],
    ["Independent tests", score(x.independentPassed, x.independentTotal)],
    [
      "Submitted tests",
      score(x.submittedPassed, x.submittedTotal) + " · " + quality,
    ],
    [
      "Active time",
      active === null
        ? "Unavailable"
        : Number(active.toFixed(4)) +
          " min · " +
          (x.laborBasis ?? "Basis missing"),
    ],
    ["Labor", money(labor)],
    [
      "Governance labor (included)",
      money(
        x.governanceMinutes === undefined || x.rate === undefined
          ? null
          : (x.governanceMinutes * x.rate) / 60,
      ),
    ],
    ["Direct spending", money(x.cash)],
    ["Shared allocations", money(x.allocation)],
    [
      "Cost per acceptance",
      money(
        x.acceptedUnits && x.reviewSource?.trim() && total !== null
          ? total / x.acceptedUnits
          : null,
      ),
    ],
    ["Allocated delivery total", money(total)],
    [
      "Economic evidence",
      missing.length
        ? "Missing — " + missing.join(", ")
        : x.laborBasis === "Estimated" || x.costBasis === "Estimated"
          ? "Complete with estimates"
          : "Complete from measured inputs",
    ],
    [
      "Acceptance evidence",
      !x.acceptedUnits
        ? x.acceptedUnits === 0
          ? "No acceptances"
          : "Missing accepted count"
        : !x.reviewSource?.trim()
          ? "Missing review reference"
          : "Recorded",
    ],
    ["Cost comparison", comparison],
    [
      "Token evidence",
      x.input !== undefined &&
      x.generated !== undefined &&
      x.tokenSource?.trim() &&
      x.tokenBasis
        ? x.tokenBasis
        : "Unavailable or incomplete",
    ],
    ["Uncached input", String(diff(x.input, x.cached))],
    ["Generated excluding reasoning", String(diff(x.generated, x.reasoning))],
  ] as const;
}
