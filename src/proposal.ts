import { compare, draft, gates, latest, type Outcome } from "./domain";
import { reviseEdit } from "./workflow";

export const labels = {
  intent: "Business objective",
  title: "Title",
  owner: "Accountable owner",
  metric: "Primary metric",
  unit: "Unit",
  direction: "Direction",
  baseline: "Baseline",
  target: "Target",
  safeguard: "Guardrail metric",
  guardUnit: "Guardrail unit",
  guardDirection: "Guardrail direction",
  threshold: "Threshold",
  scope: "Scope and constraints",
  window: "Evaluation window",
  plan: "Evidence plan",
};
export type Field = keyof typeof labels;
export type Form = Record<Field, string>;
export const fields = Object.keys(labels) as Field[];
export const numeric = ["baseline", "target", "threshold"] as const;

export function start(practice: boolean) {
  const o = draft();
  if (practice) o.type = "Practice";
  o.direction = "";
  o.guards[0].direction = "";
  return o;
}
export function read(o: Outcome): Form {
  const g = o.guards[0];
  const { intent, title, owner, metric, unit, direction, scope, window, plan } =
    o;
  return {
    intent,
    title,
    owner,
    metric,
    unit,
    direction,
    scope,
    window,
    plan,
    baseline: String(o.baseline ?? ""),
    target: String(o.target ?? ""),
    safeguard: g.metric,
    guardUnit: g.unit,
    guardDirection: g.direction,
    threshold: String(g.threshold ?? ""),
  };
}
export const patterns = {
  speed: {
    label: "Reduce elapsed time",
    match: /\b(faster|speed|wait|delay|time|quicker|sooner)\b/i,
    metric: "Median time to completion",
    unit: "minutes",
    safeguard: "Completion rate",
    guardUnit: "%",
    direction: "At most",
    guardDirection: "At least",
    why: "Elapsed time needs a start and a qualifying finish. A median limits the influence of extreme waits. A completion floor catches faster results caused by losing difficult cases.",
    plan: "Compare median elapsed time from request to qualifying completion across equal windows. Independently reconcile completed requests against all eligible starts.",
  },
  uptake: {
    label: "Increase participation",
    match:
      /\b(activation|activate|conversion|adoption|participation|engagement|signups)\b/i,
    metric: "Share of eligible users completing the action",
    unit: "%",
    safeguard: "Support requests",
    guardUnit: "per 100 eligible users",
    direction: "At least",
    guardDirection: "At most",
    why: "A rate with an eligible population controls for traffic changes. A support ceiling checks whether more participation creates extra friction.",
    plan: "Compare distinct users completing the action with all eligible users in equally mature cohorts. Independently count support requests per 100 eligible users.",
  },
  quality: {
    label: "Reduce defects",
    match: /\b(defects?|errors?|mistakes?|failures?)\b/i,
    metric: "Defective items per reviewed batch",
    unit: "%",
    safeguard: "Review coverage",
    guardUnit: "%",
    direction: "At most",
    guardDirection: "At least",
    why: "Compare defective items with all reviewed items. A coverage floor discourages improving the rate by reviewing fewer difficult items.",
    plan: "Audit defective items divided by reviewed items in comparable batches. Independently reconcile reviewed items with all eligible items.",
  },
} as const;
export type Pattern = keyof typeof patterns;
export const choices = Object.keys(patterns) as Pattern[];
export function matches(intent: string) {
  return choices.filter((k) => patterns[k].match.test(intent));
}
export function suggest(form: Form, pattern: Pattern) {
  const {
    metric,
    unit,
    direction,
    safeguard,
    guardUnit,
    guardDirection,
    plan,
  } = patterns[pattern];
  const shortlist = pattern === "speed" && /shortlist/i.test(form.intent);
  const values: Partial<Form> = {
    title: form.intent.trim(),
    metric: shortlist ? "Median time to a suitable shortlist" : metric,
    unit,
    direction,
    safeguard,
    guardUnit,
    guardDirection,
    plan,
    scope: shortlist
      ? "Include eligible buyer requests. Count only shortlists meeting budget and availability rules. Exclude test traffic."
      : "Limit the pilot to eligible participants. Exclude test traffic and keep eligibility rules fixed.",
  };
  const next = { ...form };
  for (const key of fields)
    if (!form[key].trim() && values[key]) next[key] = values[key];
  return next;
}
export function numberValue(raw: string) {
  const value = raw.trim();
  if (!value) return null;
  return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value) &&
    Number.isFinite(Number(value))
    ? Number(value)
    : NaN;
}
export function problems(f: Form) {
  const errors: Partial<Form> = {};
  for (const key of numeric)
    if (Number.isNaN(numberValue(f[key])))
      errors[key] = "Enter one finite number or leave blank.";
  const b = numberValue(f.baseline),
    t = numberValue(f.target);
  if (b !== t && compare(b, t, f.direction) === true)
    errors.target =
      "The baseline already beats this target. Check the direction or choose a more ambitious target.";
  return errors;
}
export function preview(before: Outcome, form: Form, existing: boolean) {
  if (before.type === "Demo") throw Error("Copy to Practice first.");
  if (Object.keys(problems(form)).length)
    throw Error("Correct the highlighted values.");
  const o = structuredClone(before);
  const { intent, title, owner, metric, unit, scope, window, plan } = form;
  Object.assign(o, {
    intent,
    title,
    owner,
    metric,
    unit,
    scope,
    window,
    plan,
    direction: form.direction,
    baseline: numberValue(form.baseline),
    target: numberValue(form.target),
  });
  Object.assign(o.guards[0], {
    metric: form.safeguard,
    unit: form.guardUnit,
    direction: form.guardDirection,
    threshold: numberValue(form.threshold),
  });
  if (existing) reviseEdit(before, o);
  const affected = gates.slice(1).filter((_, i) => {
    const d = latest(before, i + 1);
    return d?.decision === "Proceed" && !d.invalidated && !latest(o, i + 1);
  });
  return { o, affected };
}
