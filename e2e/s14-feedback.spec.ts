import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

/* S14(17장 초음파) 수업 피드백: 설계 미션/코드 탭 · 앞 미션 핀 이어 받기 · 디버깅 증상 살펴볼 곳 · 설명 조각 퍼즐 · 변수 칸 메뉴 */

const KEY = "esp32-blocklab:v1";
const SHOTS = process.env.S14_SHOTS;
const missionCode = readFileSync(new URL("../content/chapters/17-ultrasonic/mission_near_led.py", import.meta.url), "utf8");

async function seed(page: Page, inputs: Record<string, Record<string, unknown>>) {
  const at = "2026-12-10T00:00:00.000Z";
  const records = Object.fromEntries(Object.entries(inputs).map(([id, input]) => [id, { status: "done", input, attempts: 1, updatedAt: at }]));
  const progress = JSON.stringify({ version: 1, chapters: { "17-ultrasonic": records } });
  await page.addInitScript(([key, value]) => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem(key, value);
      sessionStorage.setItem("seeded", "1");
    }
  }, [KEY, progress] as const);
}

const before = (ids: string[], extra: Record<string, Record<string, unknown>> = {}) => ({ ...Object.fromEntries(ids.map((id) => [id, {}])), ...extra });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false }); };

test("설계: 미션 탭(빈칸 · 번역표) → 코드 탭(블록 조립), 앞 미션에서 27번에 꽂은 LED 가 블록에 이어진다", async ({ page }) => {
  const led27 = missionCode.replace("led = Pin(26, Pin.OUT)", "led = Pin(27, Pin.OUT)");
  await seed(page, before(["problem", "analysis", "predict", "run", "readcheck", "debug"], { mission: { program: { code: led27 }, passed: true } }));
  await page.goto("/#/track/17-ultrasonic/design?device=fake");

  await expect(page.getByTestId("design-tab-mission")).toHaveAttribute("data-state", "active");
  await expect(page.getByTestId("design-blanks")).toContainText("앞 미션의 기준");
  await shot(page, "1-design-mission-tab");
  await page.getByLabel("6번 줄 빈칸").fill("15");
  await page.getByLabel("7번 줄 빈칸").fill("30");
  await page.getByLabel("9번 줄 빈칸").fill("500");
  await button(page, "빈칸 확인").click();
  await expect(page.getByText("빈칸을 모두 채웠어요")).toBeVisible();
  await expect(page.getByTestId("design-table")).toContainText("if d < 15: · elif d < 30: · else:");
  await expect(page.getByTestId("design-table")).toContainText("led = Pin(27, Pin.OUT)");
  await shot(page, "2-design-table");
  await button(page, "확인했어요").click();

  // 코드 탭으로 넘어가 작업대가 활동 칸을 다 쓴다
  await expect(page.getByTestId("design-tab-code")).toHaveAttribute("data-state", "active");
  await expect(page.getByTestId("design-blanks")).toBeHidden();
  const host = page.getByTestId("blockly-host");
  await expect(host.locator(".blocklyMainBackground")).toBeVisible();
  expect((await host.boundingBox())!.height).toBeGreaterThan(400);
  const pins = await page.evaluate(() => {
    type F = { getValue(): unknown; getText(): string };
    type B = { type: string; getField(n: string): F | null };
    const ws = (window as unknown as { __blocklabWorkspace: { getAllBlocks(o: boolean): B[] } }).__blocklabWorkspace;
    return ws.getAllBlocks(false).filter((b) => b.type === "esp_pin_setup").map((b) => `${b.getField("VAR")?.getText()}=${b.getField("PIN")?.getValue()}`);
  });
  expect(pins).toContain("led=27");
  await shot(page, "3-design-code-tab");

  // 변수 칸 메뉴: 이 블록만 새 이름 / 모든 블록에서 이름 바꾸기
  // 흩어 둔 자리가 무작위라 다른 블록에 가릴 수 있어 칸의 메뉴를 바로 연다 (학생이 칸을 누른 것과 같다)
  await page.evaluate(() => {
    type F = { showEditor(): void };
    type B = { type: string; getField(n: string): F | null };
    const ws = (window as unknown as { __blocklabWorkspace: { getAllBlocks(o: boolean): B[] } }).__blocklabWorkspace;
    ws.getAllBlocks(false).find((b) => b.type === "esp_pin_setup")!.getField("VAR")!.showEditor();
  });
  await expect(page.getByText("이 블록만 새 이름으로…")).toBeVisible();
  await expect(page.getByText("모든 블록에서 'led' 이름 바꾸기…")).toBeVisible();
  await page.waitForTimeout(400);
  if (SHOTS) await page.locator(".blocklyDropDownDiv").screenshot({ path: `${SHOTS}/4-variable-menu.png` });
  await page.keyboard.press("Escape");

  // 미션 탭으로 돌아갔다 와도 작업판은 그대로
  await page.getByTestId("design-tab-mission").click();
  await expect(page.getByTestId("design-blanks")).toBeVisible();
  await page.getByTestId("design-tab-code").click();
  await expect(host.locator(".blocklyMainBackground")).toBeVisible();
});

test("디버깅: 증상 셋이 서로 다르고 살펴볼 곳(선 · 코드 줄)이 보인다", async ({ page }) => {
  await seed(page, before(["problem", "analysis", "predict", "run", "readcheck", "mission"]));
  await page.goto("/#/track/17-ultrasonic/debug?device=fake");
  const tabs = page.getByRole("tablist", { name: "증상" });
  await expect(tabs).toContainText("Echo 핀 번호");
  await expect(tabs).toContainText("거리 공식");
  await expect(tabs).toContainText("VCC 전원 선");
  const card = page.getByTestId("symptom-card");
  await expect(card).toContainText("999 만 계속");
  await expect(page.getByTestId("symptom-focus")).toContainText("살펴볼 곳 · 코드");
  await shot(page, "5-debug-1");
  await tabs.getByRole("tab").nth(1).click();
  await expect(card).toContainText("두 배");
  await expect(card).toContainText("cm = t // 29");
  await shot(page, "6-debug-2");
  await tabs.getByRole("tab").nth(2).click();
  await expect(page.getByTestId("symptom-focus")).toContainText("살펴볼 곳 · 선");
});

test("성찰: 설명 조각을 골라 놓고 확인하면 맞은 조각은 고정, 틀린 조각은 꾸러미로", async ({ page }) => {
  await seed(page, before(["problem", "analysis", "predict", "run", "readcheck", "mission", "debug", "design", "rewrite"]));
  await page.goto("/#/track/17-ultrasonic/reflect");
  const puzzle = page.getByTestId("line-puzzle");
  await expect(puzzle).toBeVisible();
  await expect(page.getByLabel(/번 줄 설명$/)).toHaveCount(0);
  const slot = (line: number) => page.getByLabel(`${line}번 줄 설명 칸`, { exact: true });

  // 끌어 놓기: 6번 줄(led)
  await page.getByTestId("puzzle-card").filter({ hasText: "26번 핀을 경고 LED" }).dragTo(slot(6));
  await expect(slot(6)).toContainText("26번 핀을 경고 LED");
  // 맞는 조각: 4번 줄(trig)
  await page.getByTestId("puzzle-card").filter({ hasText: "13번 핀을 초음파를 쏘는 핀" }).click();
  await slot(4).click();
  // 틀린 조각: 5번 줄에 0.5초 조각
  await page.getByTestId("puzzle-card").filter({ hasText: "0.5초 쉬고" }).click();
  await slot(5).click();
  await shot(page, "7-puzzle-placed");
  await page.getByTestId("puzzle-check").click();
  await expect(slot(4).getByLabel("맞음")).toBeVisible();
  await expect(slot(6).getByLabel("맞음")).toBeVisible();
  await expect(slot(5)).toContainText("다시 생각해 보세요");
  await expect(puzzle).toContainText("맞춤 2 / 12");
  await shot(page, "8-puzzle-checked");
});
