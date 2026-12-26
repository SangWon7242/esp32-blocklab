import { expect, test, type Page } from "@playwright/test";

/*
 * 체험 월드 (전체 화면 3D 체험):
 *   - 수업 화면 위에 덮어 열고, 나오면 하던 자리(편집기 · 보드 연결) 그대로
 *   - 모든 정규 수업과 체험 수업에서 장면과 미션을 연다
 *   - 실제 보드가 보낸 줄만 따라 움직이고, 끊기면 끊겼다고 알린다
 *   - 좁은 화면에서도 단추가 화면 안에 있다
 */

type World = {
  setMode(mode: string): void;
  store: { getState(): { running: boolean; devices: { kind: string; echo?: number; pin?: number }[]; sim: { outputs: { servo: Record<number, number> }; inputs: { distance: Record<number, number> } } | null } };
  runtime: { facts: Record<string, number | boolean | string> };
  link: { start(info: object): void; line(line: unknown): void; end(result: object): void };
  parse(body: string): unknown;
};

async function setup(page: Page, settings: Record<string, unknown> = {}) {
  await page.addInitScript((s) => {
    localStorage.setItem("esp32-blocklab:3d", "on");
    localStorage.setItem("esp32-blocklab:settings", JSON.stringify({ teacherMode: true, fakeBoard: true, ...s }));
  }, settings);
}

const world = (page: Page) => page.getByTestId("world");

test("챕터 화면: 「체험 월드」 를 누르면 화면을 덮어 열리고 ESC 로 닫힌다", async ({ page }) => {
  test.slow();
  await setup(page);
  await page.goto("/#/track/01-led");
  await page.getByTestId("world-start").click();
  // 처음 여는 월드는 화면 묶음을 받아 오는 데 시간이 걸린다
  await expect(world(page)).toHaveAttribute("data-world", "lighthouse", { timeout: 30_000 });
  await expect(world(page).locator("canvas")).toBeVisible({ timeout: 30_000 });
  // 들어오면 화면 속 보드에서 완성 예시가 바로 돈다 (실제 보드는 건드리지 않는다)
  await expect(world(page)).toHaveAttribute("data-mode", "example");
  await expect(world(page)).toHaveAttribute("data-running", "true", { timeout: 30_000 });
  await expect(page.getByTestId("world-mission")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(world(page)).toHaveCount(0);
  // 길이 바뀌지 않았다: 밑의 챕터 화면이 그대로
  await expect(page.getByTestId("chapter-start")).toBeVisible();
});

test("회로와 현장 모형 수업에서 체험 월드를 열고 닫는다", async ({ page }) => {
  test.setTimeout(90_000);
  await setup(page);
  // 전용 월드
  await page.goto("/#/track/10-auto-door");
  await expect(page.getByTestId("world-start")).toHaveAttribute("data-kind", "world");
  await expect(page.getByTestId("world-start")).toContainText("체험 월드");
  for (const id of ["03-traffic-light","40-crosswalk"]) {
    await page.goto("/#/track/"+id);
    await expect(page.getByTestId("world-start")).toHaveAttribute("data-kind", "world");
    await page.getByTestId("world-start").click();
    await expect(world(page)).toHaveAttribute("data-world", id, { timeout: 30_000 });
    await expect(world(page)).toHaveAttribute("data-running","true",{timeout:30000});
    await expect(world(page).getByTestId("world-mission")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(world(page)).toHaveCount(0);
  }
});

test("단계 화면: 편집기를 덮어 열고, 내 코드 · 실제 보드 모드를 고른 뒤 나와도 편집기가 그대로", async ({ page }) => {
  test.setTimeout(90_000);
  await setup(page);
  await page.goto("/#/track/10-auto-door/run2?device=fake");
  await page.getByTestId("world-start").click();
  await expect(world(page)).toHaveAttribute("data-world", "store-door");
  await expect(world(page).locator("canvas")).toBeVisible({ timeout: 30_000 });
  for (const mode of ["example", "code", "real"]) await expect(page.getByTestId(`world-mode-${mode}`)).toBeEnabled();

  // 내 코드: 편집기의 지금 코드를 화면 속 보드에서 돌린다 (모드를 바꾸면 멈춘 채로 시작)
  await page.getByTestId("world-mode-code").click();
  await expect(world(page)).toHaveAttribute("data-running", "false");
  await page.getByTestId("world-run").click();
  await expect(world(page)).toHaveAttribute("data-running", "true");
  await expect(page.getByTestId("world-py-error")).toHaveCount(0);

  // 실제 보드: 연결 전에는 실행할 수 없다. 고르는 것만으로는 보드에 아무것도 보내지 않는다
  await page.getByTestId("world-mode-real").click();
  await expect(page.getByTestId("world-board")).toContainText("보드 연결 안 됨");
  await expect(page.getByTestId("world-run")).toBeDisabled();
  await page.getByTestId("world-board").getByRole("button", { name: "연결" }).click();
  await expect(page.getByTestId("world-board")).toContainText("보드 연결됨");
  await page.getByTestId("world-run").click();
  // 가짜 보드는 값을 보내지 않는다 → 그렇다고 알리고, 예시처럼 움직이지 않는다
  await expect(world(page)).toHaveAttribute("data-link", "fake");
  await expect(page.getByTestId("world-hint")).toContainText("가짜 보드");

  // 가짜 보드의 실행은 바로 끝난다: 끝난 뒤에는 멈춤 · 비상 정지 단추가 없고, 모드를 다시 고를 수 있다
  // (도는 동안의 잠금 · 비상 정지 안내는 boardLine.test.ts · worldLink.test.ts 가 검증한다)
  await expect(page.getByTestId("world-board")).toContainText("보드 연결됨");
  await expect(page.getByTestId("world-estop")).toHaveCount(0);
  await expect(page.getByTestId("world-mode-example")).toBeEnabled();

  await page.getByTestId("world-exit").click();
  await expect(world(page)).toHaveCount(0);
  await expect(page.locator(".cm-content").first()).toContainText("servo");
});

test("실제 보드: 보드가 보낸 줄만 따라 움직이고, 줄이 끊기면 끊겼다고 알린다", async ({ page }) => {
  test.setTimeout(90_000);
  await setup(page);
  await page.goto("/#/world/10-auto-door");
  await expect(world(page).locator("canvas")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => Boolean((window as unknown as { __world?: World }).__world?.store.getState().sim));
  await page.evaluate(() => {
    const W = (window as unknown as { __world: World }).__world;
    W.setMode("real");
  });
  await expect(world(page)).toHaveAttribute("data-mode", "real");
  await expect(world(page)).toHaveAttribute("data-link", "idle");

  // 실행은 시작했지만 첫 줄이 오기 전: 장면도 미션도 쉰다 (본 적 없는 값으로 판정하지 않는다). 3초가 지나도 안 오면 그렇다고 알린다
  await page.evaluate(() => (window as unknown as { __world: World }).__world.link.start({ session: "quiet123", fake: false, linked: true }));
  await expect(world(page)).toHaveAttribute("data-link", "starting");
  expect(await page.evaluate(() => (window as unknown as { __world: World }).__world.store.getState().running)).toBe(false);
  await expect(world(page)).toHaveAttribute("data-link", "silent", { timeout: 8_000 });
  await expect(page.getByTestId("world-hint")).toContainText("값이 오지 않아요");
  await page.evaluate(() => (window as unknown as { __world: World }).__world.link.end({ stopped: true, error: false, safeAsked: false, safe: null }));

  // 보드가 「거리 10cm, 서보 180도」 를 0.1초마다 보낸다 (메아리 580µs = 10cm, 듀티 8118 = 180도)
  await page.evaluate(() => {
    const w = window as unknown as { __world: World; __feed?: number };
    const W = w.__world;
    const echo = W.store.getState().devices.find((d) => d.kind === "ultrasonic")!.echo;
    W.link.start({ session: "test1234", fake: false, linked: true });
    let seq = 0;
    w.__feed = window.setInterval(() => { W.link.line(W.parse(`1|test1234|${seq}|${seq * 100}|u${echo}=580;p4=50,8118`)); seq += 1; }, 100);
  });
  await expect(world(page)).toHaveAttribute("data-link", "live");
  expect(await page.evaluate(() => (window as unknown as { __world: World }).__world.store.getState().running)).toBe(true);
  await page.getByTestId("world-debug-toggle").click();
  const table = page.getByTestId("world-debug-table");
  await expect(table).toContainText("서보 4번");
  await expect(table).toContainText("180 도");
  await expect(table).toContainText("명령");
  await expect(table).toContainText("10 cm");
  await expect(table).toContainText("잰 값");
  expect(await page.evaluate(() => (window as unknown as { __world: World }).__world.store.getState().sim!.outputs.servo[4])).toBe(180);

  // 다른 실행(세션)의 줄은 버린다: 서보가 0 으로 돌아가지 않는다
  await page.evaluate(() => { const W = (window as unknown as { __world: World }).__world; W.link.line(W.parse("1|old00000|999|99900|p4=50,1638")); });
  expect(await page.evaluate(() => (window as unknown as { __world: World }).__world.store.getState().sim!.outputs.servo[4])).toBe(180);

  // 줄이 끊기면 1.6초 뒤 「끊김」 — 마지막 값을 지금 값처럼 말하지 않는다
  await page.evaluate(() => window.clearInterval((window as unknown as { __feed: number }).__feed));
  await expect(world(page)).toHaveAttribute("data-link", "stale", { timeout: 6_000 });
  await expect(page.getByTestId("world-hint")).toContainText("끊겼어요");
  // 끊긴 동안에는 장면 · 미션이 쉰다 (오래된 값으로 시간을 세지 않는다)
  expect(await page.evaluate(() => (window as unknown as { __world: World }).__world.store.getState().running)).toBe(false);

  // 실행이 끝나면
  await page.evaluate(() => (window as unknown as { __world: World }).__world.link.end({ stopped: true, error: false, safeAsked: false, safe: null }));
  await expect(world(page)).toHaveAttribute("data-link", "ended");
  await expect(page.getByTestId("world-hint")).toContainText("멈췄다고 답했어요");
});

test("관련 있는 장면이 있는 수업만 전용 월드로, 없으면 그 수업의 현장 모형으로 연다", async ({ page }) => {
  test.setTimeout(120_000);
  await setup(page);
  const cases: [string, string][] = [
    ["49-auto-blind", "classroom-blind"],
    ["mix-light-servo", "classroom-blind"],
    ["mix-ultrasonic-servo", "parking-gate"],
    ["mix-flame-buzzer", "fire-alarm"],
    // 흙이 마르면 물 주는 펌프 · 흙으로 서보: 차단기 · 화재와 관련이 없다 → 그 프로젝트의 현장 모형
    ["mix-soil-relay", "legacy"],
    ["mix-soil-servo", "legacy"],
    ["03-traffic-light", "03-traffic-light"],
  ];
  for (const [chapter, expected] of cases) {
    await page.goto(`/#/world/${chapter}`);
    // 처음 여는 월드는 화면 묶음을 받아 오는 데 시간이 걸린다
    await expect(world(page), chapter).toHaveAttribute("data-world", expected, { timeout: 30_000 });
    await expect(world(page).locator("canvas").first(), chapter).toBeVisible({ timeout: 30_000 });
  }
  // 현장 모형이 있는 프로젝트는 회로가 아니라 현장부터
  await page.goto("/#/world/mix-soil-relay");
  await expect(page.getByRole("button", { name: "현장" })).toHaveAttribute("aria-pressed", "true", { timeout: 30_000 });
});

for (const [width, height] of [[1366, 768], [1280, 720], [1024, 700], [390, 800]] as const) {
  test(`${width}×${height}: 단추와 칸이 화면 안에 있고 서로 가리지 않는다`, async ({ page }) => {
    // GPU 없는 시험 기기에서는 3D 를 그리느라 화면 읽기가 느리다
    test.setTimeout(120_000);
    await setup(page);
    await page.setViewportSize({ width, height });
    await page.goto("/#/world/10-auto-door");
    await expect(world(page).locator("canvas")).toBeVisible({ timeout: 30_000 });
    await page.getByTestId("world-debug-toggle").click();
    for (const id of ["world-exit", "world-run", "world-mode-example", "world-mode-real", "world-mission", "world-shot", "world-debug-toggle", "world-debug"]) {
      const box = await page.getByTestId(id).boundingBox();
      expect(box, id).not.toBeNull();
      expect(box!.x, `${id} 왼쪽`).toBeGreaterThanOrEqual(0);
      expect(box!.y, `${id} 위`).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width, `${id} 오른쪽`).toBeLessThanOrEqual(width + 0.5);
      expect(box!.y + box!.height, `${id} 아래`).toBeLessThanOrEqual(height + 0.5);
    }
    // 누를 단추는 다른 칸에 가려지지 않는다 (가운데를 찍으면 그 단추가 나온다)
    for (const id of ["world-exit", "world-run", "world-shot", "world-debug-toggle"]) {
      const hit = await page.getByTestId(id).evaluate((el) => {
        const r = el.getBoundingClientRect();
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return Boolean(top && (top === el || el.contains(top)));
      });
      expect(hit, `${id} 가 가려졌다`).toBe(true);
    }
  });
}

type GameWorld = World & { link: { start(o: object): void; line(l: unknown): void }; parse(s: string): unknown };
const factOf = (page: Page) => (id: string) => page.evaluate((k) => (window as unknown as { __world: World }).__world.runtime.facts[k], id);
/** 실제 보드가 0.1초마다 보내는 줄을 흉내 낸다. 멈추는 함수를 돌려준다 */
async function feedBoard(page: Page, session: string, items: string) {
  await page.evaluate(() => (window as unknown as { __world: World }).__world.setMode("real"));
  await expect(world(page)).toHaveAttribute("data-mode", "real");
  await page.evaluate(([id, body]) => {
    const w = window as unknown as { __world: GameWorld; __feed: number };
    w.__world.link.start({ session: id, fake: false, linked: true });
    let seq = 0;
    w.__feed = window.setInterval(() => { seq += 1; w.__world.link.line(w.__world.parse(`1|${id}|${seq}|${100 * seq}|${body}`)); }, 100);
  }, [session, items]);
  return () => page.evaluate(() => window.clearInterval((window as unknown as { __feed: number }).__feed));
}

test("조이스틱 주행장: 방향키로 달리고, 실제 보드에서는 코드가 읽은 축만 따른다", async ({ page }) => {
  test.setTimeout(90_000);
  await setup(page);
  await page.goto("/#/world/19-joystick");
  await expect(world(page)).toHaveAttribute("data-running", "true", { timeout: 30_000 });
  const fact = factOf(page);
  await expect(page.getByTestId("world-banner")).toContainText("출발");
  await page.keyboard.down("ArrowRight");
  await expect.poll(() => fact("carX"), { timeout: 15_000 }).toBeGreaterThan(15);
  await page.keyboard.up("ArrowRight");
  await expect.poll(() => fact("carSpeed"), { timeout: 10_000 }).toBe(0);

  // 보드가 X · Y 를 모두 보낸다: 위로 민 만큼 위로 간다. 값이 끊기면 선다
  let stop = await feedBoard(page, "drive123", "a36=2048;a39=0");
  await expect.poll(() => fact("carZ"), { timeout: 15_000 }).toBeLessThan(80);
  await stop();
  await expect(world(page)).toHaveAttribute("data-link", "stale", { timeout: 8000 });
  await expect.poll(() => fact("carSpeed"), { timeout: 10_000 }).toBe(0);

  // X 만 읽는 코드: 읽지 않은 Y 를 지어내지 않고, 핸들로 쓴다는 것을 알린다
  stop = await feedBoard(page, "drive456", "a36=2048");
  await expect(page.getByTestId("world-banner")).toContainText("X 만 읽어요", { timeout: 10_000 });
  expect(await fact("carSpeed")).toBe(0);
  await stop();
});

test("구름 섬 비행: 앞을 들면 떠오르고 평평하면 높이를 지키며 숙이면 내려온다. 실제 보드에서는 잰 각도로 난다", async ({ page }) => {
  test.setTimeout(90_000);
  await setup(page);
  await page.goto("/#/world/16-tilt-pir");
  await expect(world(page)).toHaveAttribute("data-running", "true", { timeout: 30_000 });
  const fact = factOf(page);
  await expect(page.getByTestId("world-banner")).toContainText("이륙");
  expect(await fact("far")).toBe(0);
  await expect(page.getByTestId("gyro-pad")).toBeVisible();
  await page.keyboard.down("ArrowUp");
  await expect.poll(() => fact("height"), { timeout: 15_000 }).toBeGreaterThan(110);
  await page.keyboard.up("ArrowUp");
  // 평평하게 두면 그 높이에서 난다
  let last = -1;
  await expect.poll(async () => { const h = Number(await fact("height")), moved = Math.abs(h - last); last = h; return moved; }, { timeout: 10_000, intervals: [500] }).toBeLessThan(1);
  expect(last).toBeGreaterThan(100);
  await page.keyboard.down("ArrowDown");
  await expect.poll(() => fact("height"), { timeout: 15_000 }).toBeLessThan(60);
  await page.keyboard.up("ArrowDown");
  // 손을 놓고 있으면 끝까지 갈 수 없다: 다시 하기가 나오고, 누르면 새 판이다
  await expect(page.getByTestId("world-again")).toBeVisible({ timeout: 60_000 });
  await page.getByTestId("world-again").click();
  await expect.poll(() => fact("far")).toBe(0);
  expect(await fact("lives")).toBe(3);

  const stop = await feedBoard(page, "fly12345", "g=20,0");
  await expect.poll(() => fact("far"), { timeout: 15_000 }).toBeGreaterThan(20);
  await stop();
});

test("실험 조작으로 분류 경로를 바꾸고 실제 보드 모드에서는 가상 입력을 숨긴다",async({page})=>{
 test.slow();
 await setup(page);
 await page.goto("/#/track/56-sorting-gate");
 await page.getByTestId("world-start").click();
 const pad=page.getByTestId("field-pad");
 await expect(pad).toBeVisible({timeout:30000});
 const shot=page.getByTestId("world-shot");
 await expect(shot).toContainText("작품 확대",{timeout:15000});
 for(const name of ["캔","종이","플라스틱"]){
 if(name==="종이"){
 await shot.click();
 await expect(shot).toContainText("현장");
 await expect(page.getByTestId("world-readings")).toContainText("캔");
 }
 await pad.getByRole("button",{name,exact:true}).click();
 await expect(page.getByTestId("world-readings")).toContainText(name);
 }
 await expect(page.getByTestId("world-mission-status")).toHaveAttribute("data-status","done");
 await page.evaluate(()=> (window as unknown as {__world:World}).__world.setMode("real"));
 await expect(pad).toHaveCount(0);
});
