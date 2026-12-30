import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";
import { exercise, revision, portable, markdown } from "./plan";
import { connect, topology, planIssues } from "./graph";
import {
  storage,
  restore,
  migrate,
  practice,
  recovery,
  seed,
  parse,
} from "./store";
import {
  measure,
  drift,
  readiness,
  link,
  snapshot,
  hasApproval,
} from "./domain";
import { decide } from "./workflow";
const clock = Date.parse("2026-12-29T23:59Z");
const pack = (o = exercise()) => parse({ schema: 2, outcomes: [o] });
function live() {
  const o = pack().outcomes[0];
  const reference = seed().outcomes[0];
  o.approvedAt = reference.approvedAt;
  o.approvedRevision = o.revision;
  o.decisions = reference.decisions.map((d) => ({ ...d, outcomeId: o.id }));
  o.history = [];
  for (const r of [
    o,
    ...(o.edges ?? []),
    ...o.packets,
    ...o.validations,
    ...o.specs,
    ...o.contexts,
    ...o.decisions,
    ...o.lessons,
  ])
    r.type = "Live";
  return o;
}
it("orders a diamond with stable UUID ties and linked packet exports", () => {
  const o = exercise();
  const { ordered } = topology(o);
  expect(ordered[0]).toBe(o.packets[0]);
  expect(ordered[3]).toBe(o.packets[3]);
  expect(ordered.slice(1, 3).map((p) => p.id)).toEqual(
    o.packets
      .slice(1, 3)
      .map((p) => p.id)
      .sort(),
  );
  expect(planIssues(o)).toEqual([]);
  const last = portable(o).packets[3];
  expect(last.predecessors).toHaveLength(2);
  expect(last.context).toEqual(o.contexts);
  expect(last.requirements).toEqual(o.specs);
  expect(markdown(o)).toContain(o.packets[0].id);
});
it.each([
  "cycle",
  "self",
  "duplicate",
  "orphan",
  "foreign",
  "wrong type",
  "no handoff",
  "duplicate id",
])("rejects %s at import", (kind) => {
  const o = exercise(),
    edge = o.edges?.[0];
  if (!edge) throw Error();
  const a = o.packets[0],
    d = o.packets[3];
  if (kind === "cycle") {
    o.edges?.push(connect(o, d.id, a.id, "Loop"));
    expect(() => topology(o)).toThrow(/Circular dependency.*Research/);
  }
  if (kind === "self") edge.to = edge.from;
  if (kind === "duplicate") o.edges?.push(connect(o, edge.from, edge.to, "X"));
  if (kind === "orphan") edge.to = crypto.randomUUID();
  if (kind === "foreign") edge.outcomeId = crypto.randomUUID();
  if (kind === "wrong type") edge.type = "Demo";
  if (kind === "no handoff") edge.handoff = " ";
  if (kind === "duplicate id") edge.id = a.id;
  expect(() => restore(JSON.stringify({ schema: 2, outcomes: [o] }))).toThrow();
});
it("remaps active and historic graph links", () => {
  const o = exercise();
  snapshot(o, "Test");
  const copy = practice(o);
  expect(copy.edges?.[0].from).toBe(copy.packets[0].id);
  expect(copy.edges?.[0].id).not.toBe(o.edges?.[0].id);
  expect(
    copy.history.at(-1)?.archive?.edges?.map((e) => [e.id, e.from, e.to]),
  ).toEqual(copy.edges?.map((e) => [e.id, e.from, e.to]));
  expect(restore(JSON.stringify(pack(copy)))).toEqual(pack(copy));
});
it("blocks work with missing boundaries, owners or conflicted reviewers", () => {
  const o = live();
  o.decisions.length = 1;
  o.disposition = "Open";
  o.resolvedAt = null;
  o.technicalDeliveryAt = null;
  const p = o.packets[1];
  p.owner = "";
  p.allowed = " ";
  p.reviewer = o.packets[0].owner;
  expect(planIssues(o).join()).toMatch(/owner.*permitted.*independent/);
  expect(() =>
    decide(
      o,
      {
        ...o.decisions[0],
        ...link(o),
        checkpoint: "Authorize work",
        date: new Date(clock).toISOString(),
      },
      "Open",
      clock,
    ),
  ).toThrow(/orchestration/);
});
it("retains approval on layout and edge ordering, renews downstream on changed dependency or permission", () => {
  const o = live();
  o.decisions.length = 2;
  snapshot(o, "Authorize work · Proceed");
  expect(hasApproval(o)).toBe(true);
  const copy = structuredClone(o);
  copy.edges?.reverse();
  expect(revision(o, copy).affected).toEqual([]);
  expect(drift(copy, 2)).toBe("");
  copy.edges?.pop();
  expect(drift(copy, 2)).toMatch(/dependencies/);
  expect(revision(o, copy).affected).toEqual(["Authorize work"]);
  const before = live(),
    after = structuredClone(before);
  after.packets[0].allowed = "Read public fixtures only";
  const { affected, next } = revision(before, after);
  expect(affected).toHaveLength(4);
  expect(hasApproval(next)).toBe(true);
  expect(next.history[0].archive?.edges).toEqual(before.edges);
  expect(measure(next, clock).tvo).toBeNull();
});
it("rejects disguised v2 data and preserves legacy graph-free snapshots", () => {
  const o = live();
  expect(() => parse({ schema: 1, outcomes: [o] })).toThrow();
  o.decisions.length = 2;
  const edges = o.edges;
  delete o.edges;
  snapshot(o, "Authorize work · Proceed");
  o.edges = [];
  expect(drift(o, 2)).toBe("");
  o.edges = edges;
  expect(drift(o, 2)).toMatch(/dependencies/);
});
it("stores original and upgrade atomically, rolls back quota and stale writes, blocks old clients", async () => {
  const w = await storage(seed());
  const next = migrate(w, clock);
  for (const [i, o] of next.outcomes.entries()) {
    expect(o).toEqual({ ...w.outcomes[i], edges: [] });
    expect(readiness(o, clock)).toEqual(readiness(w.outcomes[i], clock));
    expect(measure(o, clock)).toEqual(measure(w.outcomes[i], clock));
  }
  await expect(storage(next, seed())).rejects.toThrow(/another tab/);
  const put = IDBObjectStore.prototype.put;
  const spy = vi.spyOn(IDBObjectStore.prototype, "put");
  // Fail the second write, after the backup request has been queued.
  spy.mockImplementationOnce(function (this: IDBObjectStore, value, key) {
    return put.call(this, value, key);
  });
  spy.mockImplementationOnce(() => {
    throw new DOMException("Quota", "QuotaExceededError");
  });
  await expect(storage(next, w, true)).rejects.toThrow(/Quota/);
  spy.mockRestore();
  expect(await storage()).toEqual(w);
  await expect(recovery()).rejects.toThrow();
  expect(await storage(next, w, true)).toEqual(next);
  expect(await recovery()).toEqual(w);
  expect(await storage()).toEqual(next);
  await expect(storage(w)).rejects.toThrow(/schema 2/);
  const legacy = indexedDB.open("sal-aod", 1);
  await new Promise<void>((resolve, reject) => {
    legacy.onsuccess = () => reject(Error("Old client opened"));
    legacy.onerror = () => resolve();
  });
});

it("prevents authorization by deleting the last structured packet", () => {
  const before = live();
  before.decisions.length = 1;
  const after = revision(before, { ...before, packets: [], edges: [] }).next;
  expect(() =>
    decide(
      after,
      {
        ...before.decisions[0],
        ...link(after),
        checkpoint: "Authorize work",
        date: new Date(clock).toISOString(),
      },
      "Open",
      clock,
    ),
  ).toThrow(/Add an assignment/);
});
