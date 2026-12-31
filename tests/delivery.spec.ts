import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
for (const width of [375, 1280])
  test("delivery review and keyboard at " + width, async ({ page: p }) => {
    await p.setViewportSize({ width, height: 900 });
    await p.goto("/");
    await p.getByText("Practice AOD", { exact: true }).click();
    await p
      .getByRole("link", { name: /Independent Validation/ })
      .first()
      .click();
    const summary = p.locator("details.delivery summary");
    await summary.focus();
    await p.keyboard.press("Enter");
    const field = (name: string) => p.getByLabel(name, { exact: true });
    await p
      .getByRole("combobox", { name: "Recorded decision", exact: true })
      .selectOption("Accepted");
    await field("Submitted passes").fill("4");
    await field("Submitted cases").fill("5");
    await field("Submitted suite exit code").fill("1");
    await field("Total input tokens").fill("100");
    await field("Cached input tokens").fill("101");
    await expect(p.locator(".delivery")).toContainText("Cached tokens exceed");
    const exportButton = p.getByRole("button", { name: "Export Markdown" });
    await expect(exportButton).toBeDisabled();
    await field("Cached input tokens").fill("40");
    await field("Hourly rate").fill("-10");
    await expect(exportButton).toBeDisabled();
    await field("Hourly rate").fill("90");
    const received = p.waitForEvent("download");
    await exportButton.click();
    expect((await received).suggestedFilename()).toBe("outcome.md");
    await expect(p.locator(".delivery")).toContainText("4 / 5 · Failed");
    expect(
      await p.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    expect(
      (
        await new AxeBuilder({ page: p })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations.map((v) => v.id),
    ).toEqual([]);
    await p.getByText("Save changes", { exact: true }).click();
    await expect(p.getByRole("status")).toContainText("Saved");
    await p.reload();
    await summary.click();
    await expect(field("Cached input tokens")).toHaveValue("40");
    await p
      .getByRole("link", { name: /Governance Center/ })
      .first()
      .click();
    await expect(p.locator(".delivery")).toContainText("4 / 5 · Failed");
  });
