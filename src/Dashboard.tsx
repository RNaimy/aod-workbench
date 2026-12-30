import "./dashboard.css";
import { useState } from "react";
import {
  ChartNoAxesCombined,
  ShieldCheck,
  ClipboardCheck,
  BookOpen,
  ArrowUpRight,
  Download,
} from "lucide-react";
import type { Outcome } from "./domain";
import { csv, download } from "./export";
import {
  portfolio,
  days,
  executiveFiles,
  type Report,
  methods,
} from "./portfolio";
import "./dashboard.css";

type Item = Report["records"][number];
const title = (x: Item) => x.title || "Untitled outcome";
const result = (x: Item) =>
  !x.approved
    ? "Unapproved"
    : x.disposition === "Achieved" && !x.verifiedAchievement
      ? "Achievement under review"
      : x.disposition || "Disposition missing";
function Drill({
  items,
  label,
  stage = "center",
}: {
  items: Item[];
  label: string;
  stage?: string;
}) {
  return (
    <details className="drill">
      <summary>
        {label} · {items.length}
      </summary>
      {items.length
        ? items.map((x) => (
            <a key={x.id} href={"#" + x.id + "/" + stage}>
              {title(x)} →
            </a>
          ))
        : "None in scope"}
    </details>
  );
}
function Timing({ x }: { x: Item }) {
  return (
    <div className="timing">
      {Object.entries({
        "Technical delivery": x.technical,
        "Disposition time": x.elapsed,
        TVO: x.tvo,
        "Unresolved age": x.age,
      }).map(([k, n]) => (
        <div key={k}>
          {k}
          <b>{days(n)}</b>
        </div>
      ))}
    </div>
  );
}
function Metrics({ x }: { x: Item }) {
  return (
    <div className="measurements">
      {[
        {
          metric: x.metric,
          unit: x.unit,
          direction: x.direction,
          threshold: x.target,
          actual: x.actual,
          pass: x.primary,
        },
        ...x.guards,
      ].map((g, i) => (
        <div key={String(i)}>
          <span>{g.metric || "Metric needed"}</span>
          <strong>
            {g.actual ?? "—"}
            {g.unit === "%" ? "" : " "}
            {g.unit}
          </strong>
          <span className={g.pass === null ? "" : g.pass ? "met" : "miss"}>
            {g.direction} {g.threshold ?? "—"} {g.unit} ·{" "}
            {g.pass === null
              ? "Unverified or incomplete"
              : g.pass
                ? "Met"
                : "Missed"}
          </span>
        </div>
      ))}
    </div>
  );
}
function Outcomes({ report: r }: { report: Report }) {
  const focus = r.records.find(
    (x) => x.guardMiss && x.primary && x.technical !== null,
  );
  return (
    <>
      <div className="execSplit">
        <section className="panel" id="tvo">
          <small>
            Verified achievements · {r.counts.verified} of {r.counts.approved}{" "}
            approvals
          </small>
          <h2>Time to Validated Outcome</h2>
          {!r.cohorts.length && <p>No verified achievements in this cohort.</p>}
          {r.cohorts.map((g) => (
            <div key={JSON.stringify(g.terms)} className="sample">
              <p>{g.terms.map((t) => t || "Unspecified").join(" · ")}</p>
              <h3>
                Median {g.median} · P90 {g.p90}
              </h3>
              <p>
                Days · n = {g.n}
                {g.n < 10 ? " · Small sample. Interpret with care." : ""}
              </p>
              {g.terms.some((x) => !x.trim()) && (
                <p>Incomplete cohort labels. Confirm comparability.</p>
              )}
              <Drill
                label="View measurements"
                stage="0"
                items={r.records.filter((x) => g.ids.includes(x.id))}
              />
            </div>
          ))}
          <p>
            {r.counts.approved - r.counts.verified} approvals excluded from TVO.{" "}
            {methods.distribution}
          </p>
        </section>
        {focus ? (
          <section className="panel exception">
            <small>Guardrail missed · {result(focus)}</small>
            <h2>{title(focus)}</h2>
            <Metrics x={focus} />
            <Timing x={focus} />
            <p>
              {focus.decisions[2].status === "Approved"
                ? "Implementation accepted. "
                : ""}
              {focus.disposition === "Not Achieved"
                ? "The business outcome was not achieved."
                : "Review the business disposition."}
            </p>
            <a href={"#" + focus.id + "/center"}>
              Inspect evidence and disposition →
            </a>
          </section>
        ) : (
          <section className="panel">
            <small>Decision review</small>
            <h2>{r.counts.pending} human decisions outstanding</h2>
            <Drill
              items={r.records.filter((x) => x.pending)}
              label="Next decisions"
            />
            <Drill
              items={r.records.filter((x) => x.guardMiss)}
              label="Guardrail misses"
            />
            <p>
              Approval of a disposition can record a business miss or stop. Only
              verified achievements contribute to TVO.
            </p>
          </section>
        )}
      </div>
      <section className="panel">
        <h2>Outcomes and evidence</h2>
        <p>{methods.time}</p>
        <div className="breakdown">
          {(["technical", "elapsed", "age"] as const).map((key, i) => (
            <Drill
              key={key}
              label={["Delivery sample", "Disposition sample", "Age sample"][i]}
              items={r.records.filter((x) => x[key] !== null)}
              stage="0"
            />
          ))}
        </div>
        {r.records.map((x) => (
          <article className="initiative" key={x.id}>
            <div className="row">
              <h3>
                <a href={"#" + x.id + "/0"}>{title(x)}</a>
              </h3>
              <strong>
                {result(x)} · {x.contract}
              </strong>
            </div>
            <Timing x={x} />
            <details>
              <summary>Inspect measurements and evidence</summary>
              <Metrics x={x} />
              <p>Review · {x.issues.join(" / ") || "No recorded issues"}</p>
              <a href={"#" + x.id + "/6"}>Review learning →</a>
            </details>
            <div className="row">
              <span>
                {x.owner || "Owner pending"} · {x.action}
              </span>
              <a href={"#" + x.id + "/center"}>Review decisions →</a>
            </div>
          </article>
        ))}
      </section>
    </>
  );
}
function Governance({ report: r }: { report: Report }) {
  const rows = r.records;
  return (
    <section className="panel">
      <h2>Approval readiness</h2>
      <p>
        One next checkpoint per initiative. Blocked means a pending checkpoint
        with a blocker, Block or Escalate decision. Contract completeness does
        not confer approval. Counts overlap.
      </p>
      <div className="breakdown">
        <Drill
          label="Pending decisions"
          items={rows.filter((x) => x.pending)}
        />
        <Drill label="Blocked" items={rows.filter((x) => x.blocked)} />
        <Drill
          label="Expired approvals"
          items={rows.filter((x) =>
            x.decisions.some((d) => d.status === "Expired"),
          )}
        />
        <Drill
          label="Invalidated approvals"
          items={rows.filter((x) =>
            x.decisions.some((d) => d.status === "Invalidated"),
          )}
        />
        <Drill
          label="Review required"
          items={rows.filter((x) => x.issues.length)}
        />
        <Drill
          label="Missing evidence"
          items={rows.filter((x) => x.evidenceNeeded)}
        />
        <Drill
          label="Complete unapproved contracts"
          stage="0"
          items={rows.filter((x) => !x.approved && x.contractReady)}
        />
      </div>
      {rows.map((x) => (
        <div key={x.id} className="initiative">
          <h3>
            <a href={"#" + x.id + "/center"}>{title(x)} →</a>
          </h3>
          <div className="gates">
            {x.decisions.map((d) => (
              <div key={d.gate}>
                {d.gate}
                <b>{d.status}</b>
              </div>
            ))}
          </div>
          <p>{x.issues.join(" / ") || "No recorded gaps"}</p>
          <strong>Next · {x.action}</strong>
        </div>
      ))}
    </section>
  );
}
function Evaluations({ report: r }: { report: Report }) {
  return (
    <section className="panel">
      <h2>Mandatory requirement coverage</h2>
      <h3>
        {r.coverage.validated} / {r.coverage.mandatory} validated
      </h3>
      <p>
        {methods.evidence} Unsupported passes are a subset of recorded passes.
        An empty denominator means no observations.
      </p>
      <div className="breakdown">
        <Drill
          label="Incomplete coverage"
          items={r.records.filter((x) =>
            x.requirements.some((s) => s.issues.length),
          )}
        />
        <Drill
          label="Verified guardrail misses"
          items={r.records.filter((x) => x.guardMiss)}
        />
        <Drill
          label="Unverified business evidence"
          items={r.records.filter(
            (x) => !x.verified && x.disposition !== "Stopped",
          )}
        />
      </div>
      <div className="breakdown">
        {r.evaluations.map((e) => (
          <section key={e.kind} className="score">
            <h3>
              {e.kind} · n = {e.total}
            </h3>
            {Object.entries({
              "Recorded passes": e.pass,
              "Independently supported passes": e.supported,
              "Unsupported passes": e.unsupported,
              "Failed / conclusive": e.fail,
              Inconclusive: e.inconclusive,
              "Not evaluated": e.untested,
              "Independent reviewer": e.independent,
              "Evidence complete": e.complete,
            }).map(([k, v]) => (
              <div key={k} className="row">
                {k}
                <b>
                  {v} /{" "}
                  {k === "Unsupported passes"
                    ? e.pass
                    : k === "Failed / conclusive"
                      ? e.conclusive
                      : e.total}
                </b>
              </div>
            ))}
            <Drill
              label="Review initiatives"
              items={r.records.filter((x) =>
                x.evaluations.some((v) => v.kind === e.kind),
              )}
            />
          </section>
        ))}
      </div>
      {r.records.map((x) => (
        <div className="initiative" key={x.id}>
          <h3>
            <a href={"#" + x.id + "/center"}>{title(x)} →</a>
          </h3>
          <p>
            {x.requirements.length
              ? x.requirements
                  .map(
                    (q) =>
                      q.id.slice(0, 8) +
                      " · " +
                      (q.issues.join(", ") || "Validated"),
                  )
                  .join(" / ")
              : "No mandatory requirements"}
          </p>
          {x.evaluations.map((e) => (
            <p key={e.id}>
              {e.kind} · {e.result} · {e.id.slice(0, 8)} {e.issues.join(" / ")}
            </p>
          ))}
        </div>
      ))}
    </section>
  );
}
function Learning({ report: r }: { report: Report }) {
  const l = r.learning;
  return (
    <section className="panel">
      <h2>Learning and rework</h2>
      <div className="timing">
        {Object.entries({
          "Material revisions": l.revisions,
          "Documented lessons": l.documented,
          Approved: l.approved,
          "Applied version": l.applied,
          "Later initiative": l.subsequent,
          "Open actions": l.outstanding,
        }).map(([name, value]) => (
          <div key={name}>
            {name}
            <b>{value}</b>
          </div>
        ))}
      </div>
      <p>{methods.learning}</p>
      <h3>
        Revised initiatives · {r.rework.revised} / {r.rework.observed} with
        observed history
      </h3>
      <p>{methods.rework}</p>
      <Drill
        label="Unknown work history"
        items={r.records.filter((x) => x.workHistory === "Unknown")}
      />
      <Drill
        label="Initiatives with material revisions"
        items={r.records.filter((x) => x.revisions.length > 0)}
      />
      <h3>Repeated failure patterns</h3>
      {!r.patterns.length && (
        <p>No matching repeated failures in these records.</p>
      )}
      {r.patterns.map((p) => (
        <Drill
          key={p.criterion}
          label={p.criterion}
          items={r.records.filter((x) => p.ids.includes(x.id))}
        />
      ))}
      {r.records.map((x) =>
        x.lessons.map((y) => (
          <div className="initiative" key={y.id}>
            <small>
              {y.approved ? "Approved" : "Review needed"} ·{" "}
              {y.applied ? "Applied v" + y.version : "No supported application"}
            </small>
            <h3>
              <a href={"#" + x.id + "/6"}>{title(x)} →</a>
            </h3>
            <p>
              {y.owner} · {y.change || "No change proposed"}
            </p>
            {y.subsequent ? (
              <a href={"#" + y.subsequent + "/0"}>
                Inspect subsequent initiative →
              </a>
            ) : (
              <p>Subsequent use unconfirmed</p>
            )}
          </div>
        )),
      )}
      <h3>Reflect and improve</h3>
      <p>
        Which guardrail changed the decision? Which approved change still needs
        a test in a later initiative?
      </p>
    </section>
  );
}
function Reports({ report: r }: { report: Report }) {
  try {
    const f = executiveFiles(r);
    return (
      <section className="panel">
        <h2>Executive report</h2>
        <p>
          Review names, evidence gaps and proposed changes before sharing. All
          files cover the selected scope. JSON includes source identifiers.
        </p>
        <label>
          Report preview
          <textarea rows={18} readOnly value={f.markdown} />
        </label>
        <div className="actions">
          {["Markdown", "JSON", "CSV"].map((format) => (
            <button
              disabled={format === "CSV" && !r.records.length}
              type="button"
              key={format}
              onClick={() =>
                download(
                  "executive-" +
                    r.type +
                    (format === "JSON"
                      ? ".json"
                      : format === "CSV"
                        ? ".csv"
                        : ".md"),
                  format === "JSON"
                    ? f.json
                    : format === "CSV"
                      ? f.csv
                      : f.markdown,
                )
              }
            >
              <Download size={16} /> Export {format}
            </button>
          ))}
        </div>
      </section>
    );
  } catch {
    return (
      <p role="alert">
        Review the dates and remove possible credentials before exporting.
      </p>
    );
  }
}
const tabs = [
  ["Outcomes", ChartNoAxesCombined, Outcomes],
  ["Governance", ShieldCheck, Governance],
  ["Evaluations", ClipboardCheck, Evaluations],
  ["Learning", BookOpen, Learning],
  ["Report", Download, Reports],
] as const;
export function Dashboard({
  rows,
  initial,
  ids,
}: {
  rows: Outcome[];
  initial: Outcome["type"];
  ids?: string[];
}) {
  const restored = history.state?.dashboard;
  const [from, start] = useState<string>(restored?.from ?? ""),
    [to, end] = useState<string>(restored?.to ?? ""),
    [view, show] = useState<number>(restored?.view ?? 0),
    [sort, order] = useState<string>(restored?.sort ?? "Workspace order");
  function remember(
    patch: Partial<{ from: string; to: string; view: number; sort: string }>,
  ) {
    history.replaceState({ dashboard: { from, to, view, sort, ...patch } }, "");
  }
  const clock = Date.now(),
    r = portfolio(rows, { type: initial, from, to, ids, sort }, clock),
    c = r.counts,
    Page = tabs[view][2];
  return (
    <div className="executive">
      <div className="row">
        <h1>Executive Intelligence Dashboard</h1>
        <a href="#briefing">
          Fictional briefing <ArrowUpRight size={16} />
        </a>
      </div>
      <div className="actions filters">
        <label>
          Workspace
          <select
            value={initial}
            onChange={(e) => {
              location.hash = "dashboard/" + e.target.value;
            }}
          >
            {["Live", "Demo", "Practice"].map((t) => (
              <option key={t} value={t}>
                {t}
                {t === "Live" ? "" : " · Fictional"}
              </option>
            ))}
          </select>
        </label>
        <label>
          Approved from
          <input
            type="date"
            value={from}
            onChange={(e) => {
              remember({ from: e.target.value });
              start(e.target.value);
            }}
          />
        </label>
        <label>
          Through
          <input
            type="date"
            value={to}
            onChange={(e) => {
              remember({ to: e.target.value });
              end(e.target.value);
            }}
          />
        </label>
        <label>
          Sort by
          <select
            value={sort}
            onChange={(e) => {
              remember({ sort: e.target.value });
              order(e.target.value);
            }}
          >
            {[
              "Workspace order",
              "Title",
              "Newest approval",
              "Oldest unresolved",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        {ids && <a href="#dashboard/Practice">View all Practice →</a>}
        {initial === "Live" && (
          <button
            type="button"
            disabled={!rows.some((o) => o.type === "Live")}
            onClick={() => download("live.csv", csv(rows, clock))}
          >
            Export all Live CSV
          </button>
        )}
      </div>
      {r.invalid ? (
        <p role="alert">
          Choose a valid date range with the end on or after the start.
        </p>
      ) : (
        <>
          <section className="hero">
            <small>
              {initial}
              {initial === "Live" ? "" : " · Fictional"}
              {ids ? " / Briefing" : ""} / {from || "Beginning"} to{" "}
              {to || r.asOf.slice(0, 10)} · UTC
            </small>
            <div className="totals">
              {Object.entries({
                "Total initiatives": c.total,
                "Approved outcomes": c.approved,
                "Verified achievements": c.verified,
                Active: c.active,
                Unresolved: c.unresolved,
                "Human decisions due": c.pending,
              }).map(([key, n]) => (
                <div key={key}>
                  <strong>{n}</strong>
                  {key}
                </div>
              ))}
            </div>
          </section>
          <section className="counts">
            {[{ label: "Approved", count: c.approved }, ...r.status].map(
              (s) => (
                <div key={s.label}>
                  {s.label}
                  <strong>{s.count}</strong>
                </div>
              ),
            )}
          </section>
          <p className="execNote">
            {c.drafts} unapproved · {c.held} held for review · {r.excluded}{" "}
            outside period. Dispositions divide approved outcomes. Operational
            counts overlap.
          </p>
          <details className="method">
            <summary>Definitions, dates and exclusions</summary>
            {Object.values(methods).map((t) => (
              <p key={t}>{t}</p>
            ))}
          </details>
          <div className="actions execTabs">
            {tabs.map(([name, Icon], i) => (
              <button
                type="button"
                key={name}
                aria-pressed={view === i}
                onClick={() => {
                  remember({ view: i });
                  show(i);
                }}
              >
                <Icon size={17} />
                {name}
              </button>
            ))}
          </div>
          {!c.total && (
            <p>
              No matching records.{" "}
              {initial === "Live" && <a href="#new">Create an outcome →</a>}
            </p>
          )}
          <Page report={r} />
        </>
      )}
    </div>
  );
}
