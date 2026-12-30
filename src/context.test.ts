import { expect, it } from "vitest";
import { studioExample } from "./contextExample";
import {
  version,
  grant,
  approve,
  resolveGroup,
  detach,
  inspect,
  sourceState,
  contextBlockers,
  affected,
} from "./context";
import { credential, previewPackage, reviewed } from "./contextPackage";
import { parse, practice, restore } from "./store";
import { revision, portable } from "./plan";
import { bundle, packet } from "./export";
import { link, gates, hasApproval, measure, drift, readiness } from "./domain";
import { decide } from "./workflow";
const clock = Date.parse("2026-12-30T12:00Z"),
  day = 86400000;
function scenario(which = 0) {
  return parse({ schema: 2, outcomes: [studioExample(which, clock)] })
    .outcomes[0];
}
it("projects distinct allow-listed instructions for each recipient", () => {
  const o = scenario();
  const results = o.packets.map((p) => previewPackage(o, p, clock));
  for (const r of results) {
    expect(r.issues).toEqual([]);
    expect(JSON.parse(r.json).sources).toHaveLength(1);
    for (const text of [r.json, r.markdown]) {
      expect(text).not.toMatch(
        /Internal workshop|Private evaluation|Internal reviewer/,
      );
      expect(text).toContain(o.specs[0].id);
      expect(text).toContain(o.plan);
    }
  }
  expect(results[0].json).toContain("Buyer eligibility");
  expect(results[0].json).not.toContain("Ranking standard");
  expect(results[1].json).toContain("Ranking standard");
  expect(results[1].json).not.toContain("Buyer eligibility");
});
it("requires human choice even where numeric precedence suggests a winner", () => {
  const o = scenario(1),
    p = o.packets[0];
  p.contextIds.reverse();
  const { conflicts } = inspect(o, p, clock);
  expect(conflicts[0].sources.map((c) => c.priority)).toEqual(["1", "2"]);
  expect(previewPackage(o, p, clock).json).toBe("");
  const group = conflicts[0].sources;
  expect(() => resolveGroup(p, group, group[0].id, "", "", clock)).toThrow();
  resolveGroup(
    p,
    group,
    group[0].id,
    "Director",
    "Global policy governs",
    clock,
  );
  const view = previewPackage(o, p, clock);
  expect(view.issues).toEqual([]);
  expect(view.json).toContain("Global policy governs");
  expect(view.json).not.toContain("Regional exception");
  detach(p, group[1].id);
  expect(p.rulings).toHaveLength(0);
});
it("orders multiple topics numerically and resolves equal priority explicitly", () => {
  const o = scenario(1),
    p = o.packets[0],
    a = o.contexts[0],
    b = o.contexts[1],
    d = o.contexts[4];
  grant(p, b.id, "Check ranking", "Maya");
  a.priority = "10";
  d.priority = "10";
  expect(inspect(o, p, clock).conflicts).toHaveLength(1);
  detach(p, d.id);
  expect(inspect(o, p, clock).included.map((c) => c.priority)).toEqual([
    "2",
    "10",
  ]);
});
it("uses exclusive expiry, inclusive review deadline and blocks premature versions", () => {
  const o = scenario(),
    a = o.contexts[0];
  expect(sourceState(o, a, clock + 76 * day)).toBe("Approved");
  expect(sourceState(o, a, clock + 76 * day + 1)).toBe("Review overdue");
  if (!a.policy) throw Error();
  a.policy.expiresAt = new Date(clock).toISOString();
  expect(sourceState(o, a, clock)).toBe("Expired");
  expect(sourceState(o, a, clock - 1)).toBe("Approved");
  expect(sourceState(o, a, clock - 15 * day)).toBe("Scheduled");
  expect(readiness(o, clock).blockers.join()).toMatch(/Expired/);
});
it("checks linked context, subject, access and applicability", () => {
  const o = scenario(),
    p = o.packets[0],
    a = o.contexts[0];
  if (!a.policy) throw Error();
  p.owner = "Another person";
  expect(contextBlockers(o, clock).join()).toMatch(/access/);
  grant(p, a.id, " ", "Maya");
  expect(contextBlockers(o, clock).join()).toMatch(/applicability/);
  grant(p, a.id, "Research only", "Maya");
  a.policy.distribution = "Human only";
  expect(previewPackage(o, p, clock).json).toEqual("");
  grant(o.packets[2], a.id, "Create test cases", "Maya");
  expect(previewPackage(o, o.packets[2], clock).issues).toHaveLength(0);
  a.policy.distribution = "Restricted";
  expect(previewPackage(o, o.packets[2], clock).json).toEqual("");
  detach(p, a.id);
  expect(inspect(o, p, clock).issues).toContain("Missing required context");
});
it("guards both formats and omits managed sources from earlier exports", () => {
  const o = scenario(),
    p = o.packets[0],
    a = o.contexts[0];
  for (const value of [
    "Bearer example-test",
    "password=fiction",
    "https://user:password@example.invalid",
    "token: hidden",
    "api_key=fiction",
  ]) {
    expect(credential(value)).toBe(true);
    a.reference = value;
    expect(previewPackage(o, p, clock).markdown).toBe("");
  }
  for (const text of [packet(o, p), JSON.stringify(portable(o)), bundle(o)])
    expect(text).not.toMatch(
      /api_key=fiction|Internal workshop|Internal reviewer/,
    );
  a.reference = "https://example.invalid/data?q=test";
  expect(previewPackage(o, p, clock).json).toBe("");
});
it("requires review of the latest projection, archives it without changing measurements", () => {
  const o = scenario(),
    p = o.packets[0],
    view = previewPackage(o, p, clock);
  expect(() => reviewed(o, p, view.json, "Sam", false, clock)).toThrow();
  expect(() => reviewed(o, p, view.json, "", true, clock)).toThrow();
  expect(() =>
    reviewed(o, p, view.json, "Sam", true, clock + 100 * day),
  ).toThrow();
  const saved = reviewed(o, p, view.json, "Sam", true, clock);
  expect(measure(saved, clock)).toEqual(measure(o, clock));
  expect(saved.decisions).toEqual(o.decisions);
  expect(saved.packages[0].payload).toBe(view.json);
  expect(practice(saved).packages).toBeUndefined();
});
it("rejects broken grants, version lineage, cross-outcome links and schema downgrade", () => {
  for (const bad of ["parent", "type", "grant", "schema"]) {
    const o = scenario(),
      a = o.contexts[0];
    if (!a.policy || !o.packets[0].grants) throw Error();
    if (bad === "parent") a.policy.previous = a.id;
    if (bad === "type") a.outcomeId = crypto.randomUUID();
    if (bad === "grant") o.packets[0].grants[0].sourceId = o.contexts[1].id;
    if (bad === "schema") delete o.edges;
    expect(() =>
      restore(
        JSON.stringify({ schema: bad === "schema" ? 1 : 2, outcomes: [o] }),
      ),
    ).toThrow();
  }
});
it("supersedes immutable versions, reopens work, preserves the reviewed artifact and prior authorization", () => {
  const initial = scenario();
  for (const x of [
    initial,
    ...initial.contexts,
    ...initial.specs,
    ...initial.packets,
    ...(initial.edges ?? []),
  ])
    x.type = "Live";
  for (const i of [1, 2])
    decide(
      initial,
      {
        ...link(initial),
        checkpoint: gates[i],
        decision: "Proceed",
        approver: "Sam",
        date: new Date(clock).toISOString(),
        scope: "Pilot",
        risk: "Test",
        evidence: "Record",
        rationale: "Ready",
        revision: 1,
        recovery: "Roll back",
      },
      "Open",
      clock,
    );
  const p = initial.packets[0],
    view = previewPackage(initial, p, clock);
  const o = reviewed(initial, p, view.json, "Sam", true, clock);
  const edited = structuredClone(o),
    a = edited.contexts[0],
    n = version(edited, a);
  n.version = "2";
  n.policy.effectiveAt = new Date(clock).toISOString();
  n.policy.approver = "Maya";
  n.policy.distribution = "Assigned roles";
  n.content.rule = "Only ready inventory";
  edited.contexts.push(n);
  expect(revision(o, edited).affected).toEqual([]);
  approve(edited, n, clock);
  expect(sourceState(edited, a, clock)).toBe("Superseded");
  expect(drift(edited, 2)).toMatch(/context/);
  const { next, affected: renew } = revision(o, edited);
  expect(renew).toEqual(["Authorize work"]);
  expect(hasApproval(next)).toBe(true);
  expect(next.packages?.[0].payload).toBe(view.json);
  expect(
    next.history.at(-2)?.archive?.decisions[1].invalidated,
  ).toBeUndefined();
  expect(
    restore(JSON.stringify({ schema: 2, outcomes: [next] })).outcomes[0],
  ).toEqual(next);
  expect(() =>
    decide(next, { ...initial.decisions[1], ...link(next) }, "Open", clock),
  ).toThrow(/Superseded/);
  const another = practice(next);
  another.type = "Live";
  expect(affected([next, another], next, a).length).toBe(2);
});
it("requires all specified topics and reconfirmation after changes in assignment scope", () => {
  const o = scenario(),
    p = o.packets[0];
  p.requiredTopics = [" ELIGIBILITY ", "Ranking"];
  expect(previewPackage(o, p, clock).issues).toEqual([
    "Missing required topic · ranking",
  ]);
  grant(p, o.contexts[1].id, "Check ranking", "Director");
  expect(previewPackage(o, p, clock).issues).toEqual([]);
  p.scope = "Broader pilot";
  expect(previewPackage(o, p, clock).json).toBe("");
});
