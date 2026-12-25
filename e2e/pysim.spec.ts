import { expect, test, type Page } from "@playwright/test";

/*
 * 화면 속 보드가 진짜 코드로 움직인다 (src/pysim): 자율 프로젝트의 편집기 단계에서 「부품과 배선」 의 3D 모형을 실행하면
 * 완성 예시가 아니라 편집기에 지금 있는 코드가 브라우저 안의 MicroPython 으로 돌아 모형을 움직인다.
 * 그래서 코드를 고치면 모형도 고친 대로 움직인다.
 */

/** 시험 브라우저는 그래픽 가속이 없어 3D 가 꺼진다. 3D 시험에서만 켠다 (projects.spec.ts 와 같다) */
async function enable3D(page: Page) {
  test.setTimeout(150_000);
  await page.addInitScript(() => {
    localStorage.setItem("esp32-blocklab:3d", "on");
    localStorage.setItem("esp32-blocklab:settings", JSON.stringify({ teacherMode: true, fakeBoard: true }));
  });
}

/** 코드 모드에서 코드를 통째로 바꾼다 (자동 들여쓰기 없이 글 그대로 넣는다) */
async function replaceCode(page: Page, text: string) {
  await page.getByRole("tab", { name: "코드" }).click();
  await page.getByTestId("code-panel").locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Delete");
  await page.keyboard.insertText(text);
}

const program = (pressed: 0 | 1) => `from machine import Pin
import time

button = Pin(14, Pin.IN, Pin.PULL_UP)  # 버튼: 떼면 1, 누르면 0
led = Pin(26, Pin.OUT)  # LED → 26번

while True:
    if button.value() == ${pressed}:
        led.value(1)
    else:
        led.value(0)
    time.sleep(0.1)
`;

test("편집기 옆 3D 모형은 편집기의 내 코드로 움직인다: 조건을 뒤집으면 LED 도 반대로 켜진다", async ({ page }) => {
  await enable3D(page);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/#/track/mix-button-led/run");
  const kit = page.getByTestId("step-kit");
  await kit.getByRole("button", { name: /부품과 배선/ }).click();
  const view = kit.getByTestId("project-wiring-sim").getByTestId("wiring-3d");
  await expect(view).toBeVisible({ timeout: 30_000 });
  const source = kit.getByTestId("project-sim-source");
  await expect(source).toHaveAttribute("data-source", "code");
  await expect(source).toHaveText("지금 편집기의 내 코드로 움직여요.");
  const run = view.getByTestId("wiring-3d-run");

  // 시작 코드: 버튼을 누르지 않았으니 LED 는 꺼져 있다 (26번에 0 을 쓴다)
  await run.click();
  await expect(source).toHaveAttribute("data-state", "running", { timeout: 30_000 });
  await expect(source).toHaveAttribute("data-out", "26:0", { timeout: 10_000 });
  await run.click();
  await expect(run).toHaveAttribute("aria-pressed", "false");

  // 조건을 뒤집는다 (누르지 않았을 때 켜기). 편집기가 고친 코드를 넘겨 줄 때까지 잠깐 기다린다
  await replaceCode(page, program(1));
  await page.waitForTimeout(1500);
  await run.click();
  await expect(source).toHaveAttribute("data-state", "running", { timeout: 30_000 });
  await expect(source).toHaveAttribute("data-out", "26:1", { timeout: 10_000 });
  await run.click();

  // 쉬지 않고 도는 코드는 화면을 멈추지 않고, 멈췄다고 알린다
  // (맨 바깥의 while True 는 줄마다 쉬어 가게 바꿔 돌리므로 멈추지 않는다. 값으로 넘긴 함수 안의 반복은 그대로 돈다)
  await replaceCode(page, "def spin():\n    while True:\n        pass\n\nwork = spin\nwork()\n");
  await page.waitForTimeout(1500);
  await run.click();
  await expect(source).toHaveAttribute("data-state", "error", { timeout: 30_000 });
  await expect(source).toContainText("코드가 쉬지 않고 돌아서 멈췄어요");
  expect(errors).toEqual([]);
});
