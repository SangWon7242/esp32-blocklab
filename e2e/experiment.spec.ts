import { expect, test } from "@playwright/test";

for (const width of [390, 1366]) {
  test("주차장 실험 실행과 수정 " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/#/track/46-parking-spots");
    const tab = page.getByRole("tab", { name: "코드 실험" });
    await tab.click();
    const run = page.getByRole("button", { name: "실험 실행" });
    await run.click();
    await expect(page.getByText("4 / 7 통과", { exact: true })).toBeVisible();
    const editor = page.locator("#experiment-code");
    await editor.fill((await editor.inputValue()).replace("c < 10", "sorted([a,b,c])[1] < 10"));
    await expect(page.getByText("다시 실행해서 확인해요")).toBeVisible();
    await run.click();
    await expect(page.getByText("직전 4개 → 7 / 7 통과")).toBeVisible();
    await page.getByRole("tab", { name: "단계", exact: true }).click();
    await tab.click();
    await expect(page.getByText("모두 통과했어요!", { exact: false })).toBeVisible();
    expect(await page.locator("#chapter-panel-experiment").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    await editor.fill("def decide(:");
    await run.click();
    await expect(page.getByRole("alert").filter({ hasText: "SyntaxError" })).toBeVisible();
  });
}
