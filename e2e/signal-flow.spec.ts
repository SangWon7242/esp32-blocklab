import { expect, test } from "@playwright/test";

/*
 * 신호 흐름 (3D 시뮬레이션): 흐름 카드가 ① 전원 → ② 입력 → ③ 출력 → ④ GND 차례로 길을 보여 주고,
 * 알갱이가 차례대로 흐르며(카드의 지금 차례가 바뀐다) 「신호 흐름」 단추로 끄고 켤 수 있다 (다시 열어도 기억).
 */
test("3D: 신호 흐름 카드 · 차례대로 흐름 · 끄고 켜기", async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => { localStorage.setItem("esp32-blocklab:3d", "on"); localStorage.removeItem("esp32-blocklab:board"); });
  await page.goto("/#/track/14-light-sensor");
  const view = page.getByTestId("chapter-stage").getByTestId("wiring-3d");
  await expect(view).toHaveAttribute("data-drawn-boards", "plus", { timeout: 40_000 });

  await expect(view.getByTestId("wiring-3d-flow-toggle")).toHaveAttribute("aria-pressed", "false");
  await view.getByTestId("wiring-3d-flow-toggle").click();
  const card = view.getByTestId("wiring-3d-flow");
  await expect(card).toBeVisible();
  await expect(card.getByTestId("wiring-3d-flow-step-1")).toHaveAttribute("data-role", "power");
  await expect(card.getByTestId("wiring-3d-flow-step-2")).toContainText("조도 센서 모듈 AO → io34");
  await expect(card.getByTestId("wiring-3d-flow-step-3")).toContainText("io26 S → 저항 → LED 긴 다리");
  await expect(card.getByTestId("wiring-3d-flow-step-4")).toHaveAttribute("data-role", "ground");

  // 차례대로: 지금 흐르는 차례가 1 다음 2 로 넘어간다
  await expect(card.locator("[data-active=true]")).toHaveCount(1, { timeout: 10_000 });
  const first = await card.locator("[data-active=true]").getAttribute("data-testid");
  await expect.poll(async () => card.locator("[data-active=true]").getAttribute("data-testid"), { timeout: 8_000 }).not.toBe(first);

  // 끄기 → 카드가 사라지고, 다시 열어도 꺼진 채
  const toggle = view.getByTestId("wiring-3d-flow-toggle");
  await toggle.click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(view).toHaveAttribute("data-drawn-boards", "plus", { timeout: 40_000 });
  await expect(view.getByTestId("wiring-3d-flow-toggle")).toHaveAttribute("aria-pressed", "false");
  await expect(view.getByTestId("wiring-3d-flow")).toHaveCount(0);
  await view.getByTestId("wiring-3d-flow-toggle").click();
  await expect(view.getByTestId("wiring-3d-flow")).toBeVisible();
});
