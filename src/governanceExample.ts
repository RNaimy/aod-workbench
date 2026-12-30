import { demo } from "./examples";
import { parse, practice } from "./store";
import { revise } from "./workflow";
import { evaluation } from "./governance";
import { snapshot } from "./domain";
export const cases = [
  "Independent pass",
  "Missing evidence",
  "Guardrail miss",
  "Inconclusive review",
  "Permission change",
  "Stopped initiative",
];
export function teaching(i: number) {
  const o = parse({ schema: 1, outcomes: [demo([0, 0, 1, 2, 0, 3][i])] })
    .outcomes[0];
  o.history = [];
  o.title = cases[i] + " · " + o.title;
  if ([0, 1, 4].includes(i)) {
    o.decisions.length = i === 4 ? 4 : 2;
    o.checkpoint = i === 4 ? "Authorize release" : "Authorize work";
    o.disposition = "Open";
    o.resolvedAt = null;
    o.actual = null;
    o.guards[0].actual = null;
    o.evidenceVerified = false;
    o.technicalDeliveryAt = null;
    o.lessons = [];
    const v = evaluation(o, o.validations[0]);
    Object.assign(v.evaluation, {
      mode: "Deterministic test",
      inputs:
        "Available $80 and unavailable $70 offers under a $100 limit, plus an empty search.",
      reference:
        "Only the $80 offer qualifies. Empty results offer a wider search.",
      rubric:
        "Reject every unavailable offer. Show recovery on an empty result.",
      limitations: "Pilot fixtures only. No live behavior measured.",
    });
    if (i === 1) v.evidence = "";
    o.validations = [v];
  }
  snapshot(o, "Fictional review");
  if (i === 4) {
    // Exercise the Live invalidation path in memory, then isolate the result as Practice.
    const before = structuredClone(o);
    o.type = "Live";
    o.packets[1].allowed = "Sandbox writes and synthetic fixture import";
    revise(before, o);
  }
  return practice(o);
}
