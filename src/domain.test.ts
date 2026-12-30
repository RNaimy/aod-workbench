import { cases } from "./matrix";
import { it, expect } from "vitest";
import { example } from "./examples";
import { measure, time } from "./domain";
const clock = Date.parse("2026-12-29T23:59:00Z");
cases.forEach(([i, patch, ...expected], j) => {
  it("matrix " + (j + 1), () => {
    const r = measure({ ...example(i), ...patch }, clock);
    expect([r.check, r.tvo, r.technical, r.elapsed, r.age, r.flag]).toEqual(
      expected,
    );
  });
});
it("rejects ranges, rollovers and naive live times", () => {
  for (const s of [
    "2026-02-30T00:00Z",
    "2026-10-01",
    "2026-10-01" + "T12:00",
    "1-3",
  ])
    expect(time(s, true)).toBeNaN();
});
