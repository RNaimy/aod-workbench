import "./builder.css";
import { useState } from "react";
import {
  Bot,
  UserRound,
  GitBranch,
  List,
  Plus,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import {
  gates,
  path,
  now,
  latest,
  drift,
  readiness,
  type Outcome,
} from "./domain";
import { fresh } from "./workflow";
import {
  gaps,
  planIssues,
  label,
  connect,
  topology,
  type Assignment,
} from "./graph";
import { revision, portable, markdown } from "./plan";
import { download } from "./export";
import "./builder.css";

function MapView({
  o,
  selected,
  choose,
  list,
}: {
  o: Outcome;
  selected: string;
  choose: (id: string) => void;
  list: boolean;
}) {
  const { ordered, depth } = topology(o);
  const levels = new Map<number, Assignment[]>();
  for (const p of ordered) {
    const level = depth.get(p.id) ?? 0;
    if (!levels.has(level)) levels.set(level, []);
    levels.get(level)?.push(p);
  }
  const rows = Math.max(
    1,
    ...Array.from(levels.values(), (group) => group.length),
  );
  const pos = new Map<string, { x: number; y: number }>();
  for (const [level, group] of levels)
    group.forEach(
      (p, i) =>
        void pos.set(p.id, {
          x: 20 + level * 258,
          y: 20 + (i + (rows - group.length) / 2) * 148,
        }),
    );
  const edges = o.edges ?? [];
  const byId = new Map(ordered.map((p) => [p.id, label(p)]));
  return (
    <section
      className={list ? "plan-list" : "plan-grid"}
      aria-label={list ? "Ordered assignments" : "Workflow diagram"}
    >
      <div
        style={
          list
            ? undefined
            : {
                width: levels.size * 258 - 8,
                height: rows * 148 + 12,
                position: "relative",
              }
        }
      >
        {!list && (
          <svg width="100%" height="100%" aria-hidden="true" className="wires">
            <defs>
              <marker
                id="tip"
                markerWidth="7"
                markerHeight="7"
                refX="6"
                refY="3.5"
                orient="auto"
              >
                <path fill="#08697f" d="M0 0L7 3.5L0 7Z" />
              </marker>
            </defs>
            {edges.map((e) => {
              const a = pos.get(e.from),
                b = pos.get(e.to);
              if (!a || !b) return null;
              const x = a.x + 208,
                y = a.y + 58,
                end = b.y + 58;
              const line =
                b.x - x > 100
                  ? `M${x} ${y} h18 V8 H${b.x - 18} V${end} H${b.x - 3}`
                  : `M${x} ${y} C${x + 34} ${y} ${b.x - 34} ${end} ${b.x - 3} ${end}`;
              return (
                <path
                  key={e.id}
                  d={line}
                  fill="none"
                  stroke="#08697f"
                  strokeWidth={
                    selected === e.to || selected === e.from ? 2.6 : 1.6
                  }
                  markerEnd="url(#tip)"
                />
              );
            })}
          </svg>
        )}
        {ordered.map((p, i) => {
          const point = pos.get(p.id);
          const Icon = p.actor === "AI" ? Bot : UserRound;
          const missing = gaps(o, p);
          return (
            <button
              key={p.id}
              type="button"
              className="node"
              style={list ? undefined : { left: point?.x, top: point?.y }}
              aria-pressed={selected === p.id}
              onClick={() => choose(p.id)}
            >
              <span>
                <Icon size={17} />
                {p.actor || "Unassigned"} · {String(i + 1).padStart(2, "0")}
                {missing.length > 0 && <b className="warn">Review</b>}
              </span>
              <strong>{label(p)}</strong>
              <span>{p.owner || "Owner needed"}</span>
              {list && (
                <span>
                  After ·{" "}
                  {edges
                    .filter((e) => e.to === p.id)
                    .map((e) => byId.get(e.from) + " (" + e.handoff + ")")
                    .join(", ") || "Start"}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
export function Builder({
  source,
  save,
}: {
  source: Outcome;
  save: (o: Outcome) => Promise<Outcome>;
}) {
  const [o, set] = useState(() => structuredClone(source));
  const [id, select] = useState(o.packets[0]?.id ?? "");
  const [list, toggle] = useState(
    () => window.matchMedia("(max-width: 800px)").matches,
  );
  const [to, target] = useState(""),
    [handoff, describe] = useState("");
  const [error, report] = useState(""),
    [notice, notify] = useState("");
  const [busy, lock] = useState(false);
  const edges = o.edges ?? [];
  const p = o.packets.find((x) => x.id === id);
  const issues = planIssues(o);
  const dirty = JSON.stringify(source) !== JSON.stringify(o);
  const pending = !!(to || handoff);
  const { next, affected } = dirty
    ? revision(source, o)
    : { next: o, affected: [] };
  const state = readiness(next, Date.now());
  const base = "#" + o.id + "/";
  function change(patch: Partial<Outcome>) {
    const draft = { ...o, ...patch };
    draft.packets = draft.packets.map((node) =>
      node.actor === undefined
        ? {
            ...node,
            actor: "",
            inputs: node.inputs ?? "",
            output: node.output ?? "",
          }
        : node,
    );
    set(draft);
    report("");
    notify("");
  }
  function update(changes: Partial<Assignment>) {
    change({
      packets: o.packets.map((x) =>
        x.id === id ? { ...x, ...changes, updatedAt: now() } : x,
      ),
    });
  }
  function clear() {
    target("");
    describe("");
    report("");
  }
  function choose(key: string) {
    if (pending && !confirm("Discard the unconnected handoff?")) return;
    clear();
    select(key);
  }
  function add() {
    if (pending && !confirm("Discard the unconnected handoff?")) return;
    const node: Assignment = {
      ...fresh(o).packets,
      actor: "",
      inputs: "",
      output: "",
    };
    change({ packets: [...o.packets, node] });
    clear();
    select(node.id);
    requestAnimationFrame(() =>
      document.getElementById("assignment-role")?.focus(),
    );
  }
  function join() {
    const proposed = [...edges, connect(o, id, to, handoff)];
    try {
      topology({ ...o, edges: proposed });
      change({ edges: proposed });
      clear();
    } catch (e) {
      report(String(e instanceof Error ? e.message : e));
    }
  }
  async function store() {
    if (busy || pending || !dirty) return;
    lock(true);
    try {
      const saved = await save({ ...next, updatedAt: now() });
      set(structuredClone(saved));
      report("");
      notify("Plan saved in this browser.");
    } catch (e) {
      report(
        e instanceof Error && e.name !== "ZodError"
          ? e.message
          : "Check field limits and links. Your draft is still here.",
      );
    } finally {
      lock(false);
    }
  }
  function edit(name: keyof Assignment, title: string, large = false) {
    if (!p) return null;
    const value = String(p[name] ?? "");
    return (
      <div className="assignment-field">
        <label htmlFor={"assignment-" + name}>{title}</label>
        {large ? (
          <textarea
            id={"assignment-" + name}
            rows={2}
            maxLength={8000}
            value={value}
            onChange={(e) => update({ [name]: e.target.value })}
          />
        ) : (
          <input
            id={"assignment-" + name}
            maxLength={8000}
            value={value}
            onChange={(e) => update({ [name]: e.target.value })}
          />
        )}
      </div>
    );
  }
  function links(kind: "specIds" | "contextIds") {
    if (!p) return null;
    const ids = p[kind],
      spec = kind === "specIds";
    const all = spec ? o.specs : o.contexts;
    return (
      <fieldset>
        <legend>{spec ? "Specifications" : "Context sources"}</legend>
        {all.map((r) => (
          <label className="check" key={r.id}>
            <input
              type="checkbox"
              checked={ids.includes(r.id)}
              onChange={(e) =>
                update({
                  [kind]: e.target.checked
                    ? [...ids, r.id]
                    : ids.filter((k) => k !== r.id),
                })
              }
            />
            {"title" in r ? r.title : r.behavior} · {r.version} ·{" "}
            {r.id.slice(0, 8)}
          </label>
        ))}
        <a href={base + (spec ? 2 : 1)}>
          Manage {spec ? "specifications" : "context"} →
        </a>
      </fieldset>
    );
  }
  return (
    <div className="builder" data-dirty={dirty || pending}>
      <section className="hero">
        <small>
          {o.type}
          {o.type === "Practice" ? " · Fictional" : ""} / Revision {o.revision}{" "}
          / Planning only
        </small>
        <h1>Visual Agent Orchestration Builder</h1>
        <p>
          {o.title || "Untitled draft"} · {o.owner || "Owner pending"}
        </p>
      </section>
      <nav aria-label="Human governance checkpoints" className="gate-strip">
        {gates.slice(1).map((gate, i) => {
          const d = latest(next, i + 1);
          const status = !path(next).includes(i + 1)
            ? "Exception"
            : d?.invalidated || drift(next, i + 1)
              ? "Review required"
              : (d?.decision ?? "Pending");
          return (
            <a href={base + 5} key={gate}>
              <strong>
                {i + 1} · {gate}
              </strong>
              <span className={status === "Review required" ? "warn" : ""}>
                {status}
              </span>
            </a>
          );
        })}
      </nav>
      <fieldset disabled={busy} className="plan-shell">
        <div className="plan-main">
          <section className="panel flow-panel">
            <div className="row">
              <h2>Workflow</h2>
              <div className="actions">
                <button
                  type="button"
                  aria-pressed={!list}
                  onClick={() => toggle(false)}
                >
                  <GitBranch size={16} /> Map
                </button>
                <button
                  type="button"
                  aria-pressed={list}
                  onClick={() => toggle(true)}
                >
                  <List size={16} /> List
                </button>
                <button type="button" className="primary" onClick={add}>
                  <Plus size={16} /> Add assignment
                </button>
              </div>
            </div>
            <p>
              {o.packets.length} assignments · {edges.length} handoffs · Select
              a role to edit it. Parallel branches can proceed independently.
            </p>
            {p ? (
              <MapView o={o} list={list} selected={id} choose={choose} />
            ) : (
              <p>Add a human or AI assignment to start.</p>
            )}
            {p && (
              <section className="join">
                <div className="row">
                  <h3>Connect from {label(p)}</h3>
                  <button
                    type="button"
                    onClick={() =>
                      document.getElementById("assignment-role")?.focus()
                    }
                  >
                    Edit assignment
                  </button>
                </div>
                <div className="connect">
                  <div className="destination">
                    <label htmlFor="destination">Next assignment</label>
                    <select
                      id="destination"
                      value={to}
                      onChange={(e) => {
                        target(e.target.value);
                        report("");
                      }}
                    >
                      <option value="">Choose destination</option>
                      {o.packets.map((x) => (
                        <option key={x.id} value={x.id}>
                          {label(x)} · {x.id.slice(0, 6)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <label>
                    Handoff details
                    <input
                      value={handoff}
                      maxLength={8000}
                      placeholder="What must arrive?"
                      onChange={(e) => {
                        describe(e.target.value);
                        report("");
                      }}
                    />
                  </label>
                  <button type="button" onClick={join}>
                    Connect <ArrowRight size={15} />
                  </button>
                  {pending && (
                    <button type="button" onClick={clear}>
                      Clear
                    </button>
                  )}
                </div>
                {error && <p role="alert">{error}</p>}
                {edges
                  .filter((e) => [e.from, e.to].includes(id))
                  .map((e) => {
                    const other = o.packets.find(
                      (x) => x.id === (e.from === id ? e.to : e.from),
                    );
                    return (
                      other && (
                        <div className="row relation" key={e.id}>
                          <span>
                            <strong>
                              {e.from === id ? "To" : "From"} {label(other)}
                            </strong>{" "}
                            · {e.handoff}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              change({
                                edges: edges.filter((x) => x.id !== e.id),
                              })
                            }
                            aria-label={"Disconnect " + label(other)}
                          >
                            Disconnect
                          </button>
                        </div>
                      )
                    );
                  })}
              </section>
            )}
          </section>
          <section className="panel review-plan">
            <h2>
              <ShieldCheck size={21} /> Plan review
            </h2>
            {!p && error && <p role="alert">{error}</p>}
            <div aria-live="polite">
              {issues.length ? (
                <ul className="warn">
                  {issues.map((issue) => (
                    <li key={issue}>{issue}</li>
                  ))}
                </ul>
              ) : (
                <p>
                  Assignment checks complete. Independent evidence still
                  requires human review.
                </p>
              )}
              {pending && (
                <p className="warn">
                  Connect or clear the pending handoff before saving.
                </p>
              )}
              {!!affected.length && (
                <p className="warn">
                  Saving requires renewed review · {affected.join(" → ")}.
                  Existing decisions remain in history.
                </p>
              )}
              <p>
                {dirty ? "Unsaved plan · " : notice} Next · {state.action}
              </p>
            </div>
            <div className="actions">
              <button
                className="primary"
                type="button"
                disabled={!dirty || pending}
                onClick={store}
              >
                {busy
                  ? "Saving…"
                  : issues.length
                    ? "Save incomplete draft"
                    : "Save plan"}
              </button>
              <a href={base + 3}>Outcome workspace →</a>
            </div>
            <p>
              Planning only. Nothing runs, invokes tools or grants access.
              Exports include assignment links. Review governed context
              separately in the Studio.
            </p>
            <div className="actions">
              <button
                type="button"
                disabled={dirty || pending || !!issues.length}
                onClick={() => download("orchestration.md", markdown(o))}
              >
                Plan Markdown
              </button>
              <button
                type="button"
                disabled={dirty || pending || !!issues.length}
                onClick={() =>
                  download("packets.json", JSON.stringify(portable(o), null, 2))
                }
              >
                Work packets JSON
              </button>
              {dirty && (
                <button
                  type="button"
                  onClick={() =>
                    download(
                      "unsaved-plan.txt",
                      "Uncommitted edits · review before use\n" +
                        JSON.stringify(
                          {
                            packets: o.packets.map((p) => ({
                              ...p,
                              grants: undefined,
                              rulings: undefined,
                            })),
                            edges: o.edges,
                          },
                          null,
                          2,
                        ),
                    )
                  }
                >
                  Download edits
                </button>
              )}
            </div>
          </section>
        </div>
        {p && (
          <section className="panel inspector">
            <h2>Assignment</h2>
            {edit("role", "Assignment name")}
            <div className="fields">
              <div>
                <label htmlFor="builder-actor">Role type</label>
                <select
                  id="builder-actor"
                  value={p.actor ?? ""}
                  onChange={(e) =>
                    update({ actor: e.target.value as Assignment["actor"] })
                  }
                >
                  <option value="">Choose…</option>
                  <option>Human</option>
                  <option>AI</option>
                </select>
              </div>
              {edit("owner", "Owner")}
            </div>
            {edit("scope", "Task and boundaries", true)}
            {edit("inputs", "Inputs")}
            {edit("output", "Expected output")}
            {edit("reviewer", "Independent reviewer")}
            <h3>Permissions</h3>
            {edit("allowed", "Permitted tools and actions", true)}
            {edit("prohibited", "Restricted actions", true)}
            {edit("handoff", "Handoff")}
            {edit("retry", "Retry and escalation")}
            {edit("dependencies", "Dependency notes")}
            {links("specIds")}
            {o.contexts.some((c) => c.policy) ? (
              <p>Map approved versions and access in Context Studio.</p>
            ) : (
              links("contextIds")
            )}
            <a href={base + "studio"}>Context Studio →</a>
            <button
              type="button"
              onClick={() => {
                if (
                  confirm(
                    "Remove this assignment and its connections from the draft?",
                  )
                ) {
                  const remaining = o.packets.filter((x) => x.id !== id);
                  change({
                    packets: remaining,
                    edges: edges.filter((e) => e.from !== id && e.to !== id),
                  });
                  clear();
                  select(remaining[0]?.id ?? "");
                }
              }}
            >
              Remove assignment
            </button>
          </section>
        )}
      </fieldset>
    </div>
  );
}
