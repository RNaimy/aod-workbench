# AOD Workbench

**Did an AI-assisted project deliver the business result you approved?**

A fictional support team delivered its change in four days. Resolution time improved to 8.5 hours against a nine-hour target. Customer satisfaction fell to 84%, below the agreed 88% minimum. On day 18 the team recorded **Not Achieved**. Technical delivery and the final business decision are both visible.

AOD Workbench is a free, local-first application for product, operations and AI leaders. It teaches **Agentic Outcome Development (AOD)**, the Strategic AI Leader methodology developed by Richard Naimy. Define a measurable outcome, plan bounded work, review independent evidence and decide what to change next. No account, API key, paid AI service or remote database is required.

## Download V2.1.0

[Download the browser app](https://raw.githubusercontent.com/RNaimy/aod-workbench/v2.1.0/releases/v2.1.0/AOD-Workbench-2.1.0-app.zip) · [Examples, guides and checksums](https://github.com/RNaimy/aod-workbench/releases/tag/v2.1.0)

Extract the ZIP and open AOD.html. Choose Dashboard → Fictional briefing to explore the support case. See START-HERE.txt for local browser restrictions.

## What changed in V2.1

Open **Independent Validation → Delivery evidence**. Record independent and submitted test results separately, enter active minutes and costs, and see which inputs are missing. The Governance Center reuses the same summary. Enter token totals with their source and label any differences in the comparison conditions. These optional records do not grant approval or establish a business result.

**Upgrading from V2.0.0?** Export your old JSON backup first. Keep that original for rollback. Use Data to restore it in the new app if your browser profile, file path or origin changes. Restore replaces the current workspace. V2.1 reads both existing backup formats. Older versions can reject records containing V2.1 evidence.

[Worked example and calculation rules](docs/measurement.md#delivery-evidence) · [Previous release](https://github.com/RNaimy/aod-workbench/releases/tag/v2.0.0)

## Run from source

Use Node.js 24.22.3 and npm from the project directory.

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. The application needs no network service after its static files load. Use a current browser with IndexedDB enabled.

## Five-minute tour

1. Open **Dashboard → Fictional briefing** in a fresh browser profile. If asked, upgrade the empty workspace. With existing work, back it up before upgrading. Select **Create fictional portfolio** once. It adds six Practice records.
2. Inspect **Speed without quality loss**. Compare the two thresholds and follow the link to the evidence and human decision. An approved disposition can be a miss or a stop.
3. Open **Evaluations**. All five implementation reviews recorded a pass. Four retain independent support. A permission change reopened work authorization. Four of six mandatory requirements have coverage.
4. Open **Learning** and follow the approved freshness lesson into a later pilot. Then open **Report** and inspect the Markdown, JSON or CSV for the selected cohort.
5. Return to **Dashboard** from the main navigation. It defaults to Live. Fictional cases stay outside Live reporting.

These cases use dates in October through December 2026. The app checks the browser clock. Future dates do not qualify for elapsed measures. The example results above assume December 30, 2026 or later. Ages change with time.

For a guided introduction, choose **Learn AOD**. For a short exercise, open **Practice AOD** and change the completion guardrail actual to 74. The unsupported achievement loses its TVO. To begin your own work, use **New outcome** and save a draft.

## From proposal to decision

| Stage | Question |
|---|---|
| Outcome contract | What baseline, target and guardrail will the owner approve? |
| Context engineering | Which current and authorized sources govern each assignment? |
| Work specification | Which mandatory requirements and edge cases must pass? |
| Agent orchestration | Who may do what, using which tools and handoffs? |
| Independent validation | What happened, who checked it and what evidence supports the result? |
| Human governance | Who can approve, block, escalate or stop the work? |
| Continuous learning | Which verified lesson was applied, and where can it be checked again? |

The Architect offers editable, deterministic suggestions. The Builder plans human and AI assignments. The Context Studio prepares reviewed handoffs. The Governance and Evaluation Center connects requirements to human decisions. The Executive Dashboard shows comparable outcomes and follow-up actions. No agent runs and no permissions are granted.

**Time to Validated Outcome (TVO)** is a proposed measure in the AOD methodology. It tracks elapsed time from contract approval to independently verified business achievement. In the fictional marketplace cohort the two valid intervals are 16 and 17 days. Median TVO is 16.5 days and nearest-rank P90 is 17 days. Two observations are insufficient for forecasting. Failed, inconclusive and stopped outcomes contribute no TVO.

[Methodology and governance exceptions](docs/methodology.md) · [Measurement definitions](docs/measurement.md)

## Privacy and recovery

Records stay in IndexedDB for this browser profile and origin. Storage is unencrypted and may be cleared. Save edits before navigating. Use **Data → Export JSON backup** before a reset, migration, import or change of browser or address. Protect that file. A full backup includes all workspaces and history. Import replaces the workspace. Try recovery in a separate empty profile first.

Avoid secrets and personal or customer data. Review every export before sharing. The app does not fetch referenced documents or send prompts. It cannot authenticate a reviewer, enforce organizational access, or make local history tamper-proof. Practice permits hypothetical changes. Only Live applies the full decision workflow.

## Development and checks

React and TypeScript render a static Vite app with hash navigation. The seven stages and five tools share one outcome UUID. [Domain rules](src/domain.ts), [decisions](src/workflow.ts) and [portfolio calculations](src/portfolio.ts) operate on typed records. [Storage](src/store.ts) validates imports and maintains schema compatibility. The structured workspace format is separate from the app version.

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm audit --audit-level=high
```

The static output is in `dist/`. Set `VITE_BASE` when building for a subpath. Preserve third-party notices with distributed builds. Browser tests include keyboard use, responsive layouts, automated accessibility checks, backup restoration and negative decision scenarios. Automated checks cannot establish native assistive technology usability.

For a reproducible issue, provide browser version, fictional inputs, steps, expected result and actual result. Avoid posting private backups or credentials.

## Strategic AI Leader portfolio

The [SAL Search Visibility Workbench](https://github.com/RNaimy/strategicai-visibility-loop-etl) helps teams prioritize pages using search, crawl and analytics data. Bring a proposed change into AOD Workbench to define a target, protect a quality measure and review the result.

[Strategic AI Leader](https://www.strategicaileader.com/) · [Fictional support pilot graphic](assets/social-preview.png)

## Project and rights

Richard Naimy directed the teaching cases and product decisions for Strategic AI Leader. Development and verification were AI-assisted. All teaching cases are fictional.

Original code uses [MIT](LICENSE). Original documentation and fictional teaching content use [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Brand assets and media remain separately reserved. See [rights and attribution](RIGHTS.md) and [third-party notices](THIRD-PARTY.txt).
