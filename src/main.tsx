import { Center, Hub } from "./Center";
import { teaching } from "./governanceExample";
import { Studio } from "./Studio";
import { studioExample, lessons } from "./contextExample";
import { briefing } from "./briefing";
import { Dashboard } from "./Dashboard";
import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  FlaskConical,
  Target,
  ChartNoAxesCombined,
  House,
  Layers,
  Database,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Headphones,
  MousePointerClick,
  FileText,
  ChevronRight,
  CircleCheck,
  CircleX,
  CirclePause,
  CircleStop,
} from "lucide-react";
import { type Workspace, type Outcome, draft, measure } from "./domain";
import { Builder } from "./Builder";
import { exercise } from "./plan";
import { Architect } from "./Architect";
import {
  StaleWorkspace,
  migrate,
  recovery,
  practice,
  storage,
  restore,
  seed,
  replace,
} from "./store";
import { download } from "./export";
import { Editor } from "./Editor";
import "./style.css";
const paths = [
  [
    "Learn AOD",
    "Walk through a completed example, one principle at a time.",
    "5 min",
  ],
  [
    "Practice AOD",
    "Experiment with fictional data in a guided sandbox.",
    "20–30 min",
  ],
  [
    "Implement AOD",
    "Define a real outcome and build your first contract.",
    "Live workspace",
  ],
  [
    "Measure & improve",
    "Review evidence, performance and lessons learned.",
    "Dashboard",
  ],
];
function App({ initial }: { initial: Workspace }) {
  const [w, set] = useState(initial),
    [route, go] = useState(location.hash),
    [error, alertUser] = useState("");
  useEffect(() => {
    function dirty() {
      return document.querySelector("[data-dirty=true]");
    }
    function leave(e: BeforeUnloadEvent) {
      if (dirty()) e.preventDefault();
    }
    function change() {
      if (dirty() && !confirm("Discard unsaved changes?")) {
        history.replaceState(null, "", route || "#");
        return;
      }
      go(location.hash);
      alertUser("");
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", change);
    window.addEventListener("beforeunload", leave);
    return () => {
      window.removeEventListener("hashchange", change);
      window.removeEventListener("beforeunload", leave);
    };
  }, [route]);
  const [page, s] = route.slice(1).split("/"),
    rows = w.outcomes,
    demos = rows.filter((o) => o.type === "Demo"),
    live = rows.filter((o) => o.type === "Live"),
    labs = rows.filter((o) => o.type === "Practice"),
    item = rows.find((o) => o.id === page),
    step = Number(s) || 0;
  async function commit(next: Workspace, upgrade = false) {
    try {
      if (w.schema === 2 && next.schema === 1) next = migrate(next);
      if (next.schema === 2) {
        next = {
          ...next,
          outcomes: next.outcomes.map((o) =>
            o.edges ? o : { ...o, edges: [] },
          ),
        };
      }
      const result = await storage(next, w, upgrade);
      set(result);
      alertUser("");
      return result;
    } catch (e) {
      if (
        e instanceof StaleWorkspace ||
        (e instanceof Error && e.name === "ZodError")
      )
        throw e;
      throw Error(
        "Could not save. Check browser storage and quota. Export a backup before retrying.",
      );
    }
  }
  async function save(o: Outcome) {
    const result = await commit({
      ...w,
      outcomes: item ? rows.map((r) => (r.id === o.id ? o : r)) : [...rows, o],
    });
    if (!item) {
      document.querySelector("[data-dirty]")?.removeAttribute("data-dirty");
      location.hash = o.id + "/0";
    }
    const saved = result.outcomes.find((r) => r.id === o.id);
    if (!saved) throw Error("Outcome missing after save");
    return saved;
  }
  function upgradePanel() {
    return (
      <section className="panel">
        <h2>Enable orchestration and context · schema 2</h2>
        <p>
          Download a backup first. Upgrading checks saved measurements and
          decisions and keeps the original workspace in this browser. Existing
          dependency notes remain text until you connect assignments.
        </p>
        <p>
          Close other tabs first. Earlier app versions cannot open the upgraded
          database. Use the original backup with a separate V1 browser profile
          for rollback.
        </p>
        <div className="actions">
          <button type="button" onClick={backup}>
            Download original JSON
          </button>
          <button
            type="button"
            className="primary"
            onClick={async () => {
              if (
                !confirm(
                  "Upgrade this browser workspace to schema 2? Keep an external backup first.",
                )
              )
                return;
              try {
                await commit(migrate(w), true);
              } catch {
                alertUser(
                  "Upgrade failed. Close other tabs, check storage and reload before retrying.",
                );
              }
            }}
          >
            Upgrade workspace
          </button>
        </div>
      </section>
    );
  }
  function backup() {
    download("aod-backup.json", JSON.stringify(w));
  }
  async function swap(next: Workspace, to: string) {
    try {
      await commit(next);
      document.querySelector("[data-dirty]")?.removeAttribute("data-dirty");
      location.hash = to;
    } catch (e) {
      alertUser(
        e instanceof StaleWorkspace
          ? e.message
          : "Could not write workspace. Check storage capacity.",
      );
    }
  }
  function copy(o: Outcome) {
    const p = practice(o);
    swap({ ...w, outcomes: [...rows, p] }, p.id + "/0");
  }
  function reset() {
    if (
      confirm(
        "Delete all Practice copies and start again with EX-01? Export a backup first if needed.",
      )
    ) {
      const p = practice(seed().outcomes[0]);
      swap(replace(w, "Practice", [p]), p.id + "/0");
    }
  }
  function list(items: Outcome[]) {
    return (
      <div className="list">
        {items.map((o, i) => {
          const Icon = [ShoppingBag, Headphones, MousePointerClick, FileText][
              i % 4
            ],
            Status = {
              Achieved: CircleCheck,
              "Not Achieved": CircleX,
              Inconclusive: CirclePause,
              Stopped: CircleStop,
              Open: Target,
              "": Target,
            }[o.disposition];
          const m = measure(o, Date.now());
          return (
            <a className="case" href={"#" + o.id + "/0"} key={o.id}>
              <span className="caseicon">
                <Icon size={20} />
              </span>
              <span>
                <strong>{o.title || "Untitled draft"}</strong>
                <span className="sub">
                  {o.type === "Demo" ? "EX-0" + (i + 1) + "  ·  " : ""}
                  {o.category || o.owner || o.type}
                </span>
              </span>
              <span className={"pill " + o.disposition.split(" ")[0]}>
                <Status size={15} />
                {o.disposition || "Review"}
              </span>
              <span className="time">
                TVO <strong>{m.tvo === null ? "—" : m.tvo + " days"}</strong>
              </span>
              <ChevronRight size={18} />
            </a>
          );
        })}
      </div>
    );
  }
  return (
    <>
      <header>
        <div className="wrap row">
          <strong className="product-name">AOD Workbench</strong>
          <nav aria-label="Main">
            {["Home", "Outcomes", "Dashboard", "Data"].map((name, i) => {
              const Icon = [House, Layers, ChartNoAxesCombined, Database][i],
                url = ["", "outcomes", "dashboard", "data"][i];
              return (
                <a
                  key={name}
                  href={"#" + url}
                  aria-current={page === url ? "page" : undefined}
                >
                  <Icon size={17} />
                  {name}
                </a>
              );
            })}
          </nav>
          <a className="primary" href="#new">
            <Plus size={17} />
            New outcome
          </a>
        </div>
      </header>
      <main className="wrap">
        {error && <p role="alert">{error}</p>}
        {page === "governance" ? (
          <Hub
            rows={rows}
            create={(i) => {
              const o = teaching(i);
              swap({ ...w, outcomes: [...rows, o] }, o.id + "/center");
            }}
          />
        ) : item && ["center", "evaluate", "dossier"].includes(s) ? (
          <Center key={route} o={item} rows={rows} save={save} view={s} />
        ) : page === "studio" ||
          (item && s === "studio" && item.type !== "Demo") ? (
          w.schema === 1 ? (
            <>
              <h1>Context Engineering Studio</h1>
              {upgradePanel()}
            </>
          ) : item ? (
            <Studio key={item.id} o={item} rows={rows} save={save} />
          ) : (
            <>
              <h1>Context Engineering Studio</h1>
              <p>
                Choose a fictional Practice scenario or open a saved outcome.
                Sources stay local.
              </p>
              <div className="actions">
                {lessons.map((name, i) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => {
                      const p = studioExample(i);
                      swap({ ...w, outcomes: [...rows, p] }, p.id + "/studio");
                    }}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <h2>Saved outcomes</h2>
              <section className="panel">
                {[...live, ...labs].map((x) => (
                  <p key={x.id}>
                    <a href={"#" + x.id + "/studio"}>
                      {x.type} · {x.title || "Untitled"}
                    </a>
                  </p>
                ))}
                <a href="#architect">Create an outcome →</a>
              </section>
            </>
          )
        ) : page === "builder" ||
          (item && s === "builder" && item.type !== "Demo") ? (
          w.schema === 1 ? (
            <>
              <h1>Visual Agent Orchestration Builder</h1>
              {upgradePanel()}
            </>
          ) : item ? (
            <Builder source={item} key={item.id} save={save} />
          ) : (
            <>
              <h1>Visual Agent Orchestration Builder</h1>
              <p>
                Plan assignments and review handoffs. No agents run and no
                access is granted.
              </p>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  const p = exercise();
                  swap({ ...w, outcomes: [...rows, p] }, p.id + "/builder");
                }}
              >
                Try a fictional workflow
              </button>
              <h2>Open an outcome</h2>
              <section className="panel">
                {[...live, ...labs].map((o) => (
                  <p key={o.id}>
                    <a href={"#" + o.id + "/builder"}>
                      {o.type === "Live" ? "Live" : "Practice · Fictional"} ·{" "}
                      {o.title || "Untitled draft"}
                    </a>
                  </p>
                ))}
                <a href="#new">Create an outcome →</a>
              </section>
            </>
          )
        ) : page === "architect" ||
          (item && item.type !== "Demo" && s === "architect") ? (
          <Architect
            key={route}
            source={item}
            practice={page === "architect" && s === "practice"}
            save={save}
          />
        ) : item || page === "new" ? (
          <Editor
            key={route}
            source={item ?? draft()}
            step={Number.isInteger(step) && step >= 0 && step < 7 ? step : 0}
            save={save}
            copy={() => item && copy(item)}
            reset={reset}
            backup={backup}
          />
        ) : page === "data" ? (
          <section className="panel">
            <h1>Workspace data</h1>
            <p>
              Saved only in this browser profile. Clearing site data removes
              records. Storage is unencrypted. Keep secrets and personal data
              out. Use one tab at a time.
            </p>
            <button type="button" onClick={backup}>
              Export JSON backup
            </button>
            {w.schema === 1 ? (
              upgradePanel()
            ) : (
              <>
                <h2>Schema 2 · original workspace</h2>
                <p>
                  The recovery copy stays in this browser even after a later
                  import. Download it here and use Restore below to recover its
                  contents with the current reader.
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      download(
                        "before-upgrade.json",
                        JSON.stringify(await recovery()),
                      );
                    } catch {
                      alertUser(
                        "No original workspace available. Use your external backup.",
                      );
                    }
                  }}
                >
                  Download pre-upgrade backup
                </button>
              </>
            )}
            <h2>Restore a backup</h2>
            <p>
              Back up first. Import replaces all records, including Live
              outcomes.
            </p>
            <label>
              Choose JSON
              <input
                type="file"
                accept=".json"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  try {
                    if (file.size > 40000000) throw Error();
                    const next = restore(await file.text());
                    if (
                      confirm(
                        "Replace all data with " +
                          next.outcomes.length +
                          " outcomes? " +
                          (w.schema === 1 && next.schema === 2
                            ? "This also upgrades to schema 2 and keeps a local recovery copy."
                            : w.schema === 2 && next.schema === 1
                              ? "The original data will open in schema 2."
                              : ""),
                      )
                    )
                      swap(next, "outcomes");
                  } catch {
                    alertUser(
                      "Invalid backup. Check schema 1 or 2, size, dates and links. No records replaced.",
                    );
                  }
                }}
              />
            </label>
            <h2>Fictional examples</h2>
            <div className="actions">
              <button type="button" onClick={reset}>
                Reset practice
              </button>
              <button
                type="button"
                onClick={() =>
                  confirm("Replace Demo records with original examples?") &&
                  swap(replace(w, "Demo", seed().outcomes), "")
                }
              >
                Restore demos
              </button>
            </div>
          </section>
        ) : page === "outcomes" ? (
          <>
            <h1>Outcomes</h1>
            <h2>Live workspace</h2>
            {live.length ? (
              list(live)
            ) : (
              <p>
                No live outcomes yet.{" "}
                <a href="#new">Create your first outcome →</a>
              </p>
            )}
            <h2>Practice · Fictional</h2>
            {labs.length ? (
              list(labs)
            ) : (
              <button
                type="button"
                onClick={() => copy(demos[0] ?? seed().outcomes[0])}
              >
                Start practice
              </button>
            )}
          </>
        ) : page === "briefing" ? (
          <>
            <h1>Executive briefing</h1>
            <p>
              Create six fictional Practice records, including a linked
              follow-up pilot. This leaves your existing outcomes intact. The
              guided portfolio uses schema 2 for orchestration and context.
            </p>
            {w.schema === 1 ? (
              upgradePanel()
            ) : (
              <button
                type="button"
                className="primary"
                onClick={() => {
                  const samples = briefing();
                  swap(
                    { ...w, outcomes: [...rows, ...samples] },
                    "dashboard/Practice/" + samples.map((o) => o.id).join(","),
                  );
                }}
              >
                Create fictional portfolio
              </button>
            )}
          </>
        ) : page === "dashboard" ? (
          <Dashboard
            key={route}
            rows={rows}
            initial={s === "Practice" || s === "Demo" ? s : "Live"}
            ids={s === "Practice" ? route.split("/")[2]?.split(",") : undefined}
          />
        ) : (
          <>
            <section className="hero">
              <small>Agentic Outcome Development</small>
              <h1>AOD Workbench</h1>
              <p>
                Define a measurable outcome, guide AI-assisted work, and
                independently verify the result.
              </p>
            </section>
            <div className="row">
              <h2>Get started</h2>
              <div className="actions">
                <a href="#architect">AI Outcome Architect →</a>
                <a href="#builder">Orchestration Builder →</a>
                <a href="#studio">Context Studio →</a>
                <a href="#governance">Governance Center →</a>
              </div>
            </div>
            <section className="paths">
              {paths.map(([title, desc, time], i) => {
                const Icon = [
                  BookOpen,
                  FlaskConical,
                  Target,
                  ChartNoAxesCombined,
                ][i];
                const body = (
                  <>
                    <span className="icon">
                      <Icon size={24} />
                    </span>
                    <strong>{title}</strong>
                    <span>{desc}</span>
                    <b>
                      {time}
                      <ArrowRight size={18} />
                    </b>
                  </>
                );
                return i === 1 ? (
                  <button
                    type="button"
                    key={title}
                    onClick={() => copy(demos[0] ?? seed().outcomes[0])}
                  >
                    {body}
                  </button>
                ) : (
                  <a
                    key={title}
                    href={
                      [
                        "#" + (demos[0]?.id ?? "data") + "/0",
                        "",
                        "#new",
                        "#dashboard",
                      ][i]
                    }
                  >
                    {body}
                  </a>
                );
              })}
            </section>
            <div className="row sectiontitle">
              <h2>Example outcomes</h2>
              <span>Fictional data · Demo</span>
            </div>
            {demos.length ? list(demos) : <a href="#data">Restore demos</a>}
          </>
        )}
      </main>
      <footer className="wrap">
        <ShieldCheck size={17} />
        Stored locally in this browser <a href="#data">Manage backups</a>
      </footer>
    </>
  );
}
const container = document.getElementById("root");
if (!container) throw Error("Missing app container");
const root = createRoot(container);
storage()
  .then((w) => root.render(<App initial={w} />))
  .catch(() =>
    root.render(
      <p role="alert">
        Cannot open local storage. Check browser permissions and free space,
        then reload.
      </p>,
    ),
  );
