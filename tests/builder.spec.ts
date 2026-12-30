import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import { exercise } from "../src/plan";
import { parse } from "../src/store";
import { decide } from "../src/workflow";
import { gates, link, measure } from "../src/domain";

const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const field = (p: Page, name: string) => p.getByLabel(name, { exact: true });
const clock = Date.parse("2026-12-29T23:59Z");
async function capture(p: Page, name: string) {
  if (!process.env.CAPTURE) return;
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.screenshot({ path: "captures/" + name + ".png", fullPage: true });
}
async function download(p: Page, name: string) {
  const event = p.waitForEvent("download");
  await button(p, name).click();
  return readFile(await (await event).path(), "utf8");
}
async function upgrade(p: Page) {
  p.once("dialog", (d) => d.accept());
  await button(p, "Upgrade workspace").click();
  await expect(button(p, "Try a fictional workflow")).toBeVisible();
}
async function open(p: Page) {
  await p.goto("/#builder");
  await upgrade(p);
  await button(p, "Try a fictional workflow").click();
  await expect(p.locator(".node")).toHaveCount(4);
}
for (const width of [375, 768, 1440])
  test(
    "workflow, keyboard list, linked exports and accessibility " + width,
    async ({ page: p }) => {
      await p.setViewportSize({ width, height: 960 });
      await p.emulateMedia({ reducedMotion: "reduce" });
      await open(p);
      await capture(p, "workflow-" + width);
      for (const view of ["Map", "List"]) {
        await button(p, view).press("Enter");
        await expect(button(p, view)).toHaveAttribute("aria-pressed", "true");
        await p.keyboard.press("Tab");
        await p.locator(".node").first().press("Enter");
        await expect(field(p, "Assignment name")).toHaveValue("Research");
        expect(
          await p.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
        const results = await new AxeBuilder({ page: p })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze();
        expect(
          results.violations.map((v) => [v.id, v.nodes[0].target]),
        ).toEqual([]);
      }
      const plan = JSON.parse(await download(p, "Work packets JSON"));
      expect(plan.packets[3].predecessors).toHaveLength(2);
      expect(plan.packets[0].context.length).toBeGreaterThan(0);
      expect(plan.packets[0].requirements.length).toBeGreaterThan(0);
      expect(await download(p, "Plan Markdown")).toContain("Planning only");
      await button(p, "Add assignment").press("Enter");
      await expect(field(p, "Assignment name")).toBeFocused();
      await field(p, "Assignment name").fill("Human review");
      await field(p, "Role type").selectOption("Human");
      await p.locator(".check input").first().check();
      await button(p, "Save incomplete draft").click();
      await expect(p.getByText(/Plan saved/)).toBeVisible();
      await p.reload();
      await expect(p.locator(".node")).toHaveCount(5);
    },
  );
test("cycle, owner, permission and reviewer failures with repair", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 1440, height: 960 });
  await open(p);
  await p.locator(".node").filter({ hasText: "Evaluation" }).click();
  await field(p, "Owner").clear();
  await field(p, "Permitted tools and actions").clear();
  await field(p, "Independent reviewer").fill("Jo");
  await p
    .getByRole("combobox", { name: "Next assignment" })
    .selectOption({ index: 1 });
  await field(p, "Handoff details").fill("Invalid return to research");
  await button(p, "Connect").click();
  await expect(p.getByRole("alert")).toContainText(
    /Circular dependency.*Research/,
  );
  await expect(p.locator(".review-plan")).toContainText(
    /owner.*permitted.*independent/,
  );
  await expect(button(p, "Work packets JSON")).toBeDisabled();
  await capture(p, "blocked");
  await button(p, "Clear").click();
  await field(p, "Owner").fill("Rae");
  await field(p, "Permitted tools and actions").fill("Run fixture suite");
  await field(p, "Independent reviewer").fill("Inez");
  await button(p, "Disconnect Implementation").click();
  await p.locator(".node").filter({ hasText: "Implementation" }).click();
  await p
    .getByRole("combobox", { name: "Next assignment" })
    .selectOption({ index: 4 });
  await field(p, "Handoff details").fill("New patch");
  await button(p, "Connect").click();
  await button(p, "Save plan").click();
  await expect(p.getByText(/Plan saved/)).toBeVisible();
  await p.reload();
  expect(await download(p, "Work packets JSON")).toContain("New patch");
});
test("migration, cancellation, backup restore and retained measurements", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 1440, height: 930 });
  await p.goto("/#builder");
  const original = JSON.parse(await download(p, "Download original JSON"));
  p.once("dialog", (d) => d.dismiss());
  await button(p, "Upgrade workspace").click();
  await expect(button(p, "Upgrade workspace")).toBeVisible();
  await capture(p, "migration");
  await upgrade(p);
  await p.goto("/#data");
  expect(JSON.parse(await download(p, "Download pre-upgrade backup"))).toEqual(
    original,
  );
  const after = JSON.parse(await download(p, "Export JSON backup"));
  expect(after.schema).toBe(2);
  const before = parse(original);
  for (const [i, o] of parse(after).outcomes.entries()) {
    expect(o).toEqual({ ...before.outcomes[i], edges: [] });
    expect(measure(o, clock)).toEqual(measure(before.outcomes[i], clock));
  }
  await p.goto("/#builder");
  await button(p, "Try a fictional workflow").click();
  await expect(p.locator(".node")).toHaveCount(4);
  await p.goto("/#data");
  p.once("dialog", (d) => d.accept());
  await p.locator("input[type=file]").setInputFiles({
    name: "original.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(original)),
  });
  await expect(p).toHaveURL(/outcomes$/);
  await p.goto("/#data");
  expect(JSON.parse(await download(p, "Export JSON backup"))).toEqual(after);
  await capture(p, "recovered");
});
test("authorized workflow, layout immunity and renewed work approval", async ({
  page: p,
}) => {
  const o = parse({ schema: 2, outcomes: [exercise()] }).outcomes[0];
  for (const r of [
    o,
    ...o.packets,
    ...o.contexts,
    ...o.specs,
    ...(o.edges ?? []),
  ])
    r.type = "Live";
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
        date: "2026-12-20T00:00:00.000Z",
        recovery: "Undo",
        evidence: "Test dossier",
        rationale: "Pilot",
      },
      "Open",
      clock,
    );
  await p.setViewportSize({ width: 1440, height: 960 });
  await p.goto("/#data");
  p.once("dialog", (d) => d.accept());
  await p.locator("input[type=file]").setInputFiles({
    name: "approved.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ schema: 2, outcomes: [o] })),
  });
  await expect(p).toHaveURL(/outcomes$/);
  await p.goto("/#" + o.id + "/builder");
  await button(p, "List").click();
  await button(p, "Map").click();
  await expect(button(p, "Save plan")).toBeDisabled();
  await expect(p.locator(".gate-strip a").nth(1)).toContainText("Proceed");
  await field(p, "Permitted tools and actions").fill(
    "Read anonymized exports only",
  );
  await expect(p.locator(".review-plan")).toContainText("renewed review");
  await button(p, "Disconnect Implementation").click();
  await capture(p, "renew");
  await button(p, "Save plan").click();
  await expect(p.getByText(/Plan saved/)).toBeVisible();
  await p.reload();
  await expect(p.locator(".gate-strip a").first()).toContainText("Proceed");
  await expect(p.locator(".gate-strip a").nth(1)).toContainText(
    "Review required",
  );
  await p.goto("/#data");
  const saved = JSON.parse(await download(p, "Export JSON backup")).outcomes[0];
  expect(saved.history.at(-2).archive.edges).toHaveLength(4);
  expect(saved.decisions[1].invalidated).toMatch(/permissions.*dependencies/);
});

test("after upgrade the Architect and graph share one outcome and failed saves preserve inputs", async ({
  page: p,
}) => {
  await p.goto("/#builder");
  await upgrade(p);
  await p.goto("/#architect");
  await field(p, "Title").fill("Fictional pilot");
  await button(p, "Review changes").click();
  await button(p, "Apply reviewed changes").click();
  await expect(p).toHaveURL(/\/0$/);
  const id = p.url().split("#")[1].split("/")[0];
  await p.getByText("Orchestration Builder →").click();
  await button(p, "Add assignment").click();
  await field(p, "Assignment name").fill("Audit sample");
  await field(p, "Inputs").fill("Draft and quality rubric");
  await p.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = () => {
      IDBObjectStore.prototype.put = put;
      throw new DOMException("Full", "QuotaExceededError");
    };
  });
  await button(p, "Save incomplete draft").click();
  await expect(p.getByRole("alert")).toContainText("quota");
  await expect(field(p, "Inputs")).toHaveValue("Draft and quality rubric");
  await button(p, "Save incomplete draft").click();
  await expect(p.getByText(/Plan saved/)).toBeVisible();
  await p.goto("/#" + id + "/architect");
  await field(p, "Title").fill("Renamed pilot");
  await button(p, "Review changes").click();
  await button(p, "Apply reviewed changes").click();
  await expect(p).toHaveURL(/\/0$/);
  await p.goto("/#data");
  const saved = JSON.parse(
    await download(p, "Export JSON backup"),
  ).outcomes.filter((o: { type: string }) => o.type === "Live");
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({
    id,
    title: "Renamed pilot",
    packets: [{ role: "Audit sample", inputs: "Draft and quality rubric" }],
  });
});
