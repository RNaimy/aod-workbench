import { deliveryLines } from "./delivery";
import { useState } from "react";
import {
  ArrowRight,
  ShieldCheck,
  ClipboardCheck,
  FileText,
  CircleCheck,
  Clock3,
  TriangleAlert,
} from "lucide-react";
import {
  type Outcome,
  time,
  now,
  readiness,
  reviewGaps,
  snapshot,
} from "./domain";
import { cases } from "./governanceExample";
import { dossier, files, evaluation, type Evaluation } from "./governance";
import { revision } from "./plan";
import { download } from "./export";
import "./center.css";
type Props = {
  o: Outcome;
  rows: Outcome[];
  save: (o: Outcome) => Promise<Outcome>;
  view: string;
};
export function Hub({
  rows,
  create,
}: {
  rows: Outcome[];
  create: (i: number) => void;
}) {
  const [filter, set] = useState("Live");
  const items = rows.filter((o) => o.type === filter);
  return (
    <div className="gc">
      <section className="hero">
        <small>Human oversight / Decision review</small>
        <h1>AI Governance and Evaluation Center</h1>
        <p>
          Trace approvals, inspect independent evidence and decide what needs
          attention next.
        </p>
      </section>
      <section className="panel">
        <div className="row">
          <h2>Review queue</h2>
          <div className="actions">
            {["Live", "Practice", "Demo"].map((t) => (
              <button
                type="button"
                key={t}
                aria-pressed={filter === t}
                onClick={() => set(t)}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
        {items.length ? (
          items.map((o) => {
            const r = readiness(o, Date.now());
            return (
              <a className="queue" key={o.id} href={"#" + o.id + "/center"}>
                <strong>{o.title || "Untitled outcome"}</strong>
                <span>
                  {o.owner || "Owner missing"} · {o.disposition}
                </span>
                <span>
                  {r.done}/{r.total} validated
                </span>
                <span>{r.renewal || r.blocked || r.action} →</span>
              </a>
            );
          })
        ) : (
          <p>
            No {filter} outcomes here. <a href="#new">Create an outcome →</a>
          </p>
        )}
      </section>
      <section className="panel">
        <small>Practice · Fictional</small>
        <h2>Explore a decision</h2>
        <p>
          Each case creates an editable practice copy. Live reporting stays
          separate.
        </p>
        <div className="examples">
          {cases.map((title, i) => (
            <button key={title} type="button" onClick={() => create(i)}>
              <span aria-hidden="true">0{i + 1}</span>
              {title}
              <ArrowRight size={16} />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
function Findings({ items }: { items: string[] }) {
  return items.length ? (
    <ul>
      {[...new Set(items)].map((x) => (
        <li key={x}>{x}</li>
      ))}
    </ul>
  ) : null;
}
function Studio({ o, save }: Pick<Props, "o" | "save">) {
  const [draft, edit] = useState(() => evaluation(o)),
    [dirty, mark] = useState(false),
    [message, report] = useState(""),
    [busy, lock] = useState(false);
  const e = draft.evaluation;
  function change(v: Partial<typeof draft>) {
    edit({ ...draft, ...v });
    mark(true);
    report("");
  }
  function open(v?: Evaluation) {
    if (dirty && !confirm("Discard unsaved evaluation?")) return;
    edit(evaluation(o, v));
    mark(false);
    report("");
  }
  function field(
    label: string,
    value: string,
    set: (v: string) => void,
    options?: string[],
    hint?: string,
  ) {
    return (
      <div>
        <label htmlFor={"ev-" + label.replaceAll(" ", "-")}>{label}</label>
        {options ? (
          <select
            id={"ev-" + label.replaceAll(" ", "-")}
            value={value}
            onChange={(ev) => set(ev.target.value)}
          >
            {options.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        ) : (
          <textarea
            rows={2}
            id={"ev-" + label.replaceAll(" ", "-")}
            value={value}
            maxLength={8000}
            placeholder={hint}
            onChange={(ev) => set(ev.target.value)}
          />
        )}
      </div>
    );
  }
  const gaps = reviewGaps(o, draft, Date.now());
  if (draft.kind === "Implementation" && !draft.specIds.length)
    gaps.unshift("Link at least one requirement");
  const existing = o.validations.some((v) => v.id === draft.id);
  async function submit() {
    lock(true);
    try {
      const copy = structuredClone(o);
      const entry = {
        ...draft,
        updatedAt: now(),
        evaluation:
          draft.evaluation.mode === "Model-assisted"
            ? draft.evaluation
            : {
                ...draft.evaluation,
                biasCheck: "",
                modelFinding: "",
                verification: "",
              },
      };
      if (entry.date && !Number.isFinite(time(entry.date, o.type === "Live")))
        throw Error(
          "Enter a valid ISO timestamp with UTC offset or leave the date blank for a draft.",
        );
      if (existing)
        copy.validations = copy.validations.map((v) =>
          v.id === draft.id ? entry : v,
        );
      else copy.validations.push(entry);
      if (o.type === "Practice") snapshot(copy, "Evaluation · " + entry.result);
      const { next, affected } = revision(o, copy);
      if (
        affected.length &&
        !confirm(
          "Renew human review for " +
            affected.join(", ") +
            ". Preserve the previous evidence and save?",
        )
      )
        return;
      await save({ ...next, updatedAt: now() });
      mark(false);
      report("Evaluation saved. No approval was recorded.");
    } catch (err) {
      report(
        err instanceof Error
          ? err.message
          : "Save failed. Keep this draft open and retry.",
      );
    } finally {
      lock(false);
    }
  }
  return (
    <div className="gcSplit">
      <section className="panel">
        <h2>Evaluation Studio</h2>
        <p>
          Save incomplete work for review. Only complete, independent passing
          evidence can count toward acceptance.
        </p>
        <fieldset data-dirty={dirty} disabled={busy}>
          <legend>Requirements under evaluation</legend>
          {o.specs.length ? (
            o.specs.map((s) => (
              <label key={s.id}>
                <input
                  type="checkbox"
                  checked={draft.specIds.includes(s.id)}
                  onChange={(ev) =>
                    change({
                      specIds: ev.target.checked
                        ? [...draft.specIds, s.id]
                        : draft.specIds.filter((id) => id !== s.id),
                    })
                  }
                />
                {s.behavior} · {s.id.slice(0, 8)}
              </label>
            ))
          ) : (
            <a href={"#" + o.id + "/2"}>Define a requirement →</a>
          )}
          <div className="fields">
            {field(
              "Evidence type",
              draft.kind,
              (v) => change({ kind: v as Evaluation["kind"] }),
              ["Implementation", "Business", "Permissions"],
            )}
            {field(
              "Evaluation mode",
              e.mode,
              (v) => change({ evaluation: { ...e, mode: v as typeof e.mode } }),
              ["Manual review", "Deterministic test", "Model-assisted"],
            )}
            {field("Method", draft.method, (v) => change({ method: v }))}
            {field("Test inputs", e.inputs, (v) =>
              change({ evaluation: { ...e, inputs: v } }),
            )}
            {field(
              "Reference example or answer key",
              e.reference,
              (v) => change({ evaluation: { ...e, reference: v } }),
              undefined,
              "An unavailable offer must be excluded.",
            )}
            {field(
              "Criterion-specific rubric",
              e.rubric,
              (v) => change({ evaluation: { ...e, rubric: v } }),
              undefined,
              "Fail if any unavailable item remains.",
            )}
            {field("Expected behavior", draft.expected, (v) =>
              change({ expected: v }),
            )}
            {field("Observed behavior", draft.actual, (v) =>
              change({ actual: v }),
            )}
            {field("Evidence references", draft.evidence, (v) =>
              change({ evidence: v }),
            )}
            {field("Reproduction steps", draft.reproduce, (v) =>
              change({ reproduce: v }),
            )}
            {field("Independent reviewer", draft.reviewer, (v) =>
              change({ reviewer: v }),
            )}
            {field("Reviewer role", draft.role, (v) => change({ role: v }))}
            {field(
              "Evaluation timestamp",
              draft.date ?? "",
              (v) => change({ date: v || null }),
              undefined,
              "ISO timestamp with offset",
            )}
            {field("Limitations", e.limitations, (v) =>
              change({ evaluation: { ...e, limitations: v } }),
            )}
            {field(
              "Severity",
              e.severity,
              (v) =>
                change({
                  evaluation: { ...e, severity: v as typeof e.severity },
                }),
              ["Low", "Moderate", "High", "Critical"],
            )}
            {field("Unresolved blockers", draft.blockers, (v) =>
              change({ blockers: v }),
            )}
          </div>
          {e.mode === "Model-assisted" && (
            <section className="gcNote">
              <h3>Human verification required</h3>
              <p>
                Model confidence cannot establish correctness. Reverse candidate
                order to check position bias, compare equally informative short
                and long answers for verbosity bias and hide authorship to check
                self-preference. Verify against the answer key. Leave ambiguous
                findings inconclusive for human review.
              </p>
              {field("Model suggestion and confidence", e.modelFinding, (v) =>
                change({ evaluation: { ...e, modelFinding: v } }),
              )}
              {field("Bias checks performed", e.biasCheck, (v) =>
                change({ evaluation: { ...e, biasCheck: v } }),
              )}
              {field(
                "Human verification against reference",
                e.verification,
                (v) => change({ evaluation: { ...e, verification: v } }),
              )}
            </section>
          )}
          {field(
            "Human result",
            draft.result,
            (v) => change({ result: v as Evaluation["result"] }),
            ["Not evaluated", "Pass", "Fail", "Inconclusive"],
          )}
          {gaps.length > 0 && (
            <details open={draft.result === "Pass"}>
              <summary>Evidence gaps · {gaps.length}</summary>
              <Findings items={gaps} />
            </details>
          )}
          <button
            className="primary"
            type="button"
            onClick={submit}
            disabled={!dirty}
          >
            Save evaluation
          </button>
          <p role="status">{message}</p>
        </fieldset>
      </section>
      <aside>
        <section className="panel">
          <h2>Evaluation records</h2>
          <button type="button" onClick={() => open()}>
            New evaluation
          </button>
          {o.validations.map((v) => (
            <button
              className="pickEval"
              type="button"
              aria-pressed={v.id === draft.id}
              key={v.id}
              onClick={() => open(v)}
            >
              {v.kind} · {v.result}
              <br />
              {v.reviewer || "Reviewer needed"} · {v.id.slice(0, 8)}
            </button>
          ))}
          <p>
            Updating a legacy review adds structured criteria. Complete the new
            fields before relying on its result.
          </p>
        </section>
      </aside>
    </div>
  );
}
function Dossier({ report }: { report: ReturnType<typeof dossier> }) {
  const [ok, confirm] = useState(false);
  try {
    const { json, markdown } = files(report);
    return (
      <section className="panel">
        <h2>Decision dossier</h2>
        <p>
          Internal human review only. Check names, references, measurements and
          history for sensitive information. Restricted sources are represented
          by identifiers.
        </p>
        <label>
          Review dossier
          <textarea readOnly rows={17} value={markdown} />
        </label>
        <label>
          <input
            type="checkbox"
            checked={ok}
            onChange={(e) => confirm(e.target.checked)}
          />
          I reviewed the contents and intended recipients.
        </label>
        <div className="actions">
          {["Markdown", "JSON"].map((format) => (
            <button
              type="button"
              key={format}
              disabled={!ok}
              onClick={() => {
                download(
                  "decision-" +
                    report.outcome.id.slice(0, 8) +
                    (format === "Markdown" ? ".md" : ".json"),
                  format === "Markdown" ? markdown : json,
                );
                confirm(false);
              }}
            >
              Export {format}
            </button>
          ))}
        </div>
      </section>
    );
  } catch {
    return (
      <p role="alert">
        Dossier blocked. Remove possible credentials before sharing.
      </p>
    );
  }
}
export function Center({ o, rows, save, view }: Props) {
  const clock = Date.now(),
    data = dossier(o, rows, clock),
    r = readiness(o, clock),
    base = "#" + o.id + "/",
    m = data.results;
  return (
    <div className="gc">
      <div className="row">
        <a href="#governance">← Review queue</a>
        <a href={base + "0"}>Outcome workspace →</a>
      </div>
      <section className="hero">
        <small>
          {o.type}
          {o.type !== "Live" ? " · Fictional" : ""} / Revision {o.revision} /{" "}
          {o.disposition}
        </small>
        <h1>Governance Command Center</h1>
        <p>
          {o.title || "Untitled outcome"} · {o.owner || "Owner needed"}
        </p>
      </section>
      <div className="actions">
        <a
          aria-current={view === "center" ? "page" : undefined}
          href={base + "center"}
        >
          <ShieldCheck size={17} />
          Governance
        </a>
        {o.type !== "Demo" && (
          <a
            aria-current={view === "evaluate" ? "page" : undefined}
            href={base + "evaluate"}
          >
            <ClipboardCheck size={17} />
            Evaluation Studio
          </a>
        )}
        <a
          aria-current={view === "dossier" ? "page" : undefined}
          href={base + "dossier"}
        >
          <FileText size={17} />
          Decision dossier
        </a>
      </div>
      {view === "center" && (
        <section className="panel delivery">
          <div className="row">
            <h2>Delivery evidence</h2>
            <a href={base + "4"}>Review delivery evidence →</a>
          </div>
          {o.deliveryReview ? (
            <dl>
              {deliveryLines(o.deliveryReview).map(([term, value]) => (
                <div key={term}>
                  <dt>{term}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p>
              Optional. Record test results, time and costs once in Independent
              Validation.
            </p>
          )}
        </section>
      )}
      {view === "evaluate" && o.type !== "Demo" ? (
        <Studio o={o} save={save} />
      ) : view === "dossier" ? (
        <Dossier report={data} />
      ) : (
        <>
          <div className="gcSplit">
            <section className="panel">
              <div className="row">
                <h2>Human checkpoints</h2>
                <a href={base + "5"}>
                  {o.type === "Demo" ? "View decisions" : "Record decision"} →
                </a>
              </div>
              {data.checkpoints.map((g, i) => (
                <details key={g.checkpoint} className="gate">
                  <summary>
                    <span className="num">{i + 1}</span>
                    <span>
                      {g.checkpoint}
                      <span className="person">
                        {g.approver || "Decision maker pending"}
                      </span>
                    </span>
                    <span className={"state " + g.status.split(" ")[0]}>
                      {g.status === "Approved" ? (
                        <CircleCheck size={15} />
                      ) : g.status === "Pending" ? (
                        <Clock3 size={15} />
                      ) : (
                        <TriangleAlert size={15} />
                      )}
                      {g.status}
                    </span>
                  </summary>
                  <p>Required · {g.required}</p>
                  <p>Evidence · {g.evidence || "Not recorded"}</p>
                  <p>
                    {g.reason} {g.date}{" "}
                    {g.expiresAt && " · Expires " + g.expiresAt}
                  </p>
                </details>
              ))}
            </section>
            <aside>
              <section className="panel gcNote">
                <small>Next human action</small>
                <h2>{data.next}</h2>
                <p>
                  {r.renewal ||
                    r.blocked ||
                    "Inspect the evidence before recording a decision."}
                </p>
                <a
                  href={
                    base +
                    (r.stage === 4 && o.type !== "Demo" ? "evaluate" : r.stage)
                  }
                >
                  Open review →
                </a>
              </section>
              <section className="panel">
                <small>Business evidence</small>
                <h2>{m.check}</h2>
                {[
                  {
                    metric: o.metric,
                    unit: o.unit,
                    direction: o.direction,
                    threshold: o.target,
                    actual: o.actual,
                  },
                  ...o.guards,
                ].map((g, i) => {
                  const pass = i === 0 ? m.primary : m.checks[i - 1];
                  return (
                    <p key={String(i)}>
                      <strong>
                        {g.metric || "Metric needed"} ·{" "}
                        {pass === null ? "Missing" : pass ? "Pass" : "Miss"}
                      </strong>
                      <br />
                      {g.actual ?? "—"} {g.unit} · {g.direction}{" "}
                      {g.threshold ?? "—"} {g.unit}
                    </p>
                  );
                })}
                <p>
                  {o.evidenceVerified
                    ? "Verification recorded"
                    : "Provisional comparisons only"}{" "}
                  · TVO {m.tvo === null ? "unavailable" : m.tvo + " days"}
                </p>
              </section>
            </aside>
          </div>
          <section className="panel">
            <div className="row">
              <h2>Requirement coverage</h2>
              <strong>
                {r.done} / {r.total} mandatory validated
              </strong>
            </div>
            <p>{data.coverage.denominator}</p>
            {!r.total && (
              <p>
                No mandatory requirements. Technical acceptance is unavailable.
              </p>
            )}
            {r.rows.map(({ spec, current, issues }) => (
              <article key={spec.id} className="requirement">
                <small>
                  {spec.mandatory ? "Mandatory" : "Optional"} ·{" "}
                  {spec.id.slice(0, 8)}
                </small>
                <h3>{spec.behavior}</h3>
                <p>{spec.tests}</p>
                {current.map((v) => (
                  <p key={v.id}>
                    {v.result} · {v.reviewer || "Reviewer needed"} ·{" "}
                    {v.evidence || "Missing evidence"} ·{" "}
                    {v.evaluation?.severity || "Severity unrecorded"}
                  </p>
                ))}
                {issues.length ? (
                  <Findings items={issues} />
                ) : (
                  <strong>Independent pass</strong>
                )}
              </article>
            ))}
          </section>
          <section className="panel">
            <h2>Evidence gaps and risks</h2>
            {data.risks.length ? (
              <Findings items={data.risks} />
            ) : (
              <p>No recorded gaps.</p>
            )}
            {data.evaluations.map((v) => (
              <details key={v.id}>
                <summary>
                  {v.kind} · {v.result} · {v.reviewer || "Unassigned"}
                </summary>
                <p>
                  {v.method} · {v.actual} · {v.evidence}
                </p>
                <p>{v.evaluation?.limitations}</p>
                <Findings items={v.gaps} />
              </details>
            ))}
          </section>
          <section className="panel">
            <h2>Change impact</h2>
            <Findings items={data.relatedReviews} />
            {o.decisions
              .filter((d) => d.invalidated || d.revision !== o.revision)
              .map((d) => (
                <p key={d.id}>
                  {d.checkpoint} · {d.invalidated || "Earlier contract"} ·{" "}
                  {d.approver} · r{d.revision}
                </p>
              ))}
            {data.history
              .slice()
              .reverse()
              .map((h) => (
                <details key={h.id}>
                  <summary>
                    {h.event} · r{h.revision} · {h.disposition}
                  </summary>
                  <p>
                    {h.date} · Target {h.target} {h.unit} · Actual{" "}
                    {h.actual ?? "—"}
                  </p>
                  <Findings items={h.changes} />
                  <Findings items={h.evidence ?? []} />
                </details>
              ))}
            {!o.history.length && <p>No revision history yet.</p>}
          </section>
        </>
      )}
    </div>
  );
}
