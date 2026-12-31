import {
  deliveryLines,
  deliveryIssue,
  phases,
  type Delivery,
} from "./delivery";
import { useState } from "react";
import {
  independent,
  ready,
  hasApproval,
  readiness,
  blankGuard,
  directions,
  dispositions,
  gates,
  measure,
  now,
  stages,
  type Outcome,
} from "./domain";
import {
  collections,
  feed,
  decide,
  fresh,
  reviseEdit,
  stale,
} from "./workflow";
import { packet, bundle, download } from "./export";
import { guide, exercises } from "./guide";
const names: Record<string, string> = {
  expiresAt: "Optional approval expiry · work, acceptance or release",
  noReleaseReason: "No technical release · reason for exception",
  mandatory: "Mandatory requirement",
  title: "Title",
  owner: "Accountable owner",
  plan: "Evidence plan",
  window: "Evaluation window",
  category: "Outcome type",
  criteria: "Additional criteria",
  guards: "Guardrails",
  reference: "URI or provenance",
  priority: "Priority / precedence",
  freshDays: "Freshness in days",
  conflict: "Conflict resolution",
  access: "Access restrictions",
  behavior: "Expected behavior",
  tests: "Acceptance criteria",
  edge: "Negative and edge cases",
  allowed: "Allowed actions and tools",
  prohibited: "Prohibited actions",
  retry: "Retry and escalation",
  specIds: "Requirement IDs",
  contextIds: "Input sources",
  kind: "Evidence type",
  date: "Timestamp",
  reproduce: "Reproduction steps",
  actual: "Actual",
  evidence: "Evidence references",
  change: "Proposed change",
  approval: "Approval reference",
  applied: "Applied version",
  later: "Later outcome ID / test",
  recurrence: "Recurrence check",
  resolvedAt: "Resolution",
  technicalDeliveryAt: "Technical delivery",
  approvedAt: "Approval date",
  evidenceVerified: "Business evidence independently verified",
  criteriaResult: "Additional criteria review",
};
const hints: Record<string, string> = {
  title: "Reduce support wait",
  owner: "Service lead",
  intent: "Resolve requests faster and protect quality",
  metric: "Resolution time",
  unit: "hours",
  baseline: "12",
  target: "9",
  scope: "Email tickets only",
  window: "14 days after release",
  plan: "QA compares ticket logs and survey data",
  exceptions: "Exclude spam",
  risk: "Moderate",
  category: "Support",
  criteria: "e.g. Privacy review signed",
  role: "Independent QA",
  evidence: "Review report ID",
  reference: "Policy register §4",
  recovery: "Roll back pilot",
};
const options: Record<string, readonly string[]> = {
  actor: ["", "Human", "AI"],
  direction: directions,
  checkpoint: gates.slice(1),
  decision: ["Proceed", "Block", "Escalate"],
  kind: ["Implementation", "Business", "Permissions"],
  result: ["Inconclusive", "Pass", "Fail", "Not evaluated"],
  classification: ["Hypothesis", "Verified lesson"],
  destination: ["Context", "Specification", "Validation"],
  criteriaResult: ["Pending", "Pass", "Fail"],
  disposition: dispositions,
};
const internal = [
  "id",
  "createdAt",
  "updatedAt",
  "schema",
  "type",
  "outcomeId",
  "revision",
  "evaluation",
  "policy",
  "content",
  "requiredTopics",
  "grants",
  "rulings",
];
export function Editor({
  source,
  step,
  save,
  copy,
  reset,
  backup,
}: {
  source: Outcome;
  step: number;
  save: (o: Outcome) => Promise<Outcome>;
  copy: () => void;
  reset: () => void;
  backup: () => void;
}) {
  const [o, set] = useState(() => structuredClone(source)),
    [dirty, mark] = useState(false),
    [message, msg] = useState(""),
    [d, setD] = useState<Outcome["decisions"][number]>(
      () => fresh(o).decisions,
    ),
    [status, choose] = useState<Outcome["disposition"]>("Open"),
    [attempt, tried] = useState(false);
  const demo = o.type === "Demo",
    practice = o.type === "Practice",
    key = collections[step - 1],
    state = readiness(o, Date.now()),
    m = measure(o, Date.now()),
    [why, good, bad, done] = guide[step];
  function touch() {
    mark(true);
    msg("");
    set({ ...o });
    if (practice) tried(true);
  }
  function fields(row: object, keys = Object.keys(row), prefix = "") {
    return (
      <div className="fields">
        {keys
          .filter((k) => !internal.includes(k))
          .map((k) => {
            const v = Reflect.get(row, k),
              label =
                prefix +
                (names[k] ??
                  k[0].toUpperCase() +
                    k.slice(1).replace(/[A-Z]/g, (x) => " " + x.toLowerCase())),
              date = k.endsWith("At") || k === "date",
              numeric = typeof v === "number" || (v === null && !date);
            function update(value: unknown) {
              Reflect.set(row, k, value);
              if ("updatedAt" in row) row.updatedAt = now();
              touch();
            }
            if (k === "contextIds" && o.contexts.some((c) => c.policy))
              return (
                <a key={k} href={base + "studio"}>
                  Map context in Studio →
                </a>
              );
            if (Array.isArray(v))
              return (
                <fieldset key={k}>
                  <legend>{label}</legend>
                  {(k === "specIds" ? o.specs : o.contexts).map((r) => (
                    <label key={r.id}>
                      <input
                        type="checkbox"
                        checked={v.includes(r.id)}
                        onChange={(e) =>
                          update(
                            e.target.checked
                              ? [...v, r.id]
                              : v.filter((id) => id !== r.id),
                          )
                        }
                      />
                      {"title" in r ? r.title : r.behavior} · {r.id.slice(0, 8)}
                    </label>
                  ))}
                  {!(k === "specIds" ? o.specs : o.contexts).length &&
                    "Add records in stages 2–3 first."}
                </fieldset>
              );
            if (typeof v === "boolean")
              return (
                <label key={k}>
                  <input
                    type="checkbox"
                    checked={v}
                    onChange={(e) => update(e.target.checked)}
                  />
                  {label}
                </label>
              );
            const placeholder = date
              ? "2026-01-01T12:00:00Z"
              : prefix && k === "metric"
                ? "CSAT"
                : prefix && k === "unit"
                  ? "%"
                  : k === "threshold"
                    ? "88"
                    : hints[k];
            return (
              // biome-ignore lint/a11y/noLabelWithoutControl: each branch wraps a native field
              <label key={k}>
                {label}
                {options[k] ? (
                  <select
                    aria-label={label}
                    value={v}
                    onChange={(e) => update(e.target.value)}
                  >
                    {options[k].map((t) => (
                      <option key={t} value={t}>
                        {t ||
                          (k === "actor"
                            ? "Choose role type"
                            : "Choose direction")}
                      </option>
                    ))}
                  </select>
                ) : numeric ? (
                  <input
                    type="number"
                    step="any"
                    value={v ?? ""}
                    placeholder={placeholder}
                    onChange={(e) =>
                      update(
                        e.target.value === "" ? null : e.target.valueAsNumber,
                      )
                    }
                  />
                ) : (
                  <textarea
                    rows={
                      date ||
                      ["title", "owner", "metric", "unit", "version"].includes(
                        k,
                      )
                        ? 1
                        : 2
                    }
                    aria-label={label}
                    maxLength={8000}
                    value={v ?? ""}
                    placeholder={placeholder}
                    onChange={(e) =>
                      update(date && !e.target.value ? null : e.target.value)
                    }
                  />
                )}
              </label>
            );
          })}
      </div>
    );
  }
  async function submit() {
    try {
      if (deliveryIssue(o.deliveryReview)) {
        msg(deliveryIssue(o.deliveryReview));
        return;
      }
      const next = structuredClone(o);
      if (step !== 5 && location.hash !== "#new") reviseEdit(source, next);
      if (step === 5) decide(next, structuredClone(d), status, Date.now());
      if (
        !practice &&
        step === 4 &&
        next.validations.some(
          (v) =>
            v.result === "Pass" && !independent(next, v.reviewer, v.specIds),
        )
      )
        throw Error(
          "Name an independent reviewer with no conflicting assignment.",
        );
      if (
        next.type === "Live" &&
        next.disposition === "Achieved" &&
        (measure(next, Date.now()).tvo === null ||
          next.validations.some((v) => v.blockers.trim()) ||
          !next.validations.some(
            (v) =>
              v.kind === "Business" &&
              v.result === "Pass" &&
              independent(next, v.reviewer, v.specIds) &&
              v.evidence.trim(),
          ))
      )
        throw Error(
          "Achievement unsupported. Review missing approvals and evidence in Governance before saving.",
        );
      next.updatedAt = now();
      const result = await save(next);
      set(structuredClone(result));
      setD(fresh(result).decisions);
      mark(false);
      msg("Saved in this browser");
    } catch (e) {
      msg(
        e instanceof Error && e.name !== "ZodError"
          ? e.message
          : "Check numbers and timestamps. Live dates require ISO with an offset, e.g. 2026-01-01T09:00Z.",
      );
    }
  }
  const base = "#" + o.id + "/";
  const nav = (i: number) => base + i;
  return (
    <>
      <div className="row">
        <small>
          {o.type}
          {o.type !== "Live" ? " · Fictional" : ""} · Revision {o.revision}
        </small>
        <div className="actions">
          {location.hash !== "#new" && (
            <a href={base + "center"}>Governance Center →</a>
          )}
          {!demo && location.hash !== "#new" && [0, 1, 3].includes(step) && (
            <a href={base + "studio"}>Context Studio →</a>
          )}
          {!demo && location.hash !== "#new" && (step === 3 || step === 0) && (
            <a href={base + "builder"}>Orchestration Builder →</a>
          )}
          {!demo && step === 0 && (
            <a
              href={
                location.hash === "#new" ? "#architect" : base + "architect"
              }
            >
              AI Outcome Architect →
            </a>
          )}
          {demo && (
            <button type="button" onClick={copy}>
              Copy to practice
            </button>
          )}
          {practice && (
            <>
              <button type="button" onClick={backup}>
                Back up
              </button>
              <button type="button" onClick={reset}>
                Reset practice
              </button>
            </>
          )}
          <button
            type="button"
            disabled={!!deliveryIssue(o.deliveryReview)}
            onClick={() => download("outcome.md", bundle(o))}
          >
            Export Markdown
          </button>
        </div>
      </div>
      {deliveryIssue(o.deliveryReview) && (
        <p role="alert" className="warn">
          Fix delivery evidence before exporting.{" "}
          {deliveryIssue(o.deliveryReview)}
        </p>
      )}
      <h1>{o.title || "New outcome"}</h1>
      <p>
        {o.owner || "Owner pending"} · {o.disposition} · {o.checkpoint} ·{" "}
        {hasApproval(o)
          ? "Approved " + o.approvedAt
          : ready(o)
            ? "Ready for review"
            : "Draft contract"}
      </p>
      {!practice && location.hash !== "#new" && (
        <section className="panel readiness" aria-label="Governance readiness">
          <div className="row">
            <h2>Governance readiness</h2>
            <a href={nav(state.stage)}>Next · {state.action} →</a>
          </div>
          <div className="row">
            <span>
              Mandatory requirements · {state.done} of {state.total} validated
            </span>
            <span>Outstanding evidence · {state.evidence.length}</span>
            <span>Blockers · {state.blockers.length}</span>
          </div>
          {state.renewal && <p className="warn">{state.renewal}</p>}
          {state.blockers.map((b) => (
            <p className="warn" key={b}>
              {b}
            </p>
          ))}
          {state.evidence.length > 0 && (
            <details>
              <summary>Evidence still needed</summary>
              <ul>
                {state.evidence.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </details>
          )}
          {o.noReleaseReason.trim() && (
            <p>No technical release · {o.noReleaseReason}</p>
          )}
          {dirty && <p>Save to recalculate affected approvals.</p>}
        </section>
      )}
      <div className="workspace">
        <aside>
          {location.hash === "#new" ? (
            <p>Save a draft to unlock all seven principles.</p>
          ) : (
            <nav aria-label="Seven principles">
              {stages.map((s, i) => (
                <a
                  key={s}
                  href={nav(i)}
                  aria-current={step === i ? "step" : undefined}
                >
                  <b>{i + 1}</b>
                  {s}
                </a>
              ))}
            </nav>
          )}
          <div className="panel" aria-live="polite">
            <h3>{m.check}</h3>
            {Object.entries({
              TVO: m.tvo,
              Technical: m.technical,
              Disposition: m.elapsed,
              Age: m.age,
            }).map(([k, v]) => (
              <div className="row" key={k}>
                {k}
                <strong>{v === null ? "—" : v + " d"}</strong>
              </div>
            ))}
            <hr />
            Review ·{" "}
            {m.flags.length
              ? m.flags.map((f) => (
                  <div className="warn" key={f}>
                    {f}
                  </div>
                ))
              : "OK"}
          </div>
        </aside>
        <section className="panel">
          <h2>{stages[step]}</h2>
          <p>{why}</p>
          <details open={demo}>
            <summary>Example and done checklist</summary>
            <p>{good}</p>
            <p>Common mistake · {bad}</p>
            <strong>Done · {done}</strong>
          </details>
          {practice && !step && (
            <details open>
              <summary>Practice lab · 20–30 min</summary>
              <p>
                Try one change at a time on a fresh EX-01 copy. Undo each edit
                before continuing.
              </p>
              <ol>
                {exercises.map(([q, a]) => (
                  <li key={q}>
                    {q}
                    {attempt && (
                      <details>
                        <summary>Answer</summary>
                        {a}
                      </details>
                    )}
                  </li>
                ))}
              </ol>
            </details>
          )}
          {step === 5 && (
            <p>
              Record each human decision separately. Approval applies to
              revision {o.revision}. Use Resolve outcome for a disposition.
            </p>
          )}
          <form
            data-dirty={dirty}
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <fieldset disabled={demo}>
              {step === 4 && (
                <DeliveryPanel
                  value={o.deliveryReview ?? {}}
                  update={(v) => {
                    if (Object.keys(v).length) o.deliveryReview = v;
                    else delete o.deliveryReview;
                    touch();
                  }}
                />
              )}
              {step === 0 ? (
                <>
                  {!demo && !practice && !o.title && (
                    <button
                      type="button"
                      onClick={() => {
                        Object.assign(o, {
                          title: "Improve service response",
                          metric: "Response time",
                          unit: "hours",
                          plan: "Compare service logs and customer surveys",
                        });
                        Object.assign(o.guards[0], {
                          metric: "Satisfaction",
                          unit: "%",
                        });
                        touch();
                      }}
                    >
                      Use service starter
                    </button>
                  )}
                  {fields(o, [
                    "title",
                    "owner",
                    "intent",
                    "plan",
                    "metric",
                    "unit",
                    "direction",
                    "baseline",
                    "target",
                    "actual",
                  ])}
                  {o.guards.map((g, i) => (
                    <div key={String(i)}>
                      <h3>Guardrail {i + 1}</h3>
                      {fields(g, undefined, "Guardrail ")}
                      {i > 0 && !demo && (
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              confirm("Remove this guardrail from the draft?")
                            ) {
                              o.guards.splice(i, 1);
                              touch();
                            }
                          }}
                        >
                          Remove guardrail
                        </button>
                      )}
                    </div>
                  ))}
                  {!demo && (
                    <button
                      type="button"
                      onClick={() => {
                        o.guards.push({ ...blankGuard });
                        touch();
                      }}
                    >
                      + Add guardrail
                    </button>
                  )}
                  <h3>Evaluation</h3>
                  {fields(o, [
                    "scope",
                    "window",
                    "risk",
                    "category",
                    "criteria",
                    "exceptions",
                    "noReleaseReason",
                    "criteriaResult",
                    "evidenceVerified",
                    "technicalDeliveryAt",
                    ...(practice || demo
                      ? ["approvedAt", "resolvedAt", "disposition"]
                      : []),
                  ])}
                  <p>
                    Enter percentages as whole points. Use ISO timestamps with
                    an offset.{" "}
                    {practice
                      ? "Date-only values use UTC midnight."
                      : "Record approval and resolution in Human Governance."}
                  </p>
                  {o.approvedAt && !demo && !practice && (
                    <p className="warn">
                      Changing contract terms starts a new Open revision and
                      clears approval, delivery, resolution and verification.
                      Prior terms remain in history.
                    </p>
                  )}
                </>
              ) : (
                <>
                  {o[key].map((r, i) => (
                    <article key={r.id}>
                      <h3>
                        {key === "specs" ? "Requirement" : stages[step]} {i + 1}{" "}
                        · {r.id.slice(0, 8)}
                      </h3>
                      {"freshDays" in r && (
                        <p className="warn">
                          {!r.approved && "Unapproved "}
                          {stale(r, Date.now()) && "Stale or missing review"}
                        </p>
                      )}
                      {"evaluation" in r && r.evaluation ? (
                        <p>
                          {r.evaluation.mode} · {r.result} · {r.reviewer} ·{" "}
                          {r.evidence}{" "}
                          <a href={base + "evaluate"}>
                            Inspect in Evaluation Studio →
                          </a>
                        </p>
                      ) : "policy" in r && r.policy ? (
                        <p>
                          {r.title} · {r.version} ·{" "}
                          <a href={base + "studio"}>Manage in Studio →</a>
                        </p>
                      ) : "decision" in r ? (
                        <details>
                          <summary>
                            {r.checkpoint} · {r.decision} · r{r.revision}
                            {r.invalidated ? " · Review required" : ""}
                          </summary>
                          <fieldset disabled>{fields(r)}</fieldset>
                        </details>
                      ) : (
                        fields(r)
                      )}
                      {"change" in r && !demo && (
                        <button
                          type="button"
                          onClick={() => {
                            try {
                              feed(o, r);
                              touch();
                              msg(
                                "Draft added. Save changes, then review the destination stage.",
                              );
                            } catch (e) {
                              msg(String(e));
                            }
                          }}
                        >
                          Create follow-up draft
                        </button>
                      )}
                      {"allowed" in r && (
                        <details>
                          <summary>Agent work packet</summary>
                          <pre>{packet(o, r)}</pre>
                        </details>
                      )}
                    </article>
                  ))}
                  {step === 5
                    ? !demo && (
                        <>
                          <h3>New decision</h3>
                          <p>
                            Record checkpoints in order. Stopped initiatives may
                            skip remaining work after outcome approval. Document
                            the stop in the rationale. A contract with a
                            no-release reason skips technical acceptance and
                            release.
                          </p>
                          {fields(d)}
                          {d.checkpoint === "Resolve outcome" && (
                            <label>
                              Disposition
                              <select
                                aria-label="Disposition"
                                value={status}
                                onChange={(e) => {
                                  choose(
                                    e.target.value as Outcome["disposition"],
                                  );
                                  touch();
                                }}
                              >
                                {dispositions.map((s) => (
                                  <option key={s}>{s}</option>
                                ))}
                              </select>
                            </label>
                          )}
                        </>
                      )
                    : !demo && (
                        <button
                          type="button"
                          onClick={() => {
                            (o[key] as object[]).push(fresh(o)[key]);
                            touch();
                          }}
                        >
                          + Add{" "}
                          {
                            [
                              "",
                              "source",
                              "requirement",
                              "assignment",
                              "validation",
                              "",
                              "lesson",
                            ][step]
                          }
                        </button>
                      )}
                </>
              )}
            </fieldset>
            {step === 3 &&
              o.packets.map((p, i) => (
                <div className="actions" key={p.id}>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(packet(o, p));
                        msg("Packet copied");
                      } catch {
                        msg(
                          "Clipboard unavailable. Download the packet instead.",
                        );
                      }
                    }}
                  >
                    Copy packet {i + 1}
                  </button>
                  <button
                    type="button"
                    onClick={() => download("packet.md", packet(o, p))}
                  >
                    Download packet {i + 1}
                  </button>
                </div>
              ))}
            <div className="bar">
              {!demo && (
                <button className="primary" type="submit">
                  {step === 5
                    ? "Record decision"
                    : "Save " +
                      (location.hash === "#new" ? "draft" : "changes")}
                </button>
              )}
              <span role="status">
                {message || (dirty ? "Unsaved changes" : "")}
              </span>
              {location.hash !== "#new" && (
                <a
                  href={nav(
                    !o.approvedAt && ready(o) && !step ? 5 : (step + 1) % 7,
                  )}
                >
                  Browse ·{" "}
                  {
                    stages[
                      !o.approvedAt && ready(o) && !step ? 5 : (step + 1) % 7
                    ]
                  }{" "}
                  →
                </a>
              )}
            </div>
          </form>
          {step === 5 && (
            <details>
              <summary>Revision history</summary>
              {o.history.map((h) => (
                <details key={h.id}>
                  <summary>
                    r{h.revision} · {h.event} · {h.createdAt}
                  </summary>
                  <pre>{JSON.stringify(h, null, 2)}</pre>
                </details>
              ))}
            </details>
          )}
        </section>
      </div>
    </>
  );
}

function DeliveryPanel({
  value,
  update,
}: {
  value: Delivery;
  update: (x: Delivery) => void;
}) {
  function change(k: keyof Delivery, v: string | number | undefined) {
    const next = { ...value };
    if (v === undefined || v === "") delete next[k];
    else Reflect.set(next, k, v);
    update(next);
  }
  function field(
    k: keyof Delivery,
    label: string,
    kind: "minutes" | "count" | "text" | readonly string[] = "count",
  ) {
    const v = value[k] ?? "";
    const id = "delivery-" + k;
    return (
      <label key={k} htmlFor={id}>
        {label}
        {kind === "text" ? (
          <input
            id={id}
            maxLength={300}
            value={v}
            onChange={(e) => change(k, e.target.value)}
          />
        ) : typeof kind === "string" ? (
          <input
            id={id}
            type="number"
            placeholder="Unavailable"
            min="0"
            max={kind === "minutes" ? 1e8 : k === "testExit" ? 255 : 1e12}
            step={kind === "minutes" ? "any" : 1}
            value={v}
            onChange={(e) =>
              change(
                k,
                e.target.value === "" ? undefined : e.target.valueAsNumber,
              )
            }
          />
        ) : (
          <select id={id} value={v} onChange={(e) => change(k, e.target.value)}>
            <option value="">Unavailable</option>
            {kind.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        )}
      </label>
    );
  }
  const basis = ["Measured", "Estimated"];
  return (
    <details className="delivery">
      <summary>Delivery evidence · optional</summary>
      <p>
        Record one outcome revision across all attempts, including failed work.
        Leave unknowns blank. These figures never grant approval or change
        business TVO.
      </p>
      <h3>Technical review</h3>
      <div className="fields">
        {field("technical", "Recorded decision", [
          "Accepted",
          "Rejected",
          "Pending",
        ])}
        {field("reviewSource", "Policy and review reference", "text")}
        {field("independentPassed", "Independent passes")}
        {field("independentTotal", "Independent cases")}
        {field("submittedPassed", "Submitted passes")}
        {field("submittedTotal", "Submitted cases")}
        {field("testExit", "Submitted suite exit code")}
      </div>
      <h3>Active human time</h3>
      <p>
        Enter person-minutes once per activity. Exclude waits and machine time.
        Count simultaneous work by different people separately.
      </p>
      <div className="fields">
        {(Object.keys(phases) as (keyof typeof phases)[]).map((k) =>
          field(k, phases[k] + " (min)", "minutes"),
        )}
        {field("laborBasis", "Time basis", basis)}
      </div>
      <h3>Delivery cost · USD</h3>
      <p>
        Use a blended hourly rate. Keep direct charges separate from shared
        allocations. Choose Estimated if any input in a group is estimated.
      </p>
      <div className="fields">
        {field("acceptedUnits", "Distinct independently accepted assignments")}
        {field("rate", "Hourly rate", "minutes")}
        {field("cash", "Direct spending excluding labor", "minutes")}
        {field(
          "allocation",
          "Allocated subscription, equipment and setup",
          "minutes",
        )}
        {field("costBasis", "Cost basis", basis)}
        {field("costSource", "Cost and time reference", "text")}
      </div>
      <h3>Comparison and usage</h3>
      <p>
        Check the other record’s scope, tools, budgets, validation and
        allocation rules. Record differences even if a retrospective limit was
        met. Cached and reasoning counts are subsets.
      </p>
      <div className="fields">
        {field("controls", "Comparison conditions", [
          "Matched",
          "Different",
          "Retrospective only",
        ])}
        {field("comparisonSource", "Comparator and checks", "text")}
        {field("input", "Total input tokens")}
        {field("cached", "Cached input tokens")}
        {field("generated", "Total generated tokens")}
        {field("reasoning", "Reasoning tokens")}
        {field("tokenBasis", "Token basis", basis)}
        {field("tokenSource", "Token source and model", "text")}
      </div>
      <section aria-label="Delivery summary" aria-live="polite">
        {deliveryIssue(value) ? (
          <p className="warn">{deliveryIssue(value)}</p>
        ) : (
          <dl>
            {deliveryLines(value).map(([term, description]) => (
              <div key={term}>
                <dt>{term}</dt>
                <dd>{description}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>
    </details>
  );
}
