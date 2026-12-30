import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { cases } from "../src/matrix";
import { example } from "../src/examples";
import { practice } from "../src/store";
for (const width of [375, 768, 1440]) {
  test("layout and accessibility " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 960 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.getByText("Get started").waitFor();
    if (process.env.CAPTURE)
      await page.screenshot({
        path: "captures/home-" + width + ".png",
        fullPage: true,
      });
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("banner").getByRole("link").first(),
    ).toBeFocused();
    for (const label of [
      "Home",
      "Learn AOD",
      "Dashboard",
      "Data",
      "New outcome",
    ]) {
      if (label !== "Home")
        await page.getByText(label, { exact: true }).first().click();
      await expect(page.locator("h1")).toBeVisible();
      expect
        .soft(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width);
      const r = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect
        .soft(r.violations.map((v) => [label, v.id, v.nodes[0].target]))
        .toEqual([]);
    }
  });
}
test("matrix through browser import", async ({ page: p }) => {
  await p.clock.setFixedTime(new Date("2026-12-29T23:59:00Z"));
  const outcomes = cases.map(([i, patch], j) => ({
    ...practice(example(i)),
    ...patch,
    title: "Test " + j,
  }));
  await p.goto("/#data");
  p.on("dialog", (d) => d.accept());
  await p.locator("input[type=file]").setInputFiles({
    name: "matrix.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ schema: 1, outcomes })),
  });
  await expect(p).toHaveURL(/outcomes$/);
  for (const [j, o] of outcomes.entries()) {
    await p.goto("/#" + o.id + "/0");
    await expect(p.locator("h1")).toHaveText(o.title);
    const panel = p.locator("aside .panel");
    const [, , check, ...values] = cases[j];
    await expect(panel.locator("h3")).toHaveText(check);
    await expect(panel.locator("strong")).toHaveText(
      values.slice(0, 4).map((x) => (x === null ? "—" : x + " d")),
    );
    await expect(panel).toContainText("Review · " + values[4]);
  }
});
test("practice feedback and exclusion", async ({ page: p }) => {
  await p.goto("/");
  await p.getByText("Practice AOD", { exact: true }).click();
  await p.getByLabel("Guardrail Actual", { exact: true }).fill("74");
  await expect(p.locator("aside")).toContainText("Achievement unsupported");
  await p.getByText("Save changes").click();
  await expect(p.getByRole("status")).toContainText("Saved");
  await p.getByRole("link", { name: "Dashboard" }).click();
  await expect(p.getByText(/No matching records/)).toBeVisible();
  await p.getByRole("combobox", { name: "Workspace", exact: true }).selectOption("Practice");
  await expect(
    p.getByRole("article").getByText("Faster suitable shortlists"),
  ).toBeVisible();
  await p.getByRole("link", { name: "Data", exact: true }).click();
  p.once("dialog", (d) => d.dismiss());
  await p.getByText("Reset practice").click();
  await expect(p).toHaveURL(/data$/);
});
test("backup restore, safe rendering, packet and reset isolation", async ({
  page: p,
}) => {
  await p.goto("/#new");
  await p
    .getByLabel("Title", { exact: true })
    .fill("<img src=x onerror=alert(1)>");
  await p.getByText("Save draft").click();
  await expect(p).toHaveURL(/\/0$/);
  const nav = (name: string) =>
    p.getByRole("navigation", { name: "Main" }).getByText(name).click();
  await nav("Data");
  const file = p.waitForEvent("download");
  await p.getByText("Export JSON backup").click();
  const path = await (await file).path();
  p.on("dialog", (d) => d.accept());
  await p.getByText("Reset practice").click();
  await expect(p.getByText(/Practice · Fictional ·/)).toBeVisible();
  await nav("Outcomes");
  await expect(p.getByText(/<img/)).toBeVisible();
  await nav("Data");
  await p.locator("input").setInputFiles(path);
  await expect(p.getByText("Start practice")).toBeVisible();
  await expect(p.getByText(/<img/)).toBeVisible();
  await nav("Home");
  await p.getByText("Learn AOD", { exact: true }).click();
  await p
    .getByRole("link", { name: /Agent Orchestration/ })
    .first()
    .click();
  const packet = p.waitForEvent("download");
  await p.getByText("Download packet 1").click();
  expect((await packet).suggestedFilename()).toBe("packet.md");
});
test("dashboard excludes unsupported achievements and counts zero in median and P90", async ({
  page: p,
}) => {
  await p.clock.setFixedTime(new Date("2026-12-29T23:59:00Z"));
  const outcomes = Array.from({ length: 11 }, (_, days) => ({
    ...practice(example(0)),
    technicalDeliveryAt: null,
    resolvedAt: new Date(Date.UTC(2026, 9, 1 + days)).toISOString(),
    evidenceVerified: days !== 10,
  }));
  await p.goto("/#data");
  p.once("dialog", (d) => d.accept());
  await p
    .locator("input[type=file]")
    .setInputFiles({
      name: "cohort.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ schema: 1, outcomes })),
    });
  await expect(p).toHaveURL(/outcomes$/);
  await p.getByRole("link", { name: "Dashboard" }).click();
  await expect(
    p.getByText("No verified achievements in this cohort."),
  ).toBeVisible();
  await p.getByRole("combobox", { name: "Workspace", exact: true }).selectOption("Practice");
  await expect(p.locator(".counts strong")).toHaveText([
    "11",
    "0",
    "10",
    "0",
    "0",
    "0",
  ]);
  await expect(
    p.getByRole("heading", { name: "Median 4.5 · P90 8" }),
  ).toBeVisible();
  await p.getByLabel("Approved from").fill("2026-10-02");
  await expect(
    p.getByText("No verified achievements in this cohort."),
  ).toBeVisible();
});
