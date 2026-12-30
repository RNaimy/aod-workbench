import { test, expect } from "@playwright/test";
test("live lifecycle", async ({ page: p }) => {
  await p.goto("/#new");
  const click = (name: string) =>
    p.getByText(name, { exact: true }).first().click();
  async function fill(data: Record<string, string>) {
    for (const [key, v] of Object.entries(data))
      await p.getByLabel(key, { exact: true }).last().fill(v);
  }
  const save = async (name = "Save changes") => {
    await click(name);
    await expect(p.getByRole("status")).toContainText("Saved");
  };
  await click("Use service starter");
  await fill({
    "Accountable owner": "M",
    Intent: "Faster",
    Baseline: "10",
    Target: "8",
    Scope: "Pilot",
    "Evaluation window": "1h",
    "Guardrail Threshold": "75",
  });
  await click("Save draft");
  await expect(p).toHaveURL(/\/0$/);
  const step = async (i: number) => {
    await p
      .getByRole("navigation", { name: "Seven principles" })
      .getByRole("link")
      .nth(i - 1)
      .click();
  };
  await step(6);
  async function decision(s: string) {
    await p.getByLabel("Checkpoint", { exact: true }).last().selectOption(s);
    await fill({
      Approver: "M",
      Scope: "Pilot",
      Rationale: "Test",
      "Evidence references": "Log",
      Risk: "Low",
      Recovery: "Undo",
    });
  }
  await decision("Approve outcome");
  await save("Record decision");
  await step(2);
  await click("+ Add source");
  await fill({ Title: "Pilot policy", Version: "1" });
  await save();
  await step(3);
  await click("+ Add requirement");
  await fill({
    "Expected behavior": "Route tickets",
    "Acceptance criteria": "No drops",
  });
  await save();
  await step(4);
  await click("+ Add assignment");
  await p.getByLabel(/Route tickets/).check();
  await p.getByLabel(/Pilot policy/).check();
  await fill({
    "Accountable owner": "Builder",
    "Allowed actions and tools": "Test only",
  });
  await save();
  await step(6);
  await decision("Authorize work");
  await save("Record decision");
  await step(5);
  await click("+ Add validation");
  await p.getByLabel(/Route tickets/).check();
  await p.getByLabel("Result", { exact: true }).selectOption("Pass");
  await fill({
    Method: "Replay",
    Expected: "Routed",
    Actual: "Routed",
    Reviewer: "QA",
    Role: "Test",
    Timestamp: new Date().toISOString(),
    "Evidence references": "Tests",
    "Reproduction steps": "Replay",
  });
  await save();
  await step(6);
  for (const gate of ["Accept implementation", "Authorize release"]) {
    await decision(gate);
    await save("Record decision");
  }
  await decision("Resolve outcome");
  await p.getByLabel("Disposition", { exact: true }).selectOption("Achieved");
  await click("Record decision");
  await expect(p.getByRole("status")).toContainText("unsupported");
  p.once("dialog", (d) => d.accept());
  await step(1);
  await fill({ Actual: "7", "Guardrail Actual": "76" });
  await p.getByLabel("Business evidence independently verified").check();
  await save();
  await step(5);
  await click("+ Add validation");
  await p.getByLabel("Evidence type").last().selectOption("Business");
  await p.getByLabel("Result", { exact: true }).last().selectOption("Pass");
  await fill({
    Method: "Replay",
    Expected: "8",
    Actual: "7",
    Reviewer: "R",
    Role: "QA",
    Timestamp: new Date().toISOString(),
    "Evidence references": "Logs",
    "Reproduction steps": "Review",
  });
  await save();
  await step(6);
  await decision("Resolve outcome");
  await p.getByLabel("Disposition", { exact: true }).selectOption("Achieved");
  await save("Record decision");
  await step(7);
  await click("+ Add lesson");
  await fill({ Observation: "Faster" });
  await save();
  await p.reload();
  await expect(p.getByLabel("Observation")).toHaveValue("Faster");
  await expect(p.getByText(/M · Achieved/)).toBeVisible();
});
