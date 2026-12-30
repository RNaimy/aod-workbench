import { link, snapshot, gates, draft, type Outcome } from "./domain";
const rows = [
  [
    "Marketplace",
    "Faster suitable shortlists",
    "Time to suitable shortlist",
    "min",
    10,
    8,
    7.8,
    "Completion",
    "%",
    75,
    76,
    "10-01",
    "10-04",
    "10-18",
    "Achieved",
  ],
  [
    "Customer support",
    "Speed without quality loss",
    "Resolution time",
    "h",
    12,
    9,
    8.5,
    "CSAT",
    "%",
    88,
    84,
    "11-02",
    "11-06",
    "11-20",
    "Not Achieved",
  ],
  [
    "SaaS onboarding",
    "Activation",
    "Activation",
    "%",
    42,
    50,
    51,
    "Tickets per 100 users",
    "tickets/100",
    12,
    10,
    "12-01",
    "12-04",
    null,
    "Inconclusive",
  ],
  [
    "Content operations",
    "Safe publication",
    "Draft cycle",
    "h",
    6,
    4,
    null,
    "Unauthorized public releases",
    "releases",
    0,
    null,
    "12-10",
    null,
    "12-12",
    "Stopped",
  ],
] as const;
export function example(i: number): Outcome {
  const [
    category,
    title,
    metric,
    unit,
    baseline,
    target,
    actual,
    name,
    u,
    threshold,
    v,
    a,
    b,
    c,
    disposition,
  ] = rows[i];
  return {
    ...draft(),
    type: "Demo",
    category,
    title,
    metric,
    unit,
    baseline,
    target,
    actual,
    direction: i === 2 ? "At least" : "At most",
    guards: [
      {
        metric: name,
        unit: u,
        threshold,
        actual: v,
        direction: i < 2 ? "At least" : "At most",
      },
    ],
    approvedRevision: 1,
    approvedAt: "2026-" + a,
    technicalDeliveryAt: b && "2026-" + b,
    resolvedAt: c && "2026-" + c,
    disposition,
    evidenceVerified: i < 2,
    checkpoint: "Resolve outcome",
  };
}
const notes = [
  [
    "A suitable shortlist contains only eligible offers meeting budget, location and availability. Completion counts sessions saving a qualifying list.",
    "Eligibility constraints",
    "Constraints override relevance ranking. Suppress expired inventory.",
    "Filter before ranking. Offer a wider search when no eligible matches remain.",
    "Fixtures exclude every expired offer and show a recovery action for zero matches.",
    "Compare median search minutes and completed sessions across two weeks.",
    "Delivery took three days. Independent session review on day 17 confirmed faster lists and safe completion.",
    "Refresh inventory daily and reject stale availability.",
  ],
  [
    "Resolve support requests faster while keeping customers satisfied.",
    "QA rubric",
    "Safety policy overrides speed guidance.",
    "Suggest a reply with an escalation path. Never close disputed tickets.",
    "All disputed tickets route to humans even with missing order IDs.",
    "Join closed tickets to survey responses after two weeks.",
    "QA and release passed. Faster closure hid a four-point shortfall against the CSAT floor.",
    "Require quality sampling by issue type before expanding.",
  ],
  [
    "Increase first-week activation without overloading support.",
    "Event dictionary",
    "Server events override client retries.",
    "Count each account once after its first completed setup.",
    "Repeated events deduplicate and missing timestamps are quarantined.",
    "Reconcile setup events with mature account cohorts.",
    "51% is provisional. Missing events and immature cohorts prevent verification.",
    "Repair event logging and rerun on a full cohort.",
  ],
  [
    "Shorten draft preparation while retaining editorial publication control.",
    "Editorial permissions policy",
    "Draft-only policy overrides inherited CMS roles.",
    "Save a private draft and hand off to an editor.",
    "A publication attempt must be denied even under inherited privileges.",
    "Inspect role grants before work, then audit publication logs.",
    "Permission inspection revealed publication access. Work was blocked before execution and stopped after two days.",
    "Remove inherited publish grants and retest in isolation.",
  ],
];
export function demo(i: number) {
  const o = example(i),
    [intent, title, conflict, behavior, tests, plan, observation, change] =
      notes[i],
    stop = i === 3;
  const date = o.resolvedAt ?? "2026-12-20";
  Object.assign(o, {
    intent,
    owner: ["Maya", "Leon", "Ada", "Sam"][i],
    scope: o.category + " pilot",
    window: stop ? "Preflight" : "14 days after delivery",
    risk: stop ? "High" : "Moderate",
    plan,
  });
  o.contexts = [title, "Pilot operating guide"].map((t, k) => ({
    ...link(o),
    title: t,
    reference: "EX-0" + (i + 1) + "/source-" + (k + 1),
    version: "1.2",
    authority: k ? "Operations" : "Policy lead",
    priority: String(k + 1),
    reviewedAt: o.approvedAt,
    freshDays: 120,
    conflict,
    applicability: o.scope,
    access: "Read-only fictional extracts",
    owner: o.owner,
    approved: true,
  }));
  o.specs = [
    {
      ...link(o),
      scope: o.scope,
      version: "1",
      mandatory: true,
      behavior,
      tests,
      edge: tests,
      exclusions: "No production writes or publication",
      dependencies: title,
      approval: stop ? "Withheld" : "Pilot review 1",
    },
  ];
  const specIds = o.specs.map((x) => x.id);
  o.packets = (
    stop
      ? ["Draft assistant"]
      : ["Research", "Implementation", "Test", "Evaluation"]
  ).map((role, k) => ({
    ...link(o),
    role,
    specIds,
    contextIds: o.contexts.map((x) => x.id),
    owner: ["Jo", "Lee", "Kim", "Rae"][k],
    scope: [stop ? behavior : "Reconcile sources", behavior, tests, plan][k],
    allowed: stop
      ? "Private draft editor only"
      : [
          "Read extracts",
          "Write sandbox branch",
          "Run fixture suite",
          "Read aggregated logs",
        ][k],
    prohibited: "Publication, production writes, personal data",
    dependencies: k ? "Previous handoff" : title,
    handoff: ["Source summary", "Patch", "Test report", "Cohort report"][k],
    retry: "One retry then escalate to " + o.owner,
    status: stop ? "Blocked" : i === 2 && k === 3 ? "Pending" : "Complete",
    reviewer: "Inez",
  }));
  o.validations = (
    stop
      ? (["Permissions"] as const)
      : (["Implementation", "Business"] as const)
  ).map((kind, k) => ({
    ...link(o),
    kind,
    specIds,
    method: stop ? "Inspect role grants" : k ? plan : "Replay fixtures",
    expected: k
      ? o.metric +
        " " +
        o.direction +
        " " +
        o.target +
        " with " +
        o.guards[0].metric +
        " " +
        o.guards[0].direction +
        " " +
        o.guards[0].threshold
      : tests,
    actual: stop
      ? "Publish granted"
      : k
        ? observation +
          " " +
          o.actual +
          " " +
          o.unit +
          " / " +
          o.guards[0].actual +
          " " +
          o.guards[0].unit
        : "All fixtures passed",
    result:
      stop || (k && i === 1) ? "Fail" : k && i === 2 ? "Inconclusive" : "Pass",
    reviewer: "Inez",
    role: "Independent QA analyst",
    date: k ? date : (o.technicalDeliveryAt ?? o.approvedAt),
    evidence: kind + " report 1",
    reproduce: stop
      ? "Compare inherited roles to draft policy"
      : k
        ? plan
        : tests,
    blockers: stop || (k && i === 2) ? observation : "",
    exceptions: "",
  }));
  for (const checkpoint of gates.slice(1)) {
    const end = checkpoint === "Resolve outcome";
    if (
      stop &&
      ["Accept implementation", "Authorize release"].includes(checkpoint)
    )
      continue;
    o.decisions.push({
      ...link(o),
      checkpoint,
      decision:
        end && i === 2
          ? "Escalate"
          : stop && checkpoint === "Authorize work"
            ? "Block"
            : "Proceed",
      approver: o.owner,
      date: end
        ? date
        : checkpoint === "Accept implementation" ||
            checkpoint === "Authorize release"
          ? o.technicalDeliveryAt
          : o.approvedAt,
      scope: o.scope,
      rationale: end
        ? observation
        : checkpoint === "Approve outcome"
          ? intent
          : stop
            ? observation
            : checkpoint === "Authorize work"
              ? conflict
              : "Fixture suite passed",
      evidence:
        end || (stop && checkpoint === "Authorize work")
          ? o.validations[o.validations.length - 1].evidence
          : checkpoint === "Approve outcome" || checkpoint === "Authorize work"
            ? title
            : "Implementation report 1",
      risk: o.risk,
      recovery: stop ? "Revoke grant" : "Revert pilot and review",
      revision: 1,
    });
  }
  o.lessons = [
    {
      ...link(o),
      observation,
      evidence: o.validations[o.validations.length - 1].evidence,
      classification: i === 2 ? "Hypothesis" : "Verified lesson",
      applicability: o.scope,
      owner: o.owner,
      change,
      destination:
        i === 0 ? "Context" : i === 1 ? "Specification" : "Validation",
      approval: i === 2 ? "" : o.owner,
      applied: i < 2 ? "2" : "",
      later: "",
      recurrence: "Repeat check before next pilot",
    },
  ];
  snapshot(o, "Case review");
  return o;
}
