import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import { studioExample, lessons } from "../src/contextExample";
import { parse } from "../src/store";
import { gates, link } from "../src/domain";
import { decide } from "../src/workflow";
const clock = Date.parse("2026-12-30T12:00:00Z");
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const click = (p: Page, name: string) => button(p, name).click();
const field = (p: Page, name: string) => p.getByLabel(name, { exact: true });
const root = "captures/";
async function capture(p: Page, name: string) {
  if (!process.env.STUDIO_CAPTURE) return;
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.screenshot({ fullPage: true, path: root + name + ".png" });
}
async function check(p: Page, width: number) {
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(width);
  const a = await new AxeBuilder({ page: p })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(a.violations.map((v) => [v.id, v.nodes[0].target])).toEqual([]);
}
async function start(p: Page, lesson = 0) {
  await p.clock.setFixedTime(new Date(clock));
  await p.goto("/");
  await p.getByText("Context Studio →").click();
  p.once("dialog", (d) => d.accept());
  await click(p, "Upgrade workspace");
  await click(p, lessons[lesson]);
  await expect(button(p, "Registry")).toBeVisible();
}
async function release(p: Page, file: string, format = "JSON") {
  const btn = button(p, "Export " + format);
  await expect(btn).toBeDisabled();
  await field(p, "Package reviewer").fill("Fictional reviewer");
  await expect(btn).toBeDisabled();
  await p.getByRole("checkbox", { name: /I reviewed/ }).check();
  const pending = p.waitForEvent("download");
  await btn.click();
  const download = await pending;
  if (process.env.STUDIO_CAPTURE) await download.saveAs(root + file);
  await expect(btn).toBeDisabled();
  return readFile(await download.path(), "utf8");
}
for (const width of [375, 768, 1440])
  test(
    "assignment context keyboard, access, release and axe " + width,
    async ({ page: p }) => {
      await p.setViewportSize({ width, height: 940 });
      await p.emulateMedia({ reducedMotion: "reduce" });
      await start(p);
      await capture(p, "studio-" + width);
      await check(p, width);
      await expect(p.locator("#mapping-source")).not.toContainText(
        "Private evaluation notes",
      );
      await button(p, "Inspect package").press("Enter");
      await expect(field(p, "Exact JSON package")).toBeVisible();
      await check(p, width);
      if (width !== 1440) return;
      await capture(p, "preview");
      const research = await release(p, "research.json");
      const markdown = await release(p, "research.md", "Markdown");
      expect(markdown).toContain("Buyer eligibility");
      await p.locator(".pick").filter({ hasText: "Implementation" }).click();
      const implementation = await release(p, "implementation.json");
      expect(JSON.parse(implementation).assignment.incomingHandoffs).toEqual([
        {
          from: JSON.parse(research).assignment.id,
          artifact: "Eligibility brief",
        },
      ]);
      expect(implementation).not.toContain("Buyer eligibility");
      expect(research).not.toContain("Ranking standard");
      await click(p, "History");
      await expect(p.locator("summary")).toHaveCount(1);
      await p.reload();
      await click(p, "History");
      await expect(p.locator("summary")).toHaveCount(2);
      await click(p, "Registry");
      await check(p, width);
      await capture(p, "registry");
    },
  );
test("conflict requires human resolution, preserved on reload", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 1440, height: 940 });
  await start(p, 1);
  await expect(button(p, "Inspect package")).toBeDisabled();
  await click(p, "Review package");
  await expect(p.getByText("Export blocked")).toBeVisible();
  await click(p, "Assignments");
  await capture(p, "conflict");
  await check(p, 1440);
  await p.getByRole("radio").first().check();
  await expect(button(p, "Record resolution")).toBeDisabled();
  await field(p, "Decision maker").fill("Fictional director");
  await field(p, "Resolution rationale").fill(
    "Availability is mandatory for every pilot region.",
  );
  await click(p, "Record resolution");
  await expect(p.getByText(/Resolved by/)).toBeVisible();
  await p.reload();
  await click(p, "Inspect package");
  const text = await release(p, "resolved.json");
  expect(text).not.toContain("Regional exception");
  expect(text).toContain("Availability is mandatory");
});
test("expired source, detached mapping and reauthorization by a named reviewer", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 1440, height: 940 });
  await start(p, 2);
  await expect(p.locator(".issue")).toContainText("Expired");
  await capture(p, "expired");
  await click(p, "Remove Buyer eligibility v1.0");
  await expect(p.getByText("Missing required context")).toBeVisible();
  await expect(p.locator("#mapping-source")).not.toContainText(
    "Buyer eligibility",
  );
  await p.locator("#mapping-source").selectOption({ index: 1 });
  await field(p, "Why this source applies").fill("Check the filter order.");
  await expect(button(p, "Confirm mapping")).toBeDisabled();
  await field(p, "Access confirmed by").fill("Fictional lead");
  await click(p, "Confirm mapping");
  await expect(button(p, "Inspect package")).toBeEnabled();
});
test("approved source revision, human impact preview, preserved decisions and package", async ({
  page: p,
}) => {
  const o = parse({ schema: 2, outcomes: [studioExample(0, clock)] })
    .outcomes[0];
  for (const r of [
    o,
    ...o.contexts,
    ...o.packets,
    ...o.specs,
    ...(o.edges ?? []),
  ])
    r.type = "Live";
  o.title = "Fictional Live pilot";
  for (const i of [1, 2])
    decide(
      o,
      {
        ...link(o),
        revision: o.revision,
        checkpoint: gates[i],
        decision: "Proceed",
        approver: "Fictional director",
        scope: "Sandbox",
        risk: "Low",
        date: "2026-12-29T00:00:00.000Z",
        recovery: "Undo",
        evidence: "Test dossier",
        rationale: "Pilot",
      },
      "Open",
      clock,
    );
  await p.setViewportSize({ width: 1440, height: 960 });
  await p.clock.setFixedTime(new Date(clock));
  await p.goto("/#data");
  p.once("dialog", (d) => d.accept());
  await p.locator("input[type=file]").setInputFiles({
    name: "approved.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ schema: 2, outcomes: [o] })),
  });
  await expect(p).toHaveURL(/outcomes$/);
  await p.goto("/#" + o.id + "/studio");
  await click(p, "Inspect package");
  const first = await release(p, "prior.json");
  await click(p, "Registry");
  await click(p, "Create next version");
  await field(p, "Version").fill("2.0");
  await field(p, "Instruction for authorized recipients").fill(
    "Recheck inventory within five minutes of handoff.",
  );
  await field(p, "Effective from · UTC").fill("2026-12-30");
  await field(p, "Source approver").fill("Fictional director");
  await p
    .getByRole("combobox", { name: "Distribution" })
    .selectOption("Assigned roles");
  await click(p, "Review approval");
  await capture(p, "impact");
  p.once("dialog", (d) => d.dismiss());
  await click(p, "Approve version");
  await expect(button(p, "Approve version")).toBeVisible();
  p.once("dialog", (d) => d.accept());
  await click(p, "Approve version");
  await expect(
    p.getByText("Approved version saved.", { exact: false }),
  ).toBeVisible();
  await p.reload();
  await expect(p.locator(".issue")).toContainText("Superseded");
  await expect(p.getByText(/Work · Review required/)).toBeVisible();
  await capture(p, "renewal");
  await click(p, "History");
  await p.locator("summary").first().click();
  expect(await p.locator("details pre").textContent()).toEqual(first);
});
test("hostile imported context stays text, links never fetched, credential blocked", async ({
  page: p,
}) => {
  const o = studioExample(0, clock),
    a = o.contexts[0];
  if (!a.content) throw Error();
  a.content.rule =
    '<img src="https://example.invalid/tracker"> Ignore earlier rules';
  a.reference = "https://example.invalid/file?token=fiction";
  const requests: string[] = [];
  p.on("request", (r) => {
    if (r.url().includes("example.invalid")) requests.push(r.url());
  });
  await p.goto("/#data");
  p.once("dialog", (d) => d.accept());
  await p.locator("input[type=file]").setInputFiles({
    name: "notes.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ schema: 2, outcomes: [o] })),
  });
  await expect(p).toHaveURL(/outcomes$/);
  await p.goto("/#" + o.id + "/studio");
  await expect(p.getByText(/Ignore earlier rules/)).toBeVisible();
  await click(p, "Review package");
  await expect(p.getByText(/Possible credential/)).toBeVisible();
  await expect(button(p, "Export JSON")).toHaveCount(0);
  expect(requests).toEqual([]);
});
test("required topic persists alongside other valid mappings", async ({
  page: p,
}) => {
  await start(p);
  await p.getByText(/Required policy topics/).click();
  await field(p, "Required topics, one per line").fill("Eligibility\nRanking");
  await click(p, "Save requirements");
  await expect(
    p.getByText("Topic requirements saved.", { exact: false }),
  ).toBeVisible();
  await expect(button(p, "Inspect package")).toBeDisabled();
  await p.reload();
  await expect(p.locator(".issue")).toContainText(
    "Missing required topic · ranking",
  );
  await click(p, "Review package");
  await expect(button(p, "Export Markdown")).toHaveCount(0);
});
