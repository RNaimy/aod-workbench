import { link, snapshot } from "./domain";
import { demo } from "./examples";
import { practice } from "./store";
import { teaching } from "./governanceExample";
import { studioExample } from "./contextExample";

// New Practice UUIDs keep each briefing separate from prior work.
export function briefing() {
  const [success, miss, uncertain, stop] = [0, 1, 2, 3].map((i) =>
    practice(demo(i)),
  );
  const change = teaching(4);
  const later = studioExample(0, Date.parse("2026-11-03T00:00Z"));
  const lesson = success.lessons[0];
  lesson.later = later.id;
  lesson.recurrence = "Recheck listing age in the November pilot.";
  miss.lessons[0].applied = "";
  const date = (day: number) => new Date(Date.UTC(2026, 10, day)).toISOString();
  Object.assign(later, {
    title: "Inventory freshness pilot",
    approvedAt: date(3),
    approvedRevision: 1,
    technicalDeliveryAt: date(6),
    resolvedAt: date(19),
    actual: 7.6,
    disposition: "Achieved",
    checkpoint: "Resolve outcome",
    evidenceVerified: true,
  });
  later.guards[0].actual = 77;
  const source = later.contexts[0];
  source.version = lesson.applied;
  source.reference = "Lesson " + lesson.id;
  if (source.content) source.content.rule += " " + lesson.change;
  later.validations = success.validations.map((v, i) => ({
    ...v,
    ...link(later),
    specIds: [later.specs[0].id],
    date: date(i ? 19 : 6),
    actual: i
      ? "Session median 7.6 minutes, completion 77%."
      : "Stale and unavailable listings excluded.",
    evidence: i ? "November session review" : "November fixture report",
  }));
  later.decisions = success.decisions.map((d, i) => ({
    ...d,
    ...link(later),
    date: date(i < 2 ? 3 : i < 4 ? 6 : 19),
    evidence:
      i < 2
        ? "November pilot manifest"
        : later.validations[i === 4 ? 1 : 0].evidence,
    rationale:
      i === 4
        ? "Independent two-week check confirmed both thresholds."
        : d.rationale,
  }));
  snapshot(later, "November pilot review");
  return [success, miss, uncertain, stop, change, later];
}
