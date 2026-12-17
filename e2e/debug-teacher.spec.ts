import { expect, test, type Page } from "@playwright/test";

/* 디버깅: 고치면 다음 증상으로 넘어가기 · 강사 정답(교사 모드) · 잠긴 「다음」을 선생님 비밀번호로 열기 */

const KEY = "esp32-blocklab:v1";
const SETTINGS = "esp32-blocklab:settings";
const BEFORE = ["problem", "analysis", "predict", "run", "readcheck", "run2", "readcheck2", "mission", "extra1"];

async function seed(page: Page, debug: Record<string, unknown> | null, settings?: Record<string, unknown>) {
  const at = "2026-12-17T00:00:00.000Z";
  const records: Record<string, unknown> = Object.fromEntries(BEFORE.map((id) => [id, { status: "done", input: {}, attempts: 1, updatedAt: at }]));
  if (debug) records.debug = { status: "open", input: debug, attempts: 0, updatedAt: at };
  const progress = JSON.stringify({ version: 1, chapters: { "12-melody-buzzer": records } });
  const s = settings ? JSON.stringify({ teacherMode: false, fakeBoard: true, explainGate: false, claudeApiKey: "", claudeModel: "", ...settings }) : "";
  await page.addInitScript(([key, value, settingsKey, settingsValue]) => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem(key, value);
      if (settingsValue) localStorage.setItem(settingsKey, settingsValue);
      sessionStorage.setItem("seeded", "1");
    }
  }, [KEY, progress, SETTINGS, s] as const);
}

/** 증상 1 (마지막 음이 계속 울림)을 고친 코드 */
const FIXED_1 = `from machine import Pin, PWM
import time

beeper = PWM(Pin(25))
beeper.freq(440)
beeper.duty(0)

notes = [262, 294, 330]
for hz in notes:
    beeper.freq(hz)
    beeper.duty(512)
    time.sleep(0.4)
beeper.duty(0)
`;

test("증상 하나를 고치면 잠깐 뒤 다음 증상으로 넘어간다", async ({ page }) => {
  await seed(page, { explanations: ["끄는 줄이 없어요"], saved: [true], programs: [{ code: FIXED_1 }] });
  await page.goto("/#/track/12-melody-buzzer/debug?device=fake");
  const tabs = page.getByRole("tablist", { name: "증상" });
  await expect(tabs.getByRole("tab").nth(0)).toHaveAttribute("aria-selected", "true");
  await page.getByTestId("judge-button").click();
  await expect(page.getByText("곧 증상 2로 넘어가요")).toBeVisible();
  await expect(tabs.getByRole("tab").nth(1)).toHaveAttribute("aria-selected", "true", { timeout: 5000 });
  await expect(page.getByTestId("symptom-advanced")).toContainText("증상 1을 고쳤어요");
  await expect(page.getByTestId("symptom-card")).toContainText("IndexError");
});

test("교사 모드에서는 증상마다 강사 정답을 펼쳐 볼 수 있다", async ({ page }) => {
  await seed(page, null, { teacherMode: true });
  await page.goto("/#/track/12-melody-buzzer/debug?device=fake");
  const tabs = page.getByRole("tablist", { name: "증상" });
  await tabs.getByRole("tab").nth(2).click();
  const answer = page.getByTestId("teacher-answer");
  await expect(answer).toBeVisible();
  await answer.getByRole("button", { name: "강사 정답" }).click();
  await expect(answer).toContainText("PWM(Pin(25))");
  await expect(answer.locator("[data-changed]").first()).toBeVisible();
});

test("학생 화면에는 강사 정답이 없다", async ({ page }) => {
  await seed(page, null);
  await page.goto("/#/track/12-melody-buzzer/debug?device=fake");
  await expect(page.getByTestId("symptom-card")).toBeVisible();
  await expect(page.getByTestId("teacher-answer")).toHaveCount(0);
});

test("잠긴 「다음」을 다섯 번 누르고 선생님 비밀번호를 넣으면 다음 단계가 열린다", async ({ page }) => {
  await seed(page, null);
  await page.goto("/#/track/12-melody-buzzer/debug?device=fake");
  const locked = page.getByTestId("next-locked");
  await expect(locked).toBeVisible();
  await expect(page.getByRole("link", { name: "다음" })).toHaveCount(0);
  for (let i = 0; i < 4; i++) await locked.click({ force: true }); // aria-disabled 라 Playwright 는 기다리기만 한다
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await locked.click({ force: true }); // aria-disabled 라 Playwright 는 기다리기만 한다
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("선생님 확인");
  await page.getByTestId("teacher-unlock-code").fill("1234");
  await dialog.getByRole("button", { name: "다음 단계 열기" }).click();
  await expect(dialog).toContainText("비밀번호가 달라요");
  await page.getByTestId("teacher-unlock-code").fill("6181");
  await dialog.getByRole("button", { name: "다음 단계 열기" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("선생님이 다음 단계를 열었어요")).toBeVisible();
  await page.getByRole("link", { name: "다음" }).click();
  await expect(page).toHaveURL(/12-melody-buzzer\/design/);
});
