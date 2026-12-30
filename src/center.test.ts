import { it, expect } from "vitest";
import { teaching, cases } from "./governanceExample";
import { dossier, files, related, checkpoints, evaluation } from "./governance";
import {
  accepted,
  coverage,
  link,
  gates,
  readiness,
  completed,
  measure,
  reviewGaps,
} from "./domain";
import { decide } from "./workflow";
import { parse, restore } from "./store";
import { studioExample } from "./contextExample";
import { previewPackage } from "./contextPackage";
import { grant } from "./context";
const date = "2026-12-30T12:00:00.000Z",
  clock = Date.parse(date);
function pilot(i = 0) {
  const o = teaching(i);
  o.type = "Live";
  for (const r of [
    ...o.contexts,
    ...o.decisions,
    ...o.specs,
    ...o.packets,
    ...o.history,
    ...o.validations,
    ...o.lessons,
  ])
    r.type = "Live";
  return parse({ schema: 1, outcomes: [o] }).outcomes[0];
}
const vote = (o: ReturnType<typeof pilot>, index = 3) =>
  decide(
    o,
    { ...o.decisions[0], ...link(o), date, checkpoint: gates[index] },
    "Open",
    clock,
  );
it.each(cases)("round trips and exports %s", (name) => {
  const o = teaching(cases.indexOf(name));
  const d = dossier(
    restore(JSON.stringify({ schema: 1, outcomes: [o] })).outcomes[0],
    [],
    clock,
  );
  expect(JSON.parse(files(d).json)).toEqual(JSON.parse(JSON.stringify(d)));
  expect(files(d).markdown).toContain(o.title);
  expect(d.checkpoints).toHaveLength(5);
});
it("counts mandatory requirements once, retains missing evidence and blocks acceptance", () => {
  const o = pilot(1);
  o.specs.push({ ...o.specs[0], ...link(o), mandatory: false });
  expect(coverage(o, clock)).toMatchObject({ total: 1, done: 0 });
  expect(() => vote(o)).toThrow(/independent/);
  o.validations[0].evidence = "Run 19";
  vote(o);
  expect(completed(o, 3, date)).toBe(true);
});
it.each(["Fail", "Inconclusive", "Not evaluated"] as const)(
  "retains %s even with another pass",
  (result) => {
    const o = pilot();
    o.validations.push({ ...o.validations[0], ...link(o), result });
    expect(accepted(o, "Implementation", date)).toBe(false);
    expect(() => vote(o)).toThrow();
  },
);
it("prevents model confidence, missing inputs and self-review from substituting for evidence", () => {
  const o = pilot(),
    v = evaluation(o, o.validations[0]);
  o.validations = [v];
  Object.assign(v.evaluation, {
    mode: "Model-assisted",
    modelFinding: "Pass, confidence 99%",
  });
  expect(() => vote(o)).toThrow();
  v.evaluation.biasCheck = "Blind comparison, reversed order and varied length";
  expect(() => vote(o)).toThrow();
  v.evaluation.verification = "Inez checked the answer key";
  v.reviewer = "  JO  ";
  expect(reviewGaps(o, v, clock)).toContain("Reviewer conflict");
  expect(() => vote(o)).toThrow();
  v.reviewer = "Inez";
  v.evaluation.inputs = "";
  expect(() => vote(o)).toThrow();
  v.evaluation.inputs = "Listing A";
  vote(o);
});
it("requires renewal at exclusive expiry and fresh evidence after renewal", () => {
  const o = pilot();
  o.decisions[1].expiresAt = date;
  expect(checkpoints(o, clock)[1].status).toBe("Expired");
  expect(readiness(o, clock).renewal).toContain("expired");
  expect(() => vote(o)).toThrow(/expired/);
  vote(o, 2);
  expect(o.decisions[1].invalidated).toContain("Expired");
  expect(() => vote(o)).toThrow(/independent/);
});
it("preserves the historical business result after an authorization later expires", () => {
  const o = pilot(2);
  o.decisions[1].expiresAt = date;
  expect(checkpoints(o, clock)[1].status).toBe("Approved");
  expect(measure(o, clock)).toMatchObject({
    primary: true,
    checks: [false],
    tvo: null,
  });
});
it("reports independent changes without revealing private text or changing decisions", () => {
  const a = studioExample(0, clock),
    b = studioExample(0, clock);
  b.contexts[0].version = "3";
  const before = JSON.stringify(a);
  expect(related(a, [a, b], clock)).toHaveLength(1);
  const output = files(dossier(a, [a, b], clock));
  expect(output.json).not.toMatch(
    /Internal workshop|Private evaluation|Internal reviewer|Only include in-stock/,
  );
  expect(JSON.stringify(a)).toEqual(before);
  a.owner = "token=unsafe";
  expect(() => files(dossier(a, [], clock))).toThrow(/credential/);
});
it("scopes packages to declared topics and adds contract terms, never measured actuals", () => {
  const o = studioExample(0, clock),
    p = o.packets[0];
  p.requiredTopics = ["Eligibility"];
  o.actual = 9876123;
  const pkg = JSON.parse(previewPackage(o, p, clock).json);
  expect(pkg.outcome).toMatchObject({
    metric: o.metric,
    target: o.target,
    unit: o.unit,
    direction: o.direction,
    window: o.window,
  });
  expect(JSON.stringify(pkg)).not.toContain("9876123");
  grant(p, o.contexts[1].id, "Unneeded", "Maya");
  expect(previewPackage(o, p, clock).json).toBe("");
});
it("shows the approval impact of historical changes without sharing the raw archive", () => {
  const d = dossier(teaching(4), [], clock);
  expect(d.history.at(-1)?.changes).toContain(
    "permissions or assignments · review from Authorize work",
  );
  expect(files(d).markdown).toContain("Recommended next action");
});
it("reports a missing work decision even with evidence and catches normalized reviewer names", () => {
  const o = pilot();
  o.decisions[1].evidence = "";
  expect(coverage(o, clock).done).toBe(0);
  o.packets[0].owner = "Casey User";
  o.validations[0].reviewer = "  CASEY   USER  ";
  expect(reviewGaps(o, o.validations[0], clock)).toContain("Reviewer conflict");
});
it("includes direct handoff references without copying upstream tasks or source content", () => {
  const o = studioExample(0, clock);
  for (const [i, p] of o.packets.entries()) {
    const { json, markdown } = previewPackage(o, p, clock);
    const a = JSON.parse(json).assignment;
    expect(a.requiredInputs).toBe(p.inputs);
    expect(a.incomingHandoffs).toHaveLength([0, 1, 1, 2][i]);
    expect(markdown).toContain(p.inputs);
    if (i === 1) {
      expect(json).not.toContain(o.packets[0].scope);
      expect(json).not.toContain(o.contexts[0].content?.rule);
      expect(a.incomingHandoffs[0]).toEqual({
        from: o.packets[0].id,
        artifact: "Eligibility brief",
      });
    }
  }
  if (!o.edges) throw Error();
  o.edges[0].handoff = "token=private";
  expect(previewPackage(o, o.packets[1], clock).json).toBe("");
});
