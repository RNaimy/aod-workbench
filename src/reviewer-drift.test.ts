import { expect, it } from "vitest";
import {
  draft,
  drift,
  independent,
  material,
  outsideAssignments,
  snapshot,
  workspace,
} from "./domain";
import { fresh } from "./workflow";
import { gaps } from "./graph";
import { portfolio } from "./portfolio";

function sample() {
  const o = draft();
  const spec = fresh(o).specs;
  spec.behavior = "Report a count";
  o.specs.push(spec);
  const specIds = [spec.id];
  for (const [owner, role] of [
    ["Builder", "Implementation"],
    ["Checker", "Independent validation"],
  ]) {
    o.packets.push({ ...fresh(o).packets, owner, role, specIds });
  }
  return o;
}
it("separates validation ownership from implementation, self-review and decision authority", () => {
  const o = sample();
  expect(independent(o, "  ＣHECKER ")).toBe(true);
  expect(independent(o, "BUILDER")).toBe(false);
  expect(independent(o, " ")).toBe(false);
  expect(outsideAssignments(o, "Checker")).toBe(false);
  expect(gaps(o, { ...o.packets[1], reviewer: "Checker" })).toContain(
    "independent reviewer",
  );
  expect(gaps(o, { ...o.packets[0], reviewer: "Checker" })).not.toContain(
    "independent reviewer",
  );
  o.packets.push({ ...o.packets[0], owner: "Checker", role: "Correction" });
  expect(independent(o, "Checker")).toBe(false);
});
it("fails closed on unlinked, out-of-scope or ambiguous responsibilities", () => {
  const o = sample(),
    p = o.packets[1];
  o.specs.push(fresh(o).specs);
  expect(independent(o, p.owner, [o.specs[1].id])).toBe(false);
  expect(independent(o, p.owner, [])).toBe(false);
  expect(independent(o, p.owner, p.specIds)).toBe(true);
  p.role = "Independent validation and delivery";
  expect(independent(o, p.owner, p.specIds)).toBe(false);
  p.role = "Independent validation";
  p.specIds = [];
  expect(independent(o, p.owner)).toBe(false);
});
it("counts both independent attempts without manufacturing achievement", () => {
  const o = sample();
  for (const result of ["Fail", "Pass"] as const)
    o.validations.push({
      ...fresh(o).validations,
      reviewer: "Checker",
      specIds: [o.specs[0].id],
      result,
    });
  const r = portfolio([o], { type: "Live" }, Date.now());
  expect(r.evaluations[0]).toMatchObject({
    total: 2,
    independent: 2,
    pass: 1,
    fail: 1,
    supported: 0,
  });
  expect(r.counts.verified).toBe(0);
  expect(r.records[0].tvo).toBeNull();
});
it("keeps fresh and parsed requirements equal while detecting real changes", () => {
  const o = sample();
  o.decisions.push({ ...fresh(o).decisions, checkpoint: "Authorize work" });
  snapshot(o, "Authorize work · Proceed");
  expect(drift(o, 2)).toBe("");
  const parsed = workspace.parse({ schema: 1, outcomes: [o] }).outcomes[0];
  expect(material(o)).toEqual(material(parsed));
  expect(drift(parsed, 2)).toBe("");
  o.specs[0].behavior += " only";
  expect(drift(o, 2)).toBe("Changed requirements");
});
it("preserves sequence when comparing material arrays", () => {
  const o = sample(),
    before = material(o);
  o.packets.reverse();
  expect(material(o)).not.toEqual(before);
});
