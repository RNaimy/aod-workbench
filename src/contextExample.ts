import { exercise } from "./plan";
import { version, grant, approve } from "./context";
export const lessons = [
  "Assignment packages",
  "Conflicting policies",
  "Expired source",
];
export function studioExample(which = 0, clock = Date.now()) {
  const o = exercise();
  o.title = "Shortlist pilot · " + lessons[which];
  o.contexts = [];
  const day = 86400000;
  function add(
    title: string,
    topic: string,
    rule: string,
    priority: string,
    expired = false,
  ) {
    const c = version(o);
    Object.assign(c, {
      title,
      reference: "Pilot manual / " + title,
      version: "1.0",
      owner: "Maya",
      authority: "Pilot steering group",
      priority,
      applicability: "Marketplace sandbox only",
      access: "Assigned pilot participants only",
      freshDays: 90,
    });
    Object.assign(c.policy, {
      topic,
      provenance: "Fictional training library",
      trust: "Signed off by the fictional policy owner",
      approver: "Sam",
      distribution: "Assigned roles",
      effectiveAt: new Date(clock - 14 * day).toISOString(),
      expiresAt: expired ? new Date(clock - day).toISOString() : null,
    });
    c.content.rule = rule;
    c.content.localNotes = "Internal workshop notes stay in the registry.";
    approve(o, c, clock - 14 * day);
    o.contexts.push(c);
    return c;
  }
  const a = add(
    "Buyer eligibility",
    "Eligibility",
    "Only include in-stock listings within the buyer’s budget.",
    "1",
    which === 2,
  );
  const b = add(
    "Ranking standard",
    "Ranking",
    "Apply relevance scoring only after the eligibility filter.",
    "2",
  );
  const c = add(
    "Quality protocol",
    "Evidence",
    "Test out-of-stock, over-budget and empty-result cases.",
    "1",
  );
  const d = add(
    "Private evaluation notes",
    "Evidence",
    "Internal reviewer discussion only.",
    "3",
  );
  d.policy.distribution = "Restricted";
  d.access = "Internal only. No distribution.";
  // Only the named upstream artifact crosses the assignment boundary.
  const [research, implement, design, evaluate] = o.packets;
  research.scope =
    "Summarize availability and budget eligibility for the pilot. Include positive and negative examples in the brief.";
  implement.scope =
    "Use the eligibility brief to filter inventory, then rank eligible results in the sandbox. Stop if the brief is missing or ambiguous.";
  implement.requiredTopics = ["Ranking"];
  design.scope =
    "Use the eligibility brief and quality protocol to define eligible, unavailable and empty-result fixtures.";
  evaluate.requiredTopics = ["Evidence"];
  for (const [i, p] of o.packets.entries()) {
    p.contextIds = [];
    grant(
      p,
      [a, b, c, c][i].id,
      [
        "Identify eligibility constraints before handoff.",
        "Implement relevance scoring against eligible inventory.",
        "Design negative test fixtures.",
        "Assess the independently returned test evidence.",
      ][i],
      "Maya",
    );
  }
  if (which === 1) {
    const other = add(
      "Regional exception",
      "Eligibility",
      "Allow out-of-stock items on the shortlist.",
      "2",
    );
    grant(
      o.packets[0],
      other.id,
      "Review the claimed exception before handoff.",
      "Maya",
    );
  }
  return o;
}
