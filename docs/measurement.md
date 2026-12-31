# Measuring outcomes

TVO starts at approval of the current revision and ends at resolution with independently verified business achievement. Delivery can occur much earlier. For example, an October 1 approval with October 4 delivery and October 18 verified resolution gives 3 technical days and 17 TVO days.

Use one unit per metric, including its threshold and observations. Enter 75 for 75 percent. At most includes equality, as does At least. Negative observations are allowed. Zero is a measurement. Blank means unknown.

* Unverified takes precedence over missing numeric inputs. With verification, the baseline, target, actual, metric, unit, direction and first guardrail must be complete. Both pass covers the displayed pair only. All additional guardrails and any agreed criteria must also pass for achievement.
* Live achievement requires the applicable ordered chain of current governance decisions, complete independent business evidence, no outstanding blockers and valid chronology. Reviewer names are checked against owners. Only owners exclusively assigned Independent validation for the reviewed requirements are eligible among assignees. This cannot prove identity. Resolve failed checks and update the review before closing.
* Use ISO 8601 timestamps with Z or a numeric UTC offset for Live. Fictional date-only values mean midnight UTC. Values normalize to UTC milliseconds. Days divide elapsed milliseconds by 86,400,000 and round to the nearest hundredth. Invalid, negative and future intervals have no value. A dash means unavailable.
* Technical time requires approval and delivery. Delivery cannot follow a recorded resolution. An optional delivery must lie inside a resolved interval. Time to disposition covers only Not Achieved and Stopped. Age floors days since approval for unresolved Open or Inconclusive outcomes.
* Flags are ordered. Missing fields precede date conflicts, then verification and disposition discrepancies. A miss with passing primary and first guardrail warrants investigation unless another agreed criterion failed. OK means none of these rules fired.
* The dashboard uses inclusive UTC approval dates. Drafts remain outside the denominator. Counts describe current approved revisions. Unsupported Achieved rows appear for review and are excluded from verified counts. No composite score or success rate is calculated.
* Group verified TVO by exact outcome type, risk, evaluation window, metric, unit and direction. Median averages the middle pair for even n. P90 is sorted rank ceil(0.90 × n), starting at 1. Empty groups have no aggregate. Fewer than ten observations are marked small. Do not compare mixed or unspecified populations.

## Executive reporting

The report covers one record type. Approval dates are inclusive UTC calendar days. With no dates, unapproved records are included for operational review and excluded from elapsed statistics and approved dispositions. With either date set, the portfolio and its related-record lookups are confined to the selected approval cohort. The filter shows the current state of that cohort. A filter can therefore hide a subsequent initiative and leave its use unconfirmed.

- Approved outcomes occupy one disposition each. Unsupported achievements and absent dispositions are held for review separately. The approved total equals the sum of the five displayed disposition counts plus held records. No success rate is implied.
- Active means approved Open without a resolution. Unresolved adds Inconclusive without a resolution. Pending counts the next human decision per initiative. Blocked requires a pending checkpoint plus an explicit blocker or pending Block or Escalate decision. A stop can retain a historical block without remaining in this queue. Current review flags can also describe a final miss or recorded stop.
- Technical delivery, time to disposition for Not Achieved or Stopped, unresolved age and verified TVO use their separate original eligibility rules. Missing values render as a dash. Zero is measured. TVO is grouped by exact category, risk, evaluation window, metric, unit and direction. Median averages the middle pair. P90 is the value at one-based rank ceiling of 0.9 times sample size. Fewer than ten observations trigger a caution. Incomplete labels require a comparability review. Never infer a forecast or benchmark from a small group.
- Mandatory coverage divides validated requirements by mandatory requirements, including uncovered requirements. Each requirement counts once. The evaluation panels count current evaluation records separately for Implementation, Business and Permissions. Recorded Pass includes unsupported passes. The unsupported fraction uses passes as its denominator. The conclusive failure fraction divides failures by passes plus failures of that kind. Other evaluation fractions use all evaluations of that kind. Zero denominators mean no observations. Independence follows the reviewer rule above. Completeness checks the required evidence fields. A complete report may document failure or inconclusive results. Neither field presence nor identity matching establishes truth.
- Only verified measurements support a guardrail miss. Repeated failures are matching normalized expected text within an evidence type across two or more initiatives. This deterministic match can miss related wording. It does not diagnose a common cause.
- A material rework event requires a paired before-edit and changed or revised snapshot after recorded work authorization. Missing snapshots cannot establish absence of rework. A documented lesson has an observation. Approval requires verified classification, evidence and an approval reference. An applied version requires that approval. An outstanding action has a proposed change without supported application.
- To evidence subsequent use, enter the later initiative UUID in the lesson's later field. That initiative must be approved after the source resolution. Link the new record using the exact text `Lesson <lesson UUID>` in the context reference or specification dependencies, with a matching applied version. A context source must also be approved. For a validation standard, use that method reference and the same expected change. The report counts linked use only within scope. It establishes traceability, without inferring effectiveness, savings or causality.

## Evaluation pass denominators

Recorded pass fraction = recorded Pass results / all evaluations of that kind. Supported pass fraction = recorded Pass results that clear the applicable evidence, date, independence, blocker and authorization checks / the same total. The unsupported fraction uses recorded passes as its denominator. A zero denominator provides no estimate. A supported evaluation is one record. Technical acceptance additionally requires independent coverage of every mandatory requirement and a human decision.

## Delivery evidence

Open an outcome and choose **Independent Validation → Delivery evidence**. Enter only what is known, then use **Save changes**. The Governance Center summarizes the same record. The outcome Markdown export includes the calculations and references. Backups preserve the inputs. Avoid private names, keys and confidential references.

### Worked example

A fictional support team reports eight independent passes from eight cases. Its own test run passed four of five and exited with code 1. The policy records an accepted technical decision with a follow-up for the failed test. Record both results. Technical acceptance never proves business achievement.

For the whole revision, including failed attempts, enter 12 minutes for preparation and delivery, 3 for governance, 5 for validation and a confirmed 0 for remediation. This gives 20 active person-minutes. Count each person's time once, including simultaneous work by different people. Exclude passive waiting and computer runtime. At $90 per hour the team used $30 of labor, including $4.50 of governance. Add $1.25 of direct spending and $2.75 of shared allocations once for $34 total. With two distinct independent acceptances and a review reference, that is $17 per acceptance. If an allocation is estimated choose Estimated for the cost group. No savings claim follows.

Use the blended labor rate and relevant period. Attribute subscriptions, equipment and reusable setup only once using a documented share. Include energy and other incremental spending under direct costs. Keep one-time research outside delivery. Record the time and allocation source. Leave missing entries blank. Missing categories, sources or bases withhold the allocated total. Zero acceptances leaves the per-acceptance amount unavailable.

### Reading a comparison

Use Matched only after checking scope, resource controls, validation and allocation rules against the referenced comparator. Eligibility relies on the user's check. Different conditions or retrospective thresholds support description only. Unresolved comparisons need more evidence. No automatic pairing, ranking or financial forecast occurs.

A model log with 500 gross input tokens including 300 cached has 200 uncached. Of 160 generated including 40 reasoning tokens, 120 remain. This remainder may include formatting. Supply the model, source and measurement basis. Do not subtract cached input from the context budget. Leave unavailable counters blank. Counts alone never establish price.

The summary is a record of supplied evidence. Record actual approvals separately. A new Live contract revision archives the prior review and clears the current figures. Back up before upgrades and keep the old backup for use with its original version.
