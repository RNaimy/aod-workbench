import { topology } from "./graph";
import {
  measure,
  readiness,
  workspace,
  time,
  now,
  type Workspace,
  type Outcome,
} from "./domain";
import { demo } from "./examples";
export const seed = (): Workspace => ({
  schema: 1,
  outcomes: [0, 1, 2, 3].map(demo),
});
export function parse(raw: unknown) {
  const w = workspace.parse(raw),
    ids = new Set<string>();
  for (const o of w.outcomes) {
    if ((w.schema === 2) !== !!o.edges) throw Error("Mismatched graph version");
    if (w.schema === 1 && o.packages)
      throw Error("Use schema 2 for package history.");
    for (const state of [
      o,
      ...o.history.flatMap((h) => (h.archive ? [h.archive] : [])),
    ]) {
      if (
        w.schema === 1 &&
        (state.edges ||
          state.packets.some(
            (p) =>
              p.actor !== undefined ||
              p.inputs !== undefined ||
              p.output !== undefined,
          ))
      )
        throw Error("Use schema 2 for plans.");
      if (
        state.contexts.some((c) => c.policy || c.content) ||
        state.packets.some((p) => p.grants || p.rulings || p.requiredTopics)
      ) {
        if (w.schema === 1) throw Error("Use schema 2 for context policies.");
        const prior = new Set<string>(),
          successors = new Set<string>();
        for (const c of state.contexts) {
          if (!!c.policy !== !!c.content)
            throw Error("Incomplete context metadata.");
          const parent = c.policy?.previous;
          if (parent && !prior.has(parent))
            throw Error("Broken version lineage.");
          if (parent && c.approved) {
            if (successors.has(parent))
              throw Error("Duplicate approved successor.");
            successors.add(parent);
          }
          prior.add(c.id);
          for (const at of [c.policy?.effectiveAt, c.policy?.expiresAt])
            if (at && !Number.isFinite(time(at, true)))
              throw Error("Use a timestamp with offset.");
        }
        for (const p of state.packets) {
          const ids = p.grants?.map((g) => g.sourceId) ?? [];
          if (
            new Set(ids).size !== ids.length ||
            ids.some((id) => !p.contextIds.includes(id) || !prior.has(id))
          )
            throw Error("Invalid source grant.");
          if (
            p.rulings?.some(
              (r) =>
                !r.sourceIds.includes(r.winner) ||
                r.sourceIds.some(
                  (id) => !p.contextIds.includes(id) || !prior.has(id),
                ),
            )
          )
            throw Error("Invalid resolution.");
        }
      }
      if (state.edges)
        topology({ ...o, packets: state.packets, edges: state.edges });
    }
    for (const r of [
      o,
      ...o.contexts,
      ...o.specs,
      ...o.packets,
      ...o.validations,
      ...o.decisions,
      ...o.lessons,
      ...o.history,
      ...(o.packages ?? []),
      ...(o.edges ?? []),
    ]) {
      if (
        ids.has(r.id) ||
        r.type !== o.type ||
        ("outcomeId" in r && r.outcomeId !== o.id)
      )
        throw Error("Duplicate or mismatched record");
      ids.add(r.id);
      for (const [k, v] of Object.entries(r))
        if ((k.endsWith("At") || k === "date") && typeof v === "string") {
          const ms = time(v, o.type === "Live");
          if (!Number.isFinite(ms))
            throw Error("Use ISO timestamps with a UTC offset");
          Object.assign(r, { [k]: new Date(ms).toISOString() });
        }
    }
    for (const p of [...o.packets, ...o.validations])
      if (
        p.specIds.some((id) => !o.specs.some((s) => s.id === id)) ||
        ("contextIds" in p &&
          p.contextIds.some((id) => !o.contexts.some((c) => c.id === id)))
      )
        throw Error("Broken artifact link");
  }
  return w;
}
export function restore(s: string) {
  if (s.length > 10000000) throw Error("Backup exceeds 10 million characters");
  const raw = JSON.parse(s);
  if (raw?.schema !== 1 && raw?.schema !== 2)
    throw Error("Unsupported schema. Use a schema 1 or 2 backup.");
  return parse(raw);
}
export function practice(source: Outcome) {
  const o = structuredClone(source),
    map = new Map<string, string>();
  // Reviewed files belong to the original audience only.
  delete o.packages;
  const rows = [
    o,
    ...o.contexts,
    ...o.specs,
    ...o.packets,
    ...o.validations,
    ...o.decisions,
    ...o.lessons,
    ...o.history,
    ...(o.edges ?? []),
  ];
  function remap(key: string) {
    const value = map.get(key);
    if (!value) throw Error("Missing practice link");
    return value;
  }
  function remapStudio(r: Outcome["packets"][number]) {
    r.grants?.forEach((g) => {
      g.sourceId = remap(g.sourceId);
    });
    for (const d of r.rulings ?? []) {
      d.winner = remap(d.winner);
      d.sourceIds = d.sourceIds.map(remap);
    }
  }
  for (const r of rows) map.set(r.id, crypto.randomUUID());
  for (const r of rows) {
    r.id = remap(r.id);
    r.type = "Practice";
    r.createdAt = r.updatedAt = now();
    if ("outcomeId" in r) r.outcomeId = o.id;
    if ("from" in r) {
      r.from = remap(r.from);
      r.to = remap(r.to);
    }
    if ("specIds" in r) r.specIds = r.specIds.map(remap);
    if ("contextIds" in r) {
      r.contextIds = r.contextIds.map(remap);
      remapStudio(r);
    }
    if ("policy" in r && r.policy?.previous)
      r.policy.previous = remap(r.policy.previous);
  }
  // Snapshots can contain assignments that have since been removed.
  for (const h of o.history) {
    const a = h.archive;
    if (!a) continue;
    const historic = [
      ...a.packets,
      ...a.validations,
      ...a.contexts,
      ...a.specs,
      ...a.decisions,
      ...(a.edges ?? []),
    ];
    for (const r of historic)
      if (!map.has(r.id)) map.set(r.id, crypto.randomUUID());
    for (const r of historic) {
      r.id = remap(r.id);
      r.type = "Practice";
      r.outcomeId = o.id;
      if ("from" in r) {
        r.from = remap(r.from);
        r.to = remap(r.to);
      }
      if ("specIds" in r) r.specIds = r.specIds.map(remap);
      if ("contextIds" in r) {
        r.contextIds = r.contextIds.map(remap);
        remapStudio(r);
      }
      if ("policy" in r && r.policy?.previous)
        r.policy.previous = remap(r.policy.previous);
    }
  }
  return o;
}
export function replace(
  w: Workspace,
  type: "Demo" | "Practice",
  items: Outcome[],
) {
  return {
    ...w,
    outcomes: [...w.outcomes.filter((o) => o.type !== type), ...items],
  };
}
export class StaleWorkspace extends Error {
  constructor() {
    super(
      "This workspace changed in another tab. Download your edits before reloading. No changes saved.",
    );
  }
}
export function migrate(original: Workspace, clock = Date.now()): Workspace {
  const before = parse(original);
  if (before.schema === 2) return before;
  const upgraded = parse({
    schema: 2,
    outcomes: before.outcomes.map((o) => ({ ...o, edges: [] })),
  });
  const evidence = (o: Outcome) =>
    JSON.stringify([measure(o, clock), readiness(o, clock), o.decisions]);
  for (const [i, o] of upgraded.outcomes.entries()) {
    if (evidence(before.outcomes[i]) !== evidence(o))
      throw Error("Migration changed the evidence.");
  }
  return upgraded;
}

export async function storage(
  data?: Workspace,
  expected?: Workspace,
  upgrade = false,
) {
  const value = data && parse(data);
  if (value && JSON.stringify(value).length > 10000000)
    throw Error("Workspace too large");
  return new Promise<Workspace>((resolve, reject) => {
    // Upgrade the database and both data keys atomically. Older clients open
    // version 1 explicitly and cannot write after the upgrade.
    const req =
      value?.schema === 2
        ? indexedDB.open("sal-aod", 2)
        : indexedDB.open("sal-aod");
    let upgrading = false,
      result: Workspace,
      blocked = false;
    function transfer(tx: IDBTransaction) {
      const store = tx.objectStore("data"),
        read = store.get(1);
      read.onsuccess = () => {
        try {
          const current =
            read.result === undefined ? undefined : parse(read.result);
          if (expected && JSON.stringify(expected) !== JSON.stringify(current))
            throw new StaleWorkspace();
          if (current?.schema === 2 && value?.schema === 1)
            throw Error("Use the schema 2 reader.");
          result = value ?? current ?? parse(seed());
          if (current?.schema === 1 && result.schema === 2) {
            if (upgrade) {
              const checked = migrate(current);
              if (JSON.stringify(checked) !== JSON.stringify(result))
                throw Error("Migration mismatch.");
              result = checked;
            }
            store.put(read.result, "before-v2");
          }
          if (value || !current) store.put(result, 1);
        } catch (e) {
          reject(e);
          tx.abort();
        }
      };
      tx.onabort = () => reject(tx.error ?? Error("Write canceled"));
    }
    req.onblocked = () => {
      blocked = true;
      reject(Error("Close other tabs before upgrading."));
    };
    req.onupgradeneeded = (e) => {
      const tx = req.transaction;
      if (!tx) return;
      if (blocked) {
        tx.abort();
        return;
      }
      if (e.oldVersion === 0) req.result.createObjectStore("data");
      if (value?.schema === 2) {
        upgrading = true;
        transfer(tx);
      }
    };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      if (upgrading) {
        db.close();
        resolve(result);
        return;
      }
      const tx = db.transaction("data", "readwrite");
      transfer(tx);
      tx.oncomplete = () => resolve(result);
      db.close();
    };
  });
}
export function recovery() {
  return new Promise<Workspace>((resolve, reject) => {
    const req = indexedDB.open("sal-aod");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const r = db.transaction("data").objectStore("data").get("before-v2");
      r.onsuccess = () => {
        try {
          resolve(parse(r.result));
        } catch {
          reject(Error("Recovery unavailable"));
        }
      };
      r.onerror = () => reject(r.error);
      db.close();
    };
  });
}
