import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
const dir = "captures/";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const link = (p: Page, name: string) =>
  p.getByRole("link", { name, exact: true });
async function start(p: Page, width = 1440) {
  await p.clock.setFixedTime(new Date("2026-12-30T12:00Z"));
  await p.setViewportSize({ width, height: 990 });
  await p.goto("/#dashboard");
  await expect(
    p.getByText("No verified achievements in this cohort."),
  ).toBeVisible();
  await link(p, "Fictional briefing").press("Enter");
  p.once("dialog", (d) => d.accept());
  await button(p, "Upgrade workspace").click();
  await button(p, "Create fictional portfolio").click();
  await expect(
    p.getByRole("heading", { name: "Median 16.5 · P90 17" }),
  ).toBeVisible();
}
async function shot(p: Page, name: string) {
  if (process.env.EXEC_CAPTURE) {
    await p.evaluate(() => scrollTo(0, 0));
    await p.screenshot({ path: dir + name + ".png", fullPage: true });
  }
}
async function check(p: Page) {
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  const audit = await new AxeBuilder({ page: p })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(audit.violations.map((v) => [v.id, v.nodes[0].target])).toEqual([]);
}
async function save(p: Page, btn: string, file: string) {
  const ready = p.waitForEvent("download");
  await button(p, btn).click();
  const d = await ready;
  if (process.env.EXEC_CAPTURE) await d.saveAs(dir + file);
  return readFile(await d.path(), "utf8");
}
for (const width of [375, 768, 1440])
  test(
    "executive portfolio, keyboard, mobile and axe " + width,
    async ({ page: p }) => {
      await start(p, width);
      await expect(p.locator(".counts strong")).toHaveText([
        "6",
        "1",
        "2",
        "1",
        "1",
        "1",
      ]);
      await expect(p.locator(".exception")).toContainText("CSAT84%");
      await expect(p.locator(".exception .timing b")).toHaveText([
        "4 d",
        "18 d",
        "—",
        "—",
      ]);
      await shot(p, "overview-" + width);
      await check(p);
      for (const tab of ["Governance", "Evaluations", "Learning", "Report"]) {
        await button(p, tab).press("Enter");
        await expect(button(p, tab)).toHaveAttribute("aria-pressed", "true");
        if (tab === "Evaluations") {
          const implementation = p.locator(".score").first();
          await expect(implementation).toContainText("Recorded passes5 / 5");
          await expect(implementation).toContainText("Independently supported passes4 / 5");
        }
        if (width === 1440) await shot(p, tab.toLowerCase());
        if (width === 1440 || width === 375) await check(p);
      }
    },
  );
test("scoped executive downloads, UTC dates, isolated Live and invalid period", async ({
  page: p,
}) => {
  await start(p);
  await button(p, "Report").click();
  const report = JSON.parse(await save(p, "Export JSON", "portfolio.json"));
  const md = await save(p, "Export Markdown", "portfolio.md");
  const csv = await save(p, "Export CSV", "portfolio.csv");
  expect(csv.split("\r\n")).toHaveLength(7);
  expect(report.records).toHaveLength(6);
  for (const x of report.records) expect(md).toContain(x.id);
  expect(md).toContain("Median 16.5 d / P90 17 d");
  await p.getByLabel("Approved from", { exact: true }).fill("2026-11-02");
  await p.getByLabel("Through", { exact: true }).fill("2026-11-02");
  const filtered = JSON.parse(await save(p, "Export JSON", "support.json"));
  expect(filtered.records.map((x: { title: string }) => x.title)).toEqual([
    "Speed without quality loss",
  ]);
  await p.getByLabel("Through", { exact: true }).fill("2026-11-01");
  await expect(p.getByRole("alert")).toBeVisible();
  await expect(button(p, "Export JSON")).toHaveCount(0);
  await link(p, "Data").click();
  const backup = JSON.parse(
    await save(p, "Export JSON backup", "sources.json"),
  );
  expect(
    backup.outcomes.filter((x: { type: string }) => x.type === "Practice"),
  ).toHaveLength(6);
  await link(p, "Dashboard").click();
  await expect(p.locator(".totals strong")).toHaveText([
    "0",
    "0",
    "0",
    "0",
    "0",
    "0",
  ]);
});
test("drill into decisions, requirement evidence, subsequent work and renewal", async ({
  page: p,
}) => {
  await start(p);
  const url = p.url();
  await link(p, "Inspect evidence and disposition →").click();
  await expect(p.locator(".gate").last()).toContainText("Approved");
  await expect(
    p.getByRole("heading", { name: "Miss", exact: true }),
  ).toBeVisible();
  await p.goto(url);
  await button(p, "Evaluations").click();
  await link(p, "Speed without quality loss →").click();
  await expect(p.locator(".requirement")).toContainText("Pass");
  await p.goto(url);
  await button(p, "Governance").click();
  await p.getByText("Invalidated approvals · 1").click();
  await p.locator(".drill[open] a").click();
  await expect(p.locator(".gate").nth(1)).toContainText("Invalidated");
  await p.goto(url);
  await button(p, "Learning").click();
  await link(p, "Inspect subsequent initiative →").click();
  await expect(p.locator("h1")).toContainText("Inventory freshness pilot");
  await link(p, "Context Studio →").click();
  await expect(p.getByText(/Buyer eligibility · v2/).first()).toBeVisible();
});
test("sorting and approval range survive a decision drill-down and scope CSV", async ({
  page: p,
}) => {
  await start(p);
  await p.getByLabel("Sort by").selectOption("Title");
  await p.getByLabel("Approved from").fill("2026-11-02");
  await expect(p.locator("article").first()).toContainText("Activation");
  await button(p, "Governance").click();
  await link(p, "Activation →").click();
  await expect(p.locator(".gate")).toHaveCount(5);
  await p.goBack();
  await expect(button(p, "Governance")).toHaveAttribute("aria-pressed", "true");
  await expect(p.getByLabel("Approved from")).toHaveValue("2026-11-02");
  await expect(p.getByLabel("Sort by")).toHaveValue("Title");
  await button(p, "Report").click();
  const csv = await save(p, "Export CSV", "filtered.csv");
  expect(csv.split("\r\n")).toHaveLength(5);
  expect(csv.split("\r\n")[1]).toContain("Activation");
  expect(csv).not.toContain("Faster suitable shortlists");
});
