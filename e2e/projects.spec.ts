import { expect, test, type Page } from "@playwright/test";

/*
 * 자율 프로젝트: 부품을 2~3개 고르면 그 부품으로 만드는 프로젝트가 나오고, 프로젝트는 수업과 같은 단계로 열린다.
 * 작업대에는 고른 부품이 확장 보드에 이어진 3D 회로가 뜨고, 「완성 예시 실행」 으로 움직여 볼 수 있다.
 */

/** 시험 브라우저는 그래픽 가속이 없어 3D 가 꺼진다. 3D 시험에서만 켠다 (track.spec.ts 와 같다) */
async function enable3D(page: Page) {
  test.setTimeout(90_000);
  await page.addInitScript(() => localStorage.setItem("esp32-blocklab:3d", "on"));
}

test("트랙 → 자율 프로젝트 → 그림 카드로 부품을 골라 프로젝트를 연다", async ({ page }) => {
  await page.goto("/#/track");
  await page.getByTestId("open-projects").click();
  const picker = page.getByTestId("project-picker");
  await expect(picker).toBeVisible();
  await expect(page.getByTestId("project-empty")).toBeVisible();

  // 부품은 그림 카드다 (글자만 있는 단추가 아니다)
  const sonar = page.getByTestId("project-part-ultrasonic");
  await expect(sonar.locator("svg, img").first()).toBeVisible();
  await sonar.click();
  await expect(sonar).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("project-part-servo").click();
  await expect(page.getByTestId("project-slot-ultrasonic")).toBeVisible();
  await expect(page.getByTestId("project-slot-servo")).toBeVisible();

  const row = page.getByTestId("project-row-mix-ultrasonic-servo");
  await expect(row).toBeVisible();
  await row.getByRole("link").first().click();
  await expect(page).toHaveURL(/#\/track\/mix-ultrasonic-servo$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("문");
  // 수업과 같은 학습 단계
  for (const id of ["problem", "analysis", "design", "predict", "run", "debug", "reflect"]) await expect(page.getByTestId(`step-row-${id}`)).toBeVisible();
});

test("프로젝트는 쓰는 부품 수(2개 · 3개)로 탭이 나뉜다", async ({ page }) => {
  await page.goto("/#/projects");
  for (const id of ["ultrasonic", "led"]) await page.getByTestId(`project-part-${id}`).click();
  // 둘을 고르면 2개 탭이 열리고, 3개 탭은 하나 더 고르라고 알려 준다
  await expect(page.getByTestId("project-tab-2")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("project-row-mix-ultrasonic-led")).toBeVisible();
  await page.getByTestId("project-tab-3").click();
  await expect(page.getByTestId("project-none-3")).toContainText("하나 더");

  // 셋째를 고르면 3개 탭으로 넘어가고, 둘만 쓰는 프로젝트는 2개 탭에 있다
  await page.getByTestId("project-part-servo").click();
  await expect(page.getByTestId("project-tab-3")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("project-row-mix-ultrasonic-led-servo")).toBeVisible();
  await expect(page.getByTestId("project-row-mix-ultrasonic-led")).toHaveCount(0);
  await page.getByTestId("project-tab-2").click();
  await expect(page.getByTestId("project-row-mix-ultrasonic-led")).toBeVisible();
  await expect(page.getByTestId("project-row-mix-ultrasonic-servo")).toBeVisible();
});

test("넷째 부품은 고를 수 없다", async ({ page }) => {
  await page.goto("/#/projects");
  for (const id of ["ultrasonic", "led", "servo"]) await page.getByTestId(`project-part-${id}`).click();
  await expect(page.getByTestId("project-part-buzzer")).toBeDisabled();
});

test("프로젝트 작업대: 고른 부품이 보드에 이어진 3D 회로가 뜨고 실행된다", async ({ page }) => {
  await enable3D(page);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/#/track/mix-soil-relay");
  const view = page.getByTestId("project-stage").getByTestId("wiring-3d");
  await expect(view).toBeVisible({ timeout: 30_000 });
  // 회로 보기로 시작하고, 확장 보드 + DevKit 을 그린다
  await expect(view.getByTestId("wiring-3d-mode-circuit")).toHaveAttribute("aria-pressed", "true");
  await expect(view).toHaveAttribute("data-drawn-boards", /expansion/, { timeout: 30_000 });

  // 실행해도 화면이 멈추지 않는다 (방 크기 객체가 매번 새로 만들어져 3D 가 끝없이 다시 지어지던 문제)
  await view.getByTestId("wiring-3d-run").click();
  await expect(view.getByTestId("wiring-3d-run")).toHaveAttribute("aria-pressed", "true");
  const serial = view.getByTestId("wiring-3d-serial");
  await expect(serial).toContainText("34번 아날로그");

  // 회로 보기에서 흙을 말리면 센서 값이 떨어진다
  await view.getByTestId("wiring-3d-controls").getByLabel("흙").fill("5");
  await expect.poll(async () => Number((await serial.locator("dd").first().innerText()).trim()), { timeout: 10_000 }).toBeLessThan(700);

  // 현장 보기 (화분 · 물통) 로 바꿔도 실행이 이어진다
  await view.getByTestId("wiring-3d-mode-site").click();
  await expect(view.getByTestId("wiring-3d-mode-site")).toHaveAttribute("aria-pressed", "true");
  await expect(view.getByTestId("wiring-3d-run")).toHaveAttribute("aria-pressed", "true");
  await expect(serial).toContainText("34번 아날로그");
  expect(errors).toEqual([]);
});

test("실행 단계: 편집기 옆 「부품과 배선」 에 3D 모형과 핀 연결표가 있다", async ({ page }) => {
  await enable3D(page);
  await page.addInitScript(() => localStorage.setItem("esp32-blocklab:settings", JSON.stringify({ teacherMode: true, fakeBoard: true })));
  await page.goto("/#/track/mix-button-led/run");
  const kit = page.getByTestId("step-kit");
  await kit.getByRole("button", { name: /부품과 배선/ }).click();
  await expect(kit.getByTestId("project-wiring-sim").getByTestId("wiring-3d")).toBeVisible({ timeout: 30_000 });
  await expect(kit.getByTestId("project-follow")).toHaveAttribute("data-following", "false");
  await expect(kit.getByTestId("project-pin-table")).toContainText("14번");
});

test("실물 따라가기: 가짜 보드로 실행하면 편집기 옆 3D 모형이 보드 값을 따라 움직인다", async ({ page }) => {
  await enable3D(page);
  await page.addInitScript(() => localStorage.setItem("esp32-blocklab:settings", JSON.stringify({ teacherMode: true, fakeBoard: true })));
  await page.goto("/#/track/mix-ultrasonic-led-servo/run");
  const kit = page.getByTestId("step-kit");
  await kit.getByRole("button", { name: /부품과 배선/ }).click();
  const view = kit.getByTestId("project-wiring-sim").getByTestId("wiring-3d");
  await expect(view).toBeVisible({ timeout: 30_000 });
  const follow = kit.getByTestId("project-follow");
  await expect(follow).toHaveAttribute("data-following", "false");

  await page.getByRole("button", { name: "보드 연결" }).first().click();
  await page.getByRole("button", { name: /내 코드로 보드 실행/ }).first().click();
  // 보드(가짜)가 값을 보내기 시작하면 모형이 스스로 돌기 시작하고, 따라가는 중이라고 알린다
  await expect(follow).toHaveAttribute("data-following", "true", { timeout: 15_000 });
  await expect(view.getByTestId("wiring-3d-run")).toHaveAttribute("aria-pressed", "true");
  const serial = view.getByTestId("wiring-3d-serial");
  // 보드가 보낸 거리(40 → 6 → 40cm)가 모형의 초음파 센서 값으로 들어온다
  await expect.poll(async () => parseFloat((await serial.locator("dd").first().innerText()).trim()), { timeout: 10_000 }).toBeLessThan(12);
  // 시연이 끝나면 따라가기를 멈춘다
  await expect(follow).toHaveAttribute("data-following", "false", { timeout: 20_000 });
});

test("폰으로 조작: QR 주소를 연 폰(다른 탭)이 센서가 되고, 둘째 폰은 무시되며, 끊으면 폰에 알린다", async ({ page, context }) => {
  await enable3D(page);
  await page.goto("/#/track/mix-ultrasonic-led-servo");
  const stage = page.getByTestId("project-stage");
  await expect(stage.getByTestId("wiring-3d")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("project-phone-open").click();
  const url = await page.getByTestId("project-phone-qr").getAttribute("data-url");
  expect(url).toMatch(/#\/phone\/mix-ultrasonic-led-servo\/[a-z0-9]{12,32}$/);

  const phone = await context.newPage();
  await phone.setViewportSize({ width: 390, height: 780 });
  await phone.goto(url!);
  await expect(phone.getByTestId("phone-controls")).toBeVisible();
  // 폰에는 프로젝트 이름과 조작 칸만 보인다
  await expect(phone.getByTestId("project-phone-view")).toContainText("폰으로 조작하기");
  // 폰이 이어지면 QR 창이 닫히고 모형이 스스로 돌기 시작한다
  await expect(page.getByTestId("project-phone-on")).toBeVisible();
  await expect(page.getByTestId("project-phone-dialog")).toBeHidden();
  await expect(stage.getByTestId("wiring-3d-run")).toHaveAttribute("aria-pressed", "true");

  const serial = stage.getByTestId("wiring-3d-serial");
  const reading = async () => parseFloat((await serial.locator("dd").first().innerText()).trim());
  await phone.getByTestId("phone-control-ultrasonic").locator("input").fill("6");
  await expect.poll(reading, { timeout: 10_000 }).toBeLessThan(8);
  await expect(phone.getByTestId("phone-state")).toHaveAttribute("data-on", "true");
  await phone.getByTestId("phone-control-ultrasonic").locator("input").fill("60");
  await expect.poll(reading, { timeout: 10_000 }).toBeGreaterThan(50);
  await expect(phone.getByTestId("phone-state")).toHaveAttribute("data-on", "false");

  // 둘째 폰이 같은 주소를 열어도 값이 들어가지 않는다
  const other = await context.newPage();
  await other.goto(url!);
  await expect(other.getByTestId("phone-controls")).toBeVisible();
  await other.getByTestId("phone-control-ultrasonic").locator("input").fill("5");
  await page.waitForTimeout(1200);
  expect(await reading()).toBeGreaterThan(50);

  await page.getByTestId("project-phone-stop").click();
  await expect(phone.getByTestId("phone-ended")).toBeVisible();
  await expect(page.getByTestId("project-phone-open")).toBeVisible();
});
