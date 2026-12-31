import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import { cases, teaching } from "../src/governanceExample";
const root = "captures/";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const link = (p: Page, name: string) =>
  p.getByRole("link", { name, exact: true });
const field = (p: Page, name: string) => p.getByLabel(name, { exact: true });
async function capture(p: Page, name: string) {
  if (!process.env.CENTER_CAPTURE) return;
  await p.evaluate(() => scrollTo(0, 0));
  await p.screenshot({ path: root + name + ".png", fullPage: true });
}
async function check(p: Page) {
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  const scan = await new AxeBuilder({ page: p })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(scan.violations.map((v) => [v.id, v.nodes[0].target])).toEqual([]);
}
async function start(p: Page, i: number, width = 1440) {
  await p.clock.setFixedTime(new Date("2026-12-30T12:00Z"));
  await p.setViewportSize({ width, height: 960 });
  await p.goto("/");
  await link(p, "Governance Center →").click();
  if (width === 1440 && i === 0) await capture(p, "queue");
  await button(p, cases[i]).press("Enter");
  await expect(p.locator(".gate")).toHaveCount(5);
}
for (const width of [375, 768, 1440])
  test(
    "keyboard, coverage, saved evaluation and axe " + width,
    async ({ page: p }) => {
      await start(p, 0, width);
      await capture(p, "center-" + width);
      await check(p);
      await p.locator(".gate summary").first().press("Enter");
      await expect(p.locator(".gate").first()).toHaveAttribute("open", "");
      await link(p, "Evaluation Studio").press("Enter");
      await p.locator(".pickEval").first().click();
      await field(p, "Evaluation mode").selectOption("Model-assisted");
      await field(p, "Model suggestion and confidence").fill("Pass · 99%");
      await expect(p.getByText("Missing human verification")).toBeVisible();
      if (width === 1440) await capture(p, "evaluation");
      await check(p);
      await button(p, "Save evaluation").click();
      await expect(p.getByRole("status")).toContainText("Evaluation saved");
      await p.reload();
      await link(p, "Governance").click();
      await expect(p.getByText("0 / 1 mandatory validated")).toBeVisible();
      await expect(p.locator(".requirement")).toContainText(
        "Missing human verification",
      );
    },
  );
for (const [i, name] of cases.entries())
  test("reviewed dossier " + name, async ({ page: p }) => {
    await start(p, i);
    await capture(p, "scenario-" + (i + 1));
    await link(p, "Decision dossier").click();
    if (i === 0) {
      await check(p);
      await capture(p, "dossier");
    }
    for (const format of ["JSON", "Markdown"]) {
      const b = button(p, "Export " + format);
      await expect(b).toBeDisabled();
      await p.getByRole("checkbox").check();
      const pending = p.waitForEvent("download");
      await b.click();
      const file = await pending;
      const text = await readFile(await file.path(), "utf8");
      if (process.env.CENTER_CAPTURE)
        await file.saveAs(
          root + "case-" + (i + 1) + (format === "JSON" ? ".json" : ".md"),
        );
      expect(text).toContain(name);
      if (format === "JSON") {
        const d = JSON.parse(text);
        expect(d.outcome.type).toBe("Practice");
        expect(d.checkpoints).toHaveLength(5);
        expect(d.coverage.validated).toBe([1, 0, 1, 1, 0, 0][i]);
        if (i === 4) expect(d.checkpoints[1].status).toBe("Invalidated");
        if (i === 5) expect(d.checkpoints[1].status).toBe("Block");
      }
    }
  });
test("live independent evidence repair, acceptance and renewed review", async ({
  page: p,
}) => {
  const o = teaching(1);
  o.history = [];
  for (const x of [
    o,
    ...o.validations,
    ...o.decisions,
    ...o.packets,
    ...o.contexts,
    ...o.specs,
  ])
    x.type = "Live";
  await p.clock.setFixedTime(new Date("2026-12-30T12:00Z"));
  await p.goto("/#data");
  p.once("dialog", (d) => d.accept());
  await p
    .locator("input[type=file]")
    .setInputFiles({
      name: "pilot.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ schema: 1, outcomes: [o] })),
    });
  await expect(p).toHaveURL(/outcomes$/);
  const center = () => p.goto("/#" + o.id + "/center");
  async function accept() {
    await link(p, "Record decision →").click();
    await field(p, "Checkpoint").last().selectOption("Accept implementation");
    for (const [name, value] of Object.entries({
      Approver: "QA director",
      Scope: "Pilot",
      Rationale: "Fixture review",
      "Evidence references": "QA log",
      Risk: "Low",
      Recovery: "Undo",
    }))
      await p.getByRole("textbox", { name, exact: true }).fill(value);
    await button(p, "Record decision").click();
  }
  await center();
  await accept();
  await expect(p.getByRole("status")).toContainText("every mandatory");
  p.once("dialog", (d) => d.accept());
  await center();
  await link(p, "Evaluation Studio").click();
  await p.locator(".pickEval").first().click();
  await field(p, "Evidence references").fill("Run 19");
  await button(p, "Save evaluation").click();
  await expect(p.getByRole("status")).toContainText("Evaluation saved");
  await link(p, "Governance").click();
  await accept();
  await expect(p.getByRole("status")).toHaveText("Saved in this browser");
  await center();
  await expect(p.locator(".gate").nth(2)).toContainText("Approved");
  await link(p, "Evaluation Studio").click();
  await p.locator(".pickEval").first().click();
  await field(p, "Human result").selectOption("Inconclusive");
  p.once("dialog", (d) => d.accept());
  await button(p, "Save evaluation").click();
  await expect(p.getByRole("status")).toContainText("Evaluation saved");
  await p.reload();
  await link(p, "Governance").click();
  await expect(p.locator(".gate").nth(2)).toContainText("Invalidated");
});
