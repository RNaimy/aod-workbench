import { test, expect, type Page } from "@playwright/test";
import { demo } from "../src/examples";
import { parse } from "../src/store";
import { link } from "../src/domain";
import AxeBuilder from "@axe-core/playwright";
async function load(page: Page, count = 5, extra = false) {
  const o = parse({ schema: 1, outcomes: [demo(0)] }).outcomes[0];
  o.history = [];
  o.title = "Fictional pilot · " + o.title;
  for (const r of [
    o,
    ...o.decisions,
    ...o.validations,
    ...o.lessons,
    ...o.packets,
    ...o.specs,
    ...o.contexts,
  ])
    r.type = "Live";
  o.decisions.length = count;
  if (count < 5) {
    o.disposition = "Open";
    o.resolvedAt = null;
  }
  if (count < 4) o.technicalDeliveryAt = null;
  if (extra)
    o.specs.push({
      ...o.specs[0],
      ...link(o),
      behavior: "Include alternate inventory",
    });
  await page.clock.setFixedTime(new Date("2026-12-29T23:59:00Z"));
  await page.goto("/#data");
  page.once("dialog", (d) => d.accept());
  await page.locator("input[type=file]").setInputFiles({
    name: "case.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ schema: 1, outcomes: [o] })),
  });
  await expect(page).toHaveURL(/outcomes$/);
  await page.goto("/#" + o.id + "/5");
  await expect(
    page.getByRole("heading", { name: "Human Governance", exact: true }),
  ).toBeVisible();
}
async function vote(
  p: Page,
  gate: string,
  decision = "Proceed",
  status = "Achieved",
) {
  const field = (k: string) => p.getByLabel(k, { exact: true }).last();
  await field("Checkpoint").selectOption(gate);
  await field("Decision").selectOption(decision);
  if (gate === "Resolve outcome")
    await field("Disposition").selectOption(status);
  const details = {
    Approver: "Independent owner",
    Scope: "Shortlist pilot",
    Rationale: "Alternate inventory still lacks an independent test.",
    "Evidence references": "QA coverage register",
    Risk: "Unverified fallback behavior",
    Recovery: "Pause work until the missing test passes.",
  };
  for (const [name, value] of Object.entries(details))
    await p.getByRole("textbox", { name, exact: true }).fill(value);
  await p.getByText("Record decision", { exact: true }).click();
}
test("skips, incomplete coverage and blocking decision", async ({
  page: p,
}) => {
  await load(p, 2, true);
  await expect(p.getByText(/1 of 2 validated/)).toBeVisible();
  await vote(p, "Authorize release");
  await expect(p.getByRole("status")).toContainText("earlier");
  await vote(p, "Accept implementation");
  await expect(p.getByRole("status")).toContainText("every mandatory");
  await vote(p, "Accept implementation", "Block");
  await expect(p.getByRole("status")).toContainText("Saved");
  await expect(p.getByText("Blockers · 1")).toBeVisible();
  if (process.env.CAPTURE) {
    await p.setViewportSize({ width: 1440, height: 1000 });
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.screenshot({ path: "captures/blocked.png" });
  }
  await vote(p, "Resolve outcome");
  await expect(p.getByRole("status")).toContainText("earlier");
  await vote(p, "Resolve outcome", "Proceed", "Stopped");
  await expect(p.getByRole("status")).toContainText("Saved");
  await expect(p.getByText(/Maya · Stopped/)).toBeVisible();
});
test("permission change reopens approvals and preserves historical evidence", async ({
  page: p,
}) => {
  await load(p);
  await p.getByRole("link", { name: /Agent Orchestration/ }).click();
  await p.getByLabel("Allowed actions and tools").first().fill("Read only");
  await p.getByText("Save changes").click();
  await expect(p.getByRole("status")).toContainText("Saved");
  await p.reload();
  await expect(
    p.getByRole("region", { name: "Governance readiness" }),
  ).toContainText("Renew Authorize work");
  if (process.env.CAPTURE) {
    await p.setViewportSize({ width: 1440, height: 1000 });
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.screenshot({ path: "captures/renewal.png" });
  }
  await p
    .getByRole("navigation", { name: "Seven principles" })
    .getByRole("link")
    .nth(5)
    .click();
  await p.getByText("Revision history").click();
  await p
    .locator("summary")
    .filter({ hasText: /Before edit/ })
    .click();
  await expect(p.locator("pre").first()).toContainText("Business report 1");
  await expect(p.locator("pre").first()).toContainText("Achieved");
});
test("every module is navigable by keyboard at narrow width", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 375, height: 850 });
  await load(p);
  const links = p
    .getByRole("navigation", { name: "Seven principles" })
    .getByRole("link");
  for (let i = 0; i < 7; i++) {
    await links.nth(i).focus();
    await p.keyboard.press("Enter");
    await expect(links.nth(i)).toHaveAttribute("aria-current", "step");
    await expect(
      p.locator("section.panel:not(.readiness) > h2").first(),
    ).toBeVisible();
    expect
      .soft(await p.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(375);
    const result = await new AxeBuilder({ page: p })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect
      .soft(result.violations.map((v) => [i, v.id, v.nodes[0].target]))
      .toEqual([]);
    if (i === 5 && process.env.CAPTURE) {
      await p.evaluate(() => window.scrollTo(0, 0));
      await p.screenshot({ path: "captures/governance-mobile.png" });
    }
  }
});
