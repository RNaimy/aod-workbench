import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";
import { draft } from "./domain";
import { parse, practice, restore, seed, storage, replace } from "./store";
it("round trip, isolation and reload", async () => {
  const w = seed(),
    a = practice(w.outcomes[0]),
    b = practice(w.outcomes[0]);
  w.outcomes.push(a, b, draft());
  expect(a.id).not.toEqual(b.id);
  const saved = await storage(w);
  expect(await storage()).toEqual(saved);
  expect(restore(JSON.stringify(saved))).toEqual(saved);
  expect(replace(w, "Practice", []).outcomes).toEqual([
    ...w.outcomes.slice(0, 4),
    w.outcomes[6],
  ]);
});
it("reject invalid input", () => {
  const w = seed(),
    o = w.outcomes[0];
  for (const patch of [
    { baseline: Infinity },
    { target: "1-2" },
    { type: "Live" },
    { approvedAt: "yesterday" },
    { contexts: [] },
    { specs: [] },
    { contexts: [...o.contexts, ...o.contexts] },
    { html: "<script>" },
  ]) {
    expect(() => parse({ ...w, outcomes: [{ ...o, ...patch }] })).toThrow();
  }
  for (const raw of ['{"schema":2}', '{"schema":1,"__proto__":{}}', "x"])
    expect(() => restore(raw)).toThrow();
});
it("preserve conflicts", () => {
  const w = seed();
  w.outcomes[0].actual = null;
  expect(parse(w).outcomes[0].disposition).toBe("Achieved");
});
it("quota failures propagate", async () => {
  const spy = vi
    .spyOn(IDBObjectStore.prototype, "put")
    .mockImplementation(() => {
      throw new DOMException("Full", "QuotaExceededError");
    });
  await expect(storage(seed())).rejects.toThrow("Full");
  spy.mockRestore();
});
