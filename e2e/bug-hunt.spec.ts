import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const code = readFileSync(new URL("../content/chapters/01-led/step4_blink_loop.py", import.meta.url), "utf8");

test("고장 난 줄을 찾고 고친 뒤 설명을 적어 완료한다", async ({ page }) => {
  const ids = ["problem", "analysis", "predict", "run", "readcheck", "mission", "design", "rewrite"];
  const records = Object.fromEntries(ids.map((id) => [id, { status: "done", input: {}, attempts: 0, updatedAt: "2026-10-14T00:00:00.000Z" }]));
  await page.addInitScript((records) => {
    localStorage.setItem("esp32-blocklab:settings", JSON.stringify({ rewriteLevel: "blank", fakeBoard: true }));
    if (!localStorage.getItem("esp32-blocklab:v1")) localStorage.setItem("esp32-blocklab:v1", JSON.stringify({ version: 1, chapters: { "01-led": records } }));
  }, records);
  await page.goto("/#/track/01-led/bughunt");
  const card = page.getByTestId("bughunt-symptom");
  const error = await card.innerText();
  const line = Number(/line (\d+)/.exec(error)?.[1]);
  expect(line).toBeGreaterThan(0);
  await page.getByTestId("bughunt-line").nth(line - 1).click();
  await page.getByRole("button", { name: "이 줄이에요" }).click();
  await expect(page.getByText("고장 난 줄을 찾았어요. 이제 고쳐 보세요.")).toBeVisible();
  const editor = page.getByTestId("track-editor").locator(".cm-content");
  await editor.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText(code);
  await page.getByRole("button", { name: "판정 받기" }).click();
  await expect(page.getByLabel("무엇이 틀렸고, 어떻게 고쳤나요?")).toBeVisible();
  await editor.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText("\n잘못된코드");
  await expect(page.getByLabel("무엇이 틀렸고, 어떻게 고쳤나요?")).toBeHidden();
  await page.reload();
  await expect(page.getByTestId("track-editor").locator(".cm-content")).toContainText("잘못된코드");
  await page.getByRole("button", { name: "처음 코드로 되돌리기" }).click();
  await expect(page.getByLabel("무엇이 틀렸고, 어떻게 고쳤나요?")).toBeHidden();
  await editor.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText(code);
  await page.getByRole("button", { name: "판정 받기" }).click();
  await page.getByLabel("무엇이 틀렸고, 어떻게 고쳤나요?").fill("빠진 부분을 찾아 원래대로 고쳤어요.");
  await page.getByRole("button", { name: "완료", exact: true }).click();
  await expect(page.getByText("완료한 단계예요")).toBeVisible();
});
