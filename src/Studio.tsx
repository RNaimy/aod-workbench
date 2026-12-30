import { useEffect, useState } from "react";
import {
  BookOpen,
  Layers,
  FileCheck,
  History,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import { type Outcome, now, latest } from "./domain";
import { label, type Assignment } from "./graph";
import {
  inspect,
  approve,
  version,
  sourceState,
  managed,
  affected,
  grant,
  detach,
  resolveGroup,
  type Source,
  type Managed,
  contextBlockers,
} from "./context";
import { previewPackage, reviewed, credential } from "./contextPackage";
import { revision } from "./plan";
import { download } from "./export";
import "./studio.css";

type Save = (o: Outcome) => Promise<Outcome>;
const tabs = ["Registry", "Assignments", "Review package", "History"];
const stamp = (s: string | null) =>
  s ? new Date(s).toISOString().slice(0, 10) : "Open";
function message(e: unknown) {
  return e instanceof Error && e.name !== "ZodError"
    ? e.message
    : "Check dates, record limits and linked sources. The edit remains open.";
}

function SourceForm({
  entry,
  change,
}: {
  entry: Managed;
  change: (c: Managed) => void;
}) {
  const c = entry,
    m = c.policy;
  function field(
    key: string,
    title: string,
    value: string,
    update: (value: string) => void,
    long = false,
  ) {
    const props = {
      id: "src-" + key,
      maxLength: 8000,
      value,
      onChange: (e: { target: { value: string } }) => update(e.target.value),
    };
    return (
      <div key={key}>
        <label htmlFor={props.id}>{title}</label>
        {long ? <textarea rows={3} {...props} /> : <input {...props} />}
      </div>
    );
  }
  function text(
    k:
      | "title"
      | "reference"
      | "owner"
      | "authority"
      | "priority"
      | "applicability"
      | "access"
      | "version",
    name: string,
  ) {
    return field(k, name, c[k], (v) => change({ ...c, [k]: v }));
  }
  function meta(
    k: "kind" | "provenance" | "trust" | "topic" | "approver",
    name: string,
  ) {
    return field(k, name, m[k], (v) =>
      change({ ...c, policy: { ...m, [k]: v } }),
    );
  }
  function date(k: "effectiveAt" | "expiresAt", title: string) {
    return (
      <label>
        {title}
        <input
          type="date"
          value={m[k] ? stamp(m[k]) : ""}
          onChange={(e) =>
            change({
              ...c,
              policy: {
                ...m,
                [k]: e.target.value ? e.target.value + "T00:00:00.000Z" : null,
              },
            })
          }
        />
      </label>
    );
  }
  return (
    <>
      <div className="fields">
        {text("title", "Source name")}
        {meta("kind", "Source type")}
        {text("reference", "Reference without URL parameters")}
        {meta("provenance", "Provenance")}
        {text("owner", "Accountable owner")}
        {text("version", "Version")}
        {text("authority", "Authority")}
        {meta("trust", "Trust basis")}
        {meta("topic", "Policy topic")}
        {text("priority", "Priority · 1 is highest")}
        {date("effectiveAt", "Effective from · UTC")}
        {date("expiresAt", "Expires at · UTC (optional)")}
        <label>
          Review interval in days
          <input
            type="number"
            min={1}
            step={1}
            value={c.freshDays ?? ""}
            onChange={(e) =>
              change({
                ...c,
                freshDays: e.target.value ? e.target.valueAsNumber : null,
              })
            }
          />
        </label>
        {text("applicability", "Applicability")}
        <label>
          Distribution
          <select
            value={m.distribution}
            onChange={(e) =>
              change({
                ...c,
                policy: {
                  ...m,
                  distribution: e.target
                    .value as Managed["policy"]["distribution"],
                },
              })
            }
          >
            {["Restricted", "Human only", "Assigned roles"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        {text("access", "Access conditions")}
      </div>
      <p>
        Use the same topic for rules governing the same decision. Conflicting
        instructions require a named resolution. Restricted versions stay local.
      </p>
      {field(
        "rule",
        "Instruction for authorized recipients",
        c.content.rule,
        (v) => change({ ...c, content: { ...c.content, rule: v } }),
        true,
      )}
      {field(
        "notes",
        "Local notes · excluded from packages",
        c.content.localNotes,
        (v) => change({ ...c, content: { ...c.content, localNotes: v } }),
        true,
      )}
      {meta("approver", "Source approver")}
      <p>
        Approval timestamps the review. Dates start at midnight UTC and expiry
        is exclusive. Leave secrets out of all fields.
      </p>
    </>
  );
}
function details(c: Source): Record<string, string> {
  return {
    Source: c.title,
    Version: c.version,
    Instruction: c.content?.rule ?? c.conflict,
    "Policy topic": c.policy?.topic ?? "",
    Priority: c.priority,
    Distribution: c.policy?.distribution ?? "Unclassified",
    "Access conditions": c.access,
    "Source type": c.policy?.kind ?? "",
    Reference: c.reference,
    Provenance: c.policy?.provenance ?? "",
    Owner: c.owner,
    Authority: c.authority,
    "Trust basis": c.policy?.trust ?? "",
    Applicability: c.applicability,
    Effective: stamp(c.policy?.effectiveAt ?? null),
    Expiry: stamp(c.policy?.expiresAt ?? null),
    "Review interval": (c.freshDays ?? "Missing") + " days",
    Approver: c.policy?.approver ?? "",
    Reviewed: c.reviewedAt ?? "Pending",
    "Local notes": c.content?.localNotes ?? "",
  };
}
function Comparison({ c, previous }: { c: Source; previous?: Source }) {
  const old = previous ? details(previous) : undefined;
  return (
    <dl className="comparison">
      {Object.entries(details(c)).map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>
            {old && old[k] !== v && (
              <>
                <del>{old[k] || "Blank"}</del> →{" "}
              </>
            )}
            {v || "Blank"}
          </dd>
        </div>
      ))}
    </dl>
  );
}
function Impact({ o, rows, c }: { o: Outcome; rows: Outcome[]; c: Source }) {
  const hits = affected(rows, o, c);
  return (
    <section className="impact">
      <strong>Change impact</strong>
      <p>
        {hits.length
          ? "Check these assignments before approval. Other outcomes are matched by reference and stay unchanged."
          : "No linked assignments found."}
      </p>
      {hits.map((x, i) => (
        <div key={String(i)}>
          {x.outcome} · {x.role}
          {x.local ? "" : " · Check matching reference"}
        </div>
      ))}
      <p>
        Live source approvals and assignment changes reopen existing work
        authorization and later approvals across this outcome. Recheck each
        affected mapping.
      </p>
    </section>
  );
}

type Commit = (o: Outcome, note: string) => Promise<boolean>;
function AssignmentPanel({
  o,
  p,
  clock,
  commit,
  review,
  registry,
}: {
  o: Outcome;
  p: Assignment;
  clock: number;
  commit: Commit;
  review: () => void;
  registry: () => void;
}) {
  const [id, pick] = useState(""),
    [by, name] = useState(""),
    [reason, explain] = useState("");
  const { issues, conflicts, included, decisions } = inspect(o, p, clock);
  const savedTopics = (p.requiredTopics ?? []).join("\n");
  const [topics, setTopics] = useState(savedTopics);
  const pendingTopics = topics !== savedTopics;
  const linked = o.contexts
    .filter((c) => p.contextIds.includes(c.id))
    .sort((a, b) => Number(a.priority) - Number(b.priority));
  function modify(run: (copy: Assignment) => void, note: string) {
    const copy = structuredClone(o);
    const node = copy.packets.find((x) => x.id === p.id);
    if (!node) return;
    run(node);
    node.updatedAt = now();
    return commit(copy, note);
  }
  const allowed = o.contexts.filter(
    (c) =>
      sourceState(o, c, clock) === "Approved" &&
      c.policy?.distribution !== "Restricted" &&
      (c.policy?.distribution !== "Human only" || p.actor === "Human"),
  );
  return (
    <>
      <div className="row">
        <h2>{p.role || "Assignment"}</h2>
        <span>
          {p.actor} · {p.owner || "Owner pending"}
        </span>
      </div>
      <p>{p.scope}</p>
      {issues.length ? (
        <div className="issue" role="status">
          <strong>Context review required</strong>
          {issues.map((x) => (
            <div key={x}>{x}</div>
          ))}
        </div>
      ) : (
        <section className="impact">
          <strong>Governing context</strong>
          <p>{included.map((c) => c.title + " v" + c.version).join(" · ")}</p>
          Only the governing versions will enter package review.
        </section>
      )}
      {conflicts.map((group) => (
        <Resolution
          key={group.topic}
          topic={group.topic}
          sources={group.sources}
          save={(winner, person, why) =>
            modify(
              (node) =>
                resolveGroup(
                  node,
                  group.sources,
                  winner,
                  person,
                  why,
                  Date.now(),
                ),
              "Human resolution saved.",
            )
          }
        />
      ))}
      {decisions.map((d) => (
        <p key={d.date}>
          Resolved by {d.by} · {d.reason}
        </p>
      ))}
      <h3>Assigned sources</h3>
      {linked.map((c) => {
        const g = p.grants?.find((x) => x.sourceId === c.id);
        return (
          <article className="linked" key={c.id}>
            <div className="row">
              <strong>
                {c.title} · v{c.version}
              </strong>
              <span>{sourceState(o, c, clock)}</span>
            </div>
            <p>
              Priority {c.priority} · {c.policy?.topic} ·{" "}
              {c.policy?.distribution ?? "Unclassified"}
            </p>
            <p>{c.content?.rule}</p>
            <p>
              <b>Why it applies</b> · {g?.reason || "Reason needed"}{" "}
              {g && " · " + g.by}
            </p>
            <button
              type="button"
              onClick={() =>
                modify((node) => detach(node, c.id), "Mapping removed.")
              }
            >
              Remove {c.title} v{c.version}
            </button>
          </article>
        );
      })}
      <div className="actions">
        <button
          type="button"
          className="primary"
          onClick={review}
          disabled={issues.length > 0 || pendingTopics}
        >
          Inspect package <ArrowRight size={16} />
        </button>
        <button type="button" onClick={registry}>
          Open registry
        </button>
      </div>
      <details data-dirty={pendingTopics}>
        <summary>
          Required policy topics ·{" "}
          {p.requiredTopics?.join(", ") || "Any eligible source"}
        </summary>
        <label>
          Required topics, one per line
          <textarea
            value={topics}
            onChange={(e) => setTopics(e.target.value)}
          />
        </label>
        <button
          type="button"
          disabled={!pendingTopics}
          onClick={async () => {
            const required = [
              ...new Set(
                topics
                  .split("\n")
                  .map((s) => s.trim())
                  .filter(Boolean),
              ),
            ];
            if (
              await modify((node) => {
                node.requiredTopics = required;
              }, "Topic requirements saved.")
            )
              setTopics(required.join("\n"));
          }}
        >
          Save requirements
        </button>
      </details>
      <h3>Map or reconfirm a source</h3>
      <p>
        Choose a current version allowed for this role. Priority ranks sources
        within a topic. A lower number takes precedence unless a human resolves
        a conflict.
      </p>
      <div data-dirty={!!(reason || by || id)}>
        <label htmlFor="mapping-source">Eligible source</label>
        <select
          id="mapping-source"
          value={id}
          onChange={(e) => pick(e.target.value)}
        >
          <option value="">Select a version…</option>
          {allowed.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title} v{c.version}
            </option>
          ))}
        </select>
        {allowed
          .filter((c) => c.id === id)
          .map((c) => (
            <p key={c.id}>
              {c.applicability} · {c.access}
            </p>
          ))}
        <label>
          Why this source applies
          <input
            maxLength={8000}
            value={reason}
            onChange={(e) => explain(e.target.value)}
          />
        </label>
        <label>
          Access confirmed by
          <input
            maxLength={8000}
            value={by}
            onChange={(e) => name(e.target.value)}
          />
        </label>
        <button
          type="button"
          disabled={
            !allowed.some((c) => c.id === id) ||
            !by.trim() ||
            !reason.trim() ||
            !p.actor ||
            !p.owner.trim()
          }
          onClick={async () => {
            if (
              await modify(
                (node) => grant(node, id, reason.trim(), by.trim()),
                "Mapping saved.",
              )
            ) {
              pick("");
              explain("");
              name("");
            }
          }}
        >
          Confirm mapping
        </button>
      </div>
    </>
  );
}
function Resolution({
  topic,
  sources,
  save,
}: {
  topic: string;
  sources: Managed[];
  save: (winner: string, by: string, why: string) => unknown;
}) {
  const [winner, pick] = useState(""),
    [by, name] = useState(""),
    [why, explain] = useState("");
  return (
    <section data-dirty={!!(winner || by || why)} className="resolution">
      <h3>Resolve {topic}</h3>
      <p>
        Compare instructions in priority order. A named person must choose the
        governing version.
      </p>
      {sources.map((c) => (
        <label className="option" key={c.id}>
          <input
            type="radio"
            name={topic}
            checked={winner === c.id}
            onChange={() => pick(c.id)}
          />{" "}
          {c.priority} · {c.title} v{c.version}
          <span>{c.content.rule}</span>
        </label>
      ))}
      <div className="fields">
        <label>
          Decision maker
          <input
            maxLength={8000}
            value={by}
            onChange={(e) => name(e.target.value)}
          />
        </label>
        <label>
          Resolution rationale
          <input
            maxLength={8000}
            value={why}
            onChange={(e) => explain(e.target.value)}
          />
        </label>
      </div>
      <button
        type="button"
        disabled={!winner || !why.trim() || !by.trim()}
        onClick={() => save(winner, by, why)}
      >
        Record resolution
      </button>
    </section>
  );
}
function Review({
  o,
  p,
  clock,
  save,
}: {
  o: Outcome;
  p: Assignment;
  clock: number;
  save: Save;
}) {
  const data = previewPackage(o, p, clock);
  const [by, name] = useState(""),
    [confirmed, check] = useState(false),
    [notice, report] = useState(""),
    [busy, lock] = useState(false);
  async function release(md: boolean) {
    lock(true);
    report("");
    try {
      const next = reviewed(o, p, data.json, by, confirmed, Date.now());
      await save(next);
      download(
        "context-" + p.id.slice(0, 8) + (md ? ".md" : ".json"),
        md ? data.markdown : data.json,
      );
      check(false);
      name("");
      report("Reviewed package saved in history and downloaded.");
    } catch (e) {
      report(message(e));
    } finally {
      lock(false);
    }
  }
  return (
    <>
      <h2>Review · {p.role}</h2>
      {data.issues.length ? (
        <div role="alert" className="issue">
          <strong>Export blocked</strong>
          {data.issues.map((x) => (
            <p key={x}>{x}</p>
          ))}
        </div>
      ) : (
        <fieldset data-dirty={!!(by || confirmed)} disabled={busy}>
          <p>
            Inspect the complete package. Both formats use the same fields.
            Local notes stay in this browser and full backups.
          </p>
          <textarea
            className="preview"
            aria-label="Exact JSON package"
            readOnly
            rows={18}
            value={data.json}
          />
          <label>
            Package reviewer
            <input
              maxLength={8000}
              value={by}
              onChange={(e) => name(e.target.value)}
            />
          </label>
          <label className="option">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => check(e.target.checked)}
            />{" "}
            I reviewed the contents, recipient, permissions and references and
            found no restricted material or credentials.
          </label>
          <div className="actions">
            {["JSON", "Markdown"].map((x) => (
              <button
                type="button"
                key={x}
                disabled={!confirmed || !by.trim()}
                onClick={() => release(x === "Markdown")}
              >
                Export {x}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {notice && <p role="status">{notice}</p>}
    </>
  );
}
export function Studio({
  o,
  rows,
  save,
}: {
  o: Outcome;
  rows: Outcome[];
  save: Save;
}) {
  const [tab, show] = useState(o.packets.length && governedView(o) ? 1 : 0);
  const [cid, choose] = useState(o.contexts[0]?.id ?? ""),
    [pid, select] = useState(o.packets[0]?.id ?? "");
  const [draft, edit] = useState<Managed | null>(null),
    [confirming, preview] = useState(false);
  const [busy, lock] = useState(false),
    [notice, report] = useState(""),
    [clock, tick] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);
  const c = o.contexts.find((x) => x.id === cid),
    p = o.packets.find((x) => x.id === pid);
  const previous = o.contexts.find(
    (x) => x.id === (draft ?? c)?.policy?.previous,
  );
  const blockers = contextBlockers(o, clock);
  const base = "#" + o.id + "/";
  function change(view: number, action?: () => void) {
    if (
      document.querySelector(".studio [data-dirty=true]") &&
      !confirm("Discard unsaved form entries?")
    )
      return;
    edit(null);
    preview(false);
    show(view);
    action?.();
    report("");
    tick(Date.now());
  }
  async function commit(copy: Outcome, note: string) {
    lock(true);
    report("");
    try {
      const { next, affected } = revision(o, copy);
      if (
        affected.length &&
        !confirm(
          "Renewed human review required for " +
            affected.join(", ") +
            ". Keep the old decisions in history and save changes?",
        )
      )
        return false;
      await save({ ...next, updatedAt: now() });
      tick(Date.now());
      report(note);
      return true;
    } catch (e) {
      report(message(e));
      return false;
    } finally {
      lock(false);
    }
  }
  async function store(approveNow: boolean) {
    if (!draft) return;
    const copy = structuredClone(o),
      entry = structuredClone(draft);
    try {
      if (credential(JSON.stringify(entry)))
        throw Error("Remove possible credentials before saving.");
      if (approveNow) approve(copy, entry, Date.now());
      entry.updatedAt = now();
      copy.contexts = copy.contexts
        .filter((x) => x.id !== entry.id)
        .concat(entry);
      if (
        await commit(
          copy,
          approveNow
            ? "Approved version saved. Review affected assignments."
            : "Draft saved.",
        )
      ) {
        choose(entry.id);
        edit(null);
        preview(false);
      }
    } catch (e) {
      report(message(e));
    }
  }
  function start(entry: Managed) {
    edit(structuredClone(entry));
    preview(false);
    report("");
  }
  const icons = [BookOpen, Layers, FileCheck, History];
  return (
    <div className="studio">
      <section className="hero">
        <small>
          {o.type}
          {o.type !== "Live" ? " · Fictional" : ""} / Revision {o.revision} /
          Context Engineering
        </small>
        <h1>Context Engineering Studio</h1>
        <p>
          {o.title || "Untitled outcome"} · {o.contexts.length} source versions
          · {o.packets.length} assignments
        </p>
      </section>
      <fieldset disabled={busy}>
        <div className="studio-nav">
          {tabs.map((t, i) => {
            const Icon = icons[i];
            return (
              <button
                type="button"
                key={t}
                aria-pressed={i === tab}
                onClick={() => {
                  if (tab !== i) change(i);
                }}
              >
                <Icon size={17} />
                {t}
              </button>
            );
          })}
        </div>
        <div className="studio-grid">
          <aside>
            <section className="panel">
              {tab === 0 ? (
                <>
                  <h2>Sources</h2>
                  <button
                    type="button"
                    className="primary"
                    disabled={!!draft}
                    onClick={() => start(version(o))}
                  >
                    Add source version
                  </button>
                  {o.contexts.map((x) => (
                    <button
                      type="button"
                      key={x.id}
                      className="pick"
                      aria-pressed={x.id === cid && !draft}
                      onClick={() => change(0, () => choose(x.id))}
                    >
                      <strong>
                        {x.title || "Untitled"} · v{x.version}
                      </strong>
                      <span>
                        {x.policy?.kind ?? "Legacy"} ·{" "}
                        {sourceState(o, x, clock)}
                      </span>
                    </button>
                  ))}
                </>
              ) : (
                <>
                  <h2>Assignments</h2>
                  {o.packets.map((x) => (
                    <button
                      className="pick"
                      type="button"
                      key={x.id}
                      aria-pressed={x.id === pid}
                      onClick={() => {
                        if (x.id !== pid) change(tab, () => select(x.id));
                      }}
                    >
                      <strong>{label(x)}</strong>
                      <span>
                        {x.actor || "Unassigned"} · {x.owner || "Owner needed"}
                      </span>
                      <span>
                        {inspect(o, x, clock).issues.length
                          ? "Review needed"
                          : x.contextIds.length + " mapped"}
                      </span>
                    </button>
                  ))}
                </>
              )}
            </section>
            <section className="panel">
              <h2>Human governance</h2>
              <p>
                <ShieldCheck size={17} /> Work ·{" "}
                {latest(o, 2)?.invalidated
                  ? "Review required"
                  : (latest(o, 2)?.decision ?? "Pending")}
              </p>
              <p>
                {blockers.length
                  ? blockers.length + " context issues"
                  : "No recorded context blockers"}
                . Packages grant no permissions.
              </p>
              <a href={base + 5}>Review decisions →</a>
              <br />
              <a href={base + "builder"}>Manage assignments →</a>
              <br />
              <a href={base + 1}>Outcome workspace →</a>
            </section>
          </aside>
          <section className="panel studio-body">
            {notice && <p role="status">{notice}</p>}
            {tab === 0 ? (
              draft ? (
                <div data-dirty="true">
                  <h2>
                    {confirming
                      ? "Review version approval"
                      : "Edit source version"}
                  </h2>
                  {confirming ? (
                    <>
                      <Comparison c={draft} previous={previous} />
                      <Impact o={o} rows={rows} c={previous ?? draft} />
                      <div className="actions">
                        <button type="button" onClick={() => preview(false)}>
                          Back to editing
                        </button>
                        <button
                          type="button"
                          className="primary"
                          onClick={() => store(true)}
                        >
                          Approve version
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <SourceForm entry={draft} change={edit} />
                      <div className="actions">
                        <button type="button" onClick={() => change(0)}>
                          Cancel
                        </button>
                        <button type="button" onClick={() => store(false)}>
                          Save source draft
                        </button>
                        <button
                          type="button"
                          className="primary"
                          onClick={() => {
                            report("");
                            preview(true);
                          }}
                        >
                          Review approval
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ) : c ? (
                <>
                  <div className="row">
                    <h2>
                      {c.title || "Untitled"} · v{c.version}
                    </h2>
                    <strong>{sourceState(o, c, clock)}</strong>
                  </div>
                  {managed(c) && !c.approved ? (
                    <button type="button" onClick={() => start(c)}>
                      Edit draft
                    </button>
                  ) : (
                    !o.contexts.some(
                      (n) => n.policy?.previous === c.id && n.approved,
                    ) && (
                      <button
                        type="button"
                        onClick={() => start(version(o, c))}
                      >
                        Create next version
                      </button>
                    )
                  )}
                  {!c.policy && (
                    <p>
                      Legacy source. Create a classified version before sharing
                      it through the Studio.
                    </p>
                  )}
                  {previous && (
                    <p>
                      Compared with v{previous.version}. Previous terms appear
                      crossed out.
                    </p>
                  )}
                  <Comparison c={c} previous={previous} />
                  <Impact rows={rows} o={o} c={c} />
                </>
              ) : (
                <p>Add the first source to document its authority and scope.</p>
              )
            ) : tab === 3 ? (
              <>
                <h2>Reviewed package history</h2>
                <p>
                  Local snapshots are editable browser data. Recheck current
                  access before sharing. Source versions remain in Registry.
                </p>
                {!(o.packages ?? []).some((x) => x.assignmentId === pid) && (
                  <p>No packages for this assignment.</p>
                )}
                {o.packages
                  ?.filter((x) => x.assignmentId === pid)
                  .map((x) => (
                    <details key={x.id}>
                      <summary>
                        {x.reviewer} · r{x.revision} · {x.createdAt}
                      </summary>
                      <pre>{x.payload}</pre>
                    </details>
                  ))}
                {o.packages
                  ?.filter(
                    (x) => !o.packets.some((a) => a.id === x.assignmentId),
                  )
                  .map((x) => (
                    <details key={x.id}>
                      <summary>Former assignment · {x.createdAt}</summary>
                      <pre>{x.payload}</pre>
                    </details>
                  ))}
              </>
            ) : !p ? (
              <p>Create an assignment in the Builder first.</p>
            ) : tab === 1 ? (
              <AssignmentPanel
                key={p.id}
                o={o}
                p={p}
                clock={clock}
                commit={commit}
                review={() => change(2)}
                registry={() => change(0)}
              />
            ) : (
              <Review key={p.id} o={o} p={p} clock={clock} save={save} />
            )}
          </section>
        </div>
      </fieldset>
    </div>
  );
}
function governedView(o: Outcome) {
  return o.contexts.some((c) => c.policy);
}
