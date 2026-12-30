import { useState } from "react";
import { ArrowRight, Check, FileDown, ShieldCheck } from "lucide-react";
import {
  directions,
  now,
  readiness,
  ready,
  hasApproval,
  type Outcome,
} from "./domain";
import { download } from "./export";
import {
  choices,
  fields,
  labels,
  matches,
  numeric,
  numberValue,
  patterns,
  preview,
  problems,
  read,
  start,
  suggest,
  type Form,
  type Field,
  type Pattern,
} from "./proposal";
import "./architect.css";

type Props = {
  source?: Outcome;
  practice: boolean;
  save: (o: Outcome) => Promise<Outcome>;
};
const sample = "Help buyers build a suitable shortlist faster";
export function Architect({ source, practice, save }: Props) {
  const [base] = useState(() => source ?? start(practice));
  const original = read(base);
  const [form, set] = useState<Form>(() => ({
    ...original,
    intent: practice ? sample : original.intent,
  }));
  const [pattern, pick] = useState<Pattern | "">("");
  const [advice, record] = useState<Partial<Form>>({});
  const [review, show] = useState(false);
  const [omit, exclude] = useState<Field[]>([]);
  const [busy, lock] = useState(false);
  const [error, report] = useState("");
  const candidates = matches(form.intent);
  const choice = pattern || (candidates.length === 1 ? candidates[0] : "");
  const changed = fields.filter((k) => form[k] !== original[k]);
  const selected = changed.filter((k) => !omit.includes(k));
  const effective = { ...original };
  for (const k of selected) effective[k] = form[k];
  const issues = problems(effective);
  const first = fields.find((k) => issues[k]);
  const result = review && !first ? preview(base, effective, !!source) : null;
  const changedValue = selected.some((k) =>
    numeric.some((n) => n === k)
      ? numberValue(effective[k]) !== numberValue(original[k])
      : true,
  );
  const draftText = (keys: Field[]) =>
    keys.map((k) => labels[k] + " · " + (form[k] || "Missing")).join("\n");
  const recovery = () =>
    download(
      "architect-edits.txt",
      "Unsaved working notes · " +
        base.type +
        " · revision " +
        base.revision +
        "\n" +
        draftText(fields),
    );
  function update(k: Field, value: string) {
    set({ ...form, [k]: value });
    if (advice[k]) record({ ...advice, [k]: undefined });
    if (k === "intent") pick("");
    report("");
  }
  function propose() {
    if (!choice) return;
    const editable = { ...form };
    for (const k of fields) if (advice[k]) editable[k] = "";
    const next = suggest(editable, choice);
    const suggestions = { ...advice };
    for (const k of fields)
      if (next[k] !== form[k] || advice[k])
        suggestions[k] = "Rule · " + patterns[choice].label;
    record(suggestions);
    set(next);
    report(
      !fields.some((k) => next[k] !== form[k])
        ? "All suggestion fields already have values. Edit the proposal directly."
        : "",
    );
    document.getElementById("a-title")?.focus();
  }
  function edit() {
    show(false);
    exclude([]);
    report("");
    requestAnimationFrame(() => document.getElementById("a-intent")?.focus());
  }
  function inspect() {
    if (first) {
      document.getElementById("a-" + first)?.focus();
      return;
    }
    report("");
    show(true);
    requestAnimationFrame(() => document.getElementById("diff-title")?.focus());
  }
  async function apply() {
    if (busy || !review || first || !changedValue) return;
    lock(true);
    report("");
    try {
      const { o } = preview(base, effective, !!source);
      o.updatedAt = now();
      const saved = await save(o);
      document.querySelector("[data-architect]")?.removeAttribute("data-dirty");
      location.hash = saved.id + "/0";
    } catch (e) {
      report(
        e instanceof Error && e.name !== "ZodError"
          ? e.message
          : "Check contract fields and workspace limits. Your edits remain here.",
      );
      lock(false);
    }
  }
  function input(k: Field) {
    const props = {
      id: "a-" + k,
      value: form[k],
      "aria-invalid": !!issues[k],
      "aria-describedby": issues[k] ? "issue-" + k : undefined,
      onChange: (e: { target: { value: string } }) => update(k, e.target.value),
    };
    return (
      <div key={k}>
        <div className="row">
          <label htmlFor={props.id}>{labels[k]}</label>
          {advice[k] && (
            <span className="origin" title={advice[k]}>
              Suggested
            </span>
          )}
        </div>
        {k === "direction" || k === "guardDirection" ? (
          <select {...props}>
            {directions.map((d) => (
              <option key={d} value={d}>
                {d || "Choose…"}
              </option>
            ))}
          </select>
        ) : ["intent", "scope", "plan"].includes(k) ? (
          <textarea
            rows={k === "intent" ? 4 : 3}
            maxLength={8000}
            placeholder={
              k === "intent" ? "What should improve, and for whom?" : undefined
            }
            {...props}
          />
        ) : (
          <input
            maxLength={8000}
            inputMode={numeric.some((n) => n === k) ? "decimal" : undefined}
            {...props}
          />
        )}

        {issues[k] && (
          <div className="warn" id={"issue-" + k}>
            {issues[k]}
          </div>
        )}
      </div>
    );
  }
  const prompt =
    "Review this unverified draft. Ask about missing information and conflicting requirements. Explain suggested alternatives. Do not invent evidence, measurements, owners or decisions.\n\n" +
    draftText(selected);
  return (
    <div className="architect" data-architect="" data-dirty={!!changed.length}>
      <section className="hero">
        <small>
          {base.type}
          {base.type !== "Live" ? " · Fictional" : ""} /{" "}
          {source ? "Revision " + base.revision : "New outcome"}
        </small>
        <h1>AI Outcome Architect</h1>
        <p>
          Turn a business objective into a contract you can measure and review.
        </p>
      </section>
      <div className="a-grid">
        <section className="panel">
          <h2>
            <span>01</span> Objective
          </h2>
          {review ? (
            <>
              <p>{effective.intent || "Objective pending"}</p>
              <strong>{effective.metric || "Metric pending"}</strong>
              <p>
                {effective.direction} {effective.target || "Target pending"}{" "}
                {effective.unit}
              </p>
              <strong>{effective.safeguard || "Guardrail pending"}</strong>
              <p>
                {effective.guardDirection}{" "}
                {effective.threshold || "Threshold pending"}{" "}
                {effective.guardUnit}
              </p>
            </>
          ) : (
            <>
              {input("intent")}
              <p>
                {!form.intent.trim()
                  ? "Start with a request in your own words."
                  : !choice
                    ? candidates.length > 1
                      ? "Several measures fit. Which change matters most?"
                      : "What would count as improvement? Choose a pattern or write your own proposal."
                    : pattern
                      ? "You chose the pattern below."
                      : "A keyword in your objective suggests this pattern. Change it if needed."}
              </p>
              <label htmlFor="pattern">Measurement pattern</label>
              <select
                id="pattern"
                value={choice}
                onChange={(e) => pick(e.target.value as Pattern | "")}
              >
                <option value="">Choose a pattern…</option>
                {choices.map((k) => (
                  <option key={k} value={k}>
                    {patterns[k].label}
                  </option>
                ))}
              </select>
              {choice && (
                <div className="reason">
                  <strong>Why this measure?</strong>
                  <p>{patterns[choice].why}</p>
                  <p>
                    Keep eligibility fixed so comparisons use the same
                    population. The objective supplies the title. Confirm every
                    proposed term and unit.
                  </p>
                </div>
              )}
              <button
                type="button"
                disabled={!choice || !form.intent.trim()}
                onClick={propose}
              >
                {Object.values(advice).some(Boolean)
                  ? "Refresh suggestions"
                  : "Suggest missing terms"}
              </button>
              <p>
                Local deterministic rules. No AI model. Refresh replaces only
                suggested terms and fills blanks.
              </p>
              {!source && (
                <a href={practice ? "#architect" : "#architect/practice"}>
                  {practice ? "Start blank in Live" : "Try a fictional request"}{" "}
                  →
                </a>
              )}
            </>
          )}
          {source && (
            <p>
              Saved contract ·{" "}
              {hasApproval(base) ? "Approved" : "Revision " + base.revision}
              <br />
              {base.title}
            </p>
          )}
        </section>
        <section className="panel">
          {review ? (
            <>
              <h2 id="diff-title" tabIndex={-1}>
                <span>02</span> Review changes
              </h2>
              <p>
                Only checked fields will be saved. Unchecked edits will be
                discarded.
              </p>
              {changed.map((k) => (
                <div key={k} className="diff">
                  <label>
                    <input
                      type="checkbox"
                      checked={!omit.includes(k)}
                      disabled={busy}
                      onChange={(e) =>
                        exclude(
                          e.target.checked
                            ? omit.filter((v) => v !== k)
                            : [...omit, k],
                        )
                      }
                    />{" "}
                    {labels[k]}
                  </label>
                  <div>
                    {original[k] || "Blank"} →{" "}
                    <strong>{form[k] || "Blank"}</strong>
                  </div>
                  <div className="origin">
                    {advice[k] ||
                      (practice && k === "intent" && form.intent === sample
                        ? "Fictional example"
                        : "Manual entry")}
                  </div>
                </div>
              ))}
              <button type="button" onClick={edit} disabled={busy}>
                Back to editing
              </button>
            </>
          ) : (
            <>
              <h2>
                <span>02</span> Proposed contract
              </h2>
              <p>Editable draft · Supply your own measurements.</p>
              {input("title")}
              <div className="fields">
                {input("owner")}
                {input("window")}
              </div>
              <h3>Primary measure</h3>
              {input("metric")}
              <div className="fields">
                {(["unit", "direction", "baseline", "target"] as const).map(
                  input,
                )}
              </div>
              <h3>Protect quality</h3>
              {input("safeguard")}
              <div className="fields">
                {(["guardUnit", "guardDirection", "threshold"] as const).map(
                  input,
                )}
              </div>
              {base.guards.length > 1 && (
                <p>
                  {base.guards.length - 1} additional guardrails remain
                  unchanged.
                </p>
              )}
              <p>
                Use whole percentage points. Zero is a value. Leave unknowns
                blank.
              </p>
              {input("scope")}
              {input("plan")}
            </>
          )}
        </section>
        <section className="panel a-next">
          <h2>
            <span>03</span> {review ? "Apply" : "Readiness"}
          </h2>
          <div aria-live="polite">
            {first && (
              <p className="warn">
                {labels[first]} · {issues[first]}
              </p>
            )}
            {fields.some((k) => !effective[k].trim()) ? (
              <>
                <strong>Still needed</strong>
                <ul>
                  {fields
                    .filter((k) => !effective[k].trim())
                    .map((k) => (
                      <li key={k}>{labels[k]}</li>
                    ))}
                </ul>
              </>
            ) : (
              <p>
                <Check size={15} /> All visible fields filled
              </p>
            )}
            {result && (
              <div className="reason">
                <strong>Governance impact</strong>
                <p>
                  Revision {base.revision} → {result.o.revision} ·{" "}
                  {result.o.disposition}
                </p>
                {result.o.revision !== base.revision && (
                  <p>
                    New draft. Earlier decisions stay in history. Review
                    evidence again. Approval, delivery and resolution dates
                    reset.
                  </p>
                )}
                {result.affected.length > 0 && (
                  <>
                    <strong>Renew approval</strong>
                    <ul>
                      {result.affected.map((g) => (
                        <li key={g}>{g}</li>
                      ))}
                    </ul>
                  </>
                )}
                {base.type === "Practice" ? (
                  <p>Practice only. Live approvals are unaffected.</p>
                ) : (
                  <p>
                    Next ·{" "}
                    {ready(result.o)
                      ? readiness(result.o, Date.now()).action
                      : "Complete the contract"}
                  </p>
                )}
              </div>
            )}
          </div>
          {error && <p role="alert">{error}</p>}
          {review ? (
            <button
              type="button"
              className="primary"
              disabled={busy || !!first || !changedValue}
              onClick={apply}
            >
              <ShieldCheck size={17} />
              {busy ? "Saving…" : "Apply reviewed changes"}
            </button>
          ) : (
            <button
              type="button"
              className="primary"
              disabled={!changedValue && !first}
              onClick={inspect}
            >
              Review changes <ArrowRight size={16} />
            </button>
          )}
          <p>You can save an incomplete draft. Saving grants no approval.</p>
          <a href={source ? "#" + base.id + "/0" : "#"}>Cancel</a>
          <hr />
          <button type="button" onClick={recovery}>
            <FileDown size={15} /> Download edits
          </button>
          {review && (
            <details>
              <summary>Optional AI prompt</summary>
              <p>
                Selected changes only. Remove private details before sharing.
                External AI answers are unverified. Enter any changes manually.
              </p>
              <pre>{prompt}</pre>
              <button
                type="button"
                onClick={() => download("review-prompt.txt", prompt)}
              >
                Download prompt
              </button>
            </details>
          )}
          {error && review && (
            <button type="button" onClick={() => location.reload()}>
              Reload saved workspace
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
