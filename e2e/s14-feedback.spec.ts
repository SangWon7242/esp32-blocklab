import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

/* S14(17장 초음파) 수업 피드백: 설계 미션/코드 탭 · 앞 미션 핀 이어 받기 · 디버깅 증상 살펴볼 곳 · 코드 빈칸 채우기 · 변수 칸 메뉴 */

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

test("성찰: 코드 조각을 빈칸에 옮겨 넣고 확인하면 맞은 칸은 고정, 틀린 칸은 빨갛게. 빼고 되돌리면 조각 표시도 돌아온다", async ({ page }) => {
  await seed(page, before(["problem", "analysis", "predict", "run", "readcheck", "mission", "debug", "design", "rewrite"]));
  await page.goto("/#/track/17-ultrasonic/reflect");
  const blanks = page.getByTestId("code-blanks");
  await expect(blanks).toBeVisible();
  await expect(page.getByLabel(/번 줄 설명$/)).toHaveCount(0);
  await expect(blanks.locator("input")).toHaveCount(0);
  const blank = (line: number) => page.getByLabel(`${line}번 줄 빈칸`, { exact: true });
  const piece = (text: string) => page.getByTestId("code-piece").filter({ hasText: new RegExp(`^${text.replace(/[.()]/g, "\\$&")}$`) });
  await expect(page.getByTestId("code-piece")).toHaveCount(6);

  // 5번 줄 echo 핀: 조각을 빈칸으로 끌어다 놓는다
  await piece("12, Pin.IN").dragTo(blank(5));
  await expect(blank(5)).toHaveText("12, Pin.IN");
  await expect(piece("12, Pin.IN")).toHaveAttribute("data-used", "true");
  // 틀린 조각: 11번 줄을 누르고 다른 조각
  const others = (await page.getByTestId("code-piece").allTextContents()).filter((t) => t !== "10" && t !== "12, Pin.IN");
  await blank(11).click();
  await piece(others[0]).click();
  await shot(page, "7-blanks-placed");
  await page.getByTestId("code-blanks-check").click();
  await expect(blank(5)).toHaveAttribute("data-state", "ok");
  await expect(blank(11)).toHaveAttribute("data-state", "wrong");
  await expect(blanks).toContainText("맞춤 1 / 6");

  // 빨간 칸을 누르면 조각이 빠져 조각 칸으로 돌아간다 → 맞는 조각을 넣는다
  await blank(11).click();
  await expect(blank(11)).toHaveText("\u00a0");
  await expect(piece(others[0])).not.toHaveAttribute("data-used");
  await piece("10").click();
  await expect(blank(11)).toHaveText("10");

  // Ctrl+Z 로 되돌리면 빈칸도 비고 조각의 「넣음」 표시도 사라진다
  await page.keyboard.press("ControlOrMeta+z");
  await expect(blank(11)).toHaveText("\u00a0");
  await expect(piece("10")).not.toHaveAttribute("data-used");
  await piece("10").click();
  await page.getByTestId("code-blanks-check").click();
  await expect(blank(11)).toHaveAttribute("data-state", "ok");
  await expect(blanks).toContainText("맞춤 2 / 6");
  await shot(page, "8-blanks-checked");
});

test("코드로 다시 쓰기 빈칸: 보기 조각을 넣고 바로 Ctrl+Z 로 되돌리면 조각의 「썼음」 표시도 사라진다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("esp32-blocklab:settings", JSON.stringify({ rewriteLevel: "blank", fakeBoard: true })));
  await seed(page, before(["problem", "analysis", "predict", "run", "readcheck", "mission", "debug", "design"]));
  await page.goto("/#/track/17-ultrasonic/rewrite");
  const chips = page.getByTestId("blank-choice");
  await expect(chips.first()).toBeVisible();
  const total = await chips.count();
  await page.locator(".cm-content").click();
  await chips.first().click();
  await expect(page.locator("[data-testid=blank-choice][data-used=true]")).toHaveCount(1);
  // 넣자마자 (편집기가 저장하기 전에) 되돌린다
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.locator("[data-testid=blank-choice][data-used=true]")).toHaveCount(0);
  await expect(page.getByTestId("blank-choices")).toContainText(`남은 빈칸 ${total}개`);
});

test("코드로 다시 쓰기 빈칸: ____ 대신 점선 빈칸 — 끌어 넣기 · 고른 칸에 넣기 · 눌러 빼기", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("esp32-blocklab:settings", JSON.stringify({ rewriteLevel: "blank", fakeBoard: true })));
  await seed(page, before(["problem", "analysis", "predict", "run", "readcheck", "mission", "debug", "design"]));
  await page.goto("/#/track/17-ultrasonic/rewrite");
  const chips = page.getByTestId("blank-choice");
  await expect(chips.first()).toBeVisible();
  const total = await chips.count();
  const slots = page.getByTestId("code-blank");
  await expect(slots).toHaveCount(total);
  // 밑줄 글자는 화면에 보이지 않는다
  await expect(page.locator(".cm-content")).not.toContainText("____");

  // 조각을 두 번째 빈칸으로 끌어 넣는다
  const second = slots.nth(1);
  const secondLabel = await second.getAttribute("aria-label");
  await chips.first().dragTo(second);
  const placed = page.getByRole("button", { name: secondLabel!, exact: true });
  await expect(placed).toHaveAttribute("data-filled", "true");
  await expect(page.locator("[data-testid=blank-choice][data-used=true]")).toHaveCount(1);

  // 마지막 빈칸을 고른 뒤 조각을 누르면 그 칸에 들어간다
  const last = slots.last();
  const lastLabel = await last.getAttribute("aria-label");
  await last.click();
  await expect(page.getByRole("button", { name: lastLabel!, exact: true })).toHaveAttribute("data-active", "true");
  await page.locator("[data-testid=blank-choice]:not([data-used])").first().click();
  await expect(page.getByRole("button", { name: lastLabel!, exact: true })).toHaveAttribute("data-filled", "true");
  await expect(page.locator("[data-testid=blank-choice][data-used=true]")).toHaveCount(2);

  // 넣은 조각을 누르면 빠진다
  await placed.click();
  await expect(placed).not.toHaveAttribute("data-filled", "true");
  await expect(page.locator("[data-testid=blank-choice][data-used=true]")).toHaveCount(1);
  await expect(page.getByTestId("blank-choices")).toContainText(`남은 빈칸 ${total - 1}개`);
  await shot(page, "9-rewrite-slots");
});
