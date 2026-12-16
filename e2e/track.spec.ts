import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { parse } from "yaml";

const KEY = "esp32-blocklab:v1";

/** 앞 단계들을 끝낸 기록으로 시작한다 (첫 로드 때만 깐다 — 화면에서 저장한 것을 덮지 않게) */
async function seedDone(page: Page, chapterId: string, stepIds: string[]) {
  const records = Object.fromEntries(
    stepIds.map((id) => [id, { status: "done", input: {}, attempts: 0, updatedAt: "2026-10-14T00:00:00.000Z" }]),
  );
  const progress = JSON.stringify({ version: 1, chapters: { [chapterId]: records } });
  await page.addInitScript(([key, value]) => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem(key, value);
      sessionStorage.setItem("seeded", "1");
    }
  }, [KEY, progress] as const);
}

/** 챕터 10 단계 수: YAML 단계 + 성찰 앞에 붙는 「코드로 다시 쓰기」(rewrite) 한 단계 */
const ch10 = parse(readFileSync(new URL("../content/chapters/10-auto-door/chapter.yaml", import.meta.url), "utf8")) as { parts: { steps: unknown[] }[] };
const CH10_STEPS = ch10.parts.reduce((n, p) => n + p.steps.length, 0) + 2; // + 코드로 다시 쓰기 · 고장 난 코드 고치기
const ch10At = (n: number) => `${n} / ${CH10_STEPS}`;

const stepRow = (page: Page, id: string) => page.getByTestId(`step-row-${id}`);
const completeButton = (page: Page) => page.getByRole("button", { name: "완료", exact: true });

test("챕터 목록 → 챕터 10 → 첫 단계 글 쓰고 완료 → 둘째 단계가 열린다", async ({ page }) => {
  await page.goto("/#/");
  await page.getByRole("link", { name: "트랙", exact: true }).click();
  await page.getByRole("tab", { name: "교과 융합 트랙" }).click();
  const card = page.getByTestId("chapter-card-10-auto-door");
  await expect(card).toContainText("다가가면 열리는 자동문");
  await card.getByRole("link", { name: /시작하기/ }).click();

  await expect(page).toHaveURL(/#\/track\/10-auto-door$/);
  await expect(stepRow(page, "problem")).toHaveAttribute("data-state", "open");
  await expect(stepRow(page, "analysis")).toHaveAttribute("data-state", "locked");

  await stepRow(page, "problem").getByRole("link").click();
  await expect(page.getByTestId("step-position")).toHaveText(ch10At(1));
  await expect(completeButton(page)).toBeDisabled();
  const boxes = page.getByRole("textbox");
  await expect(boxes).toHaveCount(3);
  await boxes.nth(0).fill("센서로 사람을 본다");
  await boxes.nth(1).fill("1m 쯤");
  await expect(completeButton(page)).toBeDisabled();
  await boxes.nth(2).fill("몇 초 뒤에");
  await completeButton(page).click();
  await expect(page.getByText("완료한 단계예요")).toBeVisible();

  await page.getByRole("link", { name: "다음" }).click();
  await expect(page).toHaveURL(/#\/track\/10-auto-door\/analysis$/);
  await expect(page.getByTestId("step-position")).toHaveText(ch10At(2));

  // 조건 분석: 세 칸 → 예시 답 보기 → 체크 하나 이상이어야 완료
  const analysis = page.getByRole("textbox");
  await expect(page.getByRole("button", { name: "예시 답 보기" })).toBeDisabled();
  await analysis.nth(0).fill("거리");
  await analysis.nth(1).fill("몇 cm");
  await analysis.nth(2).fill("문 열기");
  await page.getByRole("button", { name: "예시 답 보기" }).click();
  await expect(page.getByTestId("analysis-answer")).toContainText("몇 cm부터 열 것인지");
  await expect(completeButton(page)).toBeDisabled();
  await page.getByLabel("그것이 몇 cm 떨어져 있는지").check();
  await completeButton(page).click();
  await expect(page.getByText("완료한 단계예요")).toBeVisible();

  // 새로 고쳐도 기록이 남아 있다
  await page.getByRole("link", { name: "다가가면 열리는 자동문" }).click();
  await expect(page).toHaveURL(/#\/track\/10-auto-door$/);
  await page.reload();
  await expect(stepRow(page, "problem")).toHaveAttribute("data-state", "done");
  await expect(stepRow(page, "analysis")).toHaveAttribute("data-state", "done");
  await expect(stepRow(page, "predict")).toHaveAttribute("data-state", "open");
});

test("잠긴 단계로 바로 가면 챕터로 돌아가며 알려 준다", async ({ page }) => {
  await page.goto("/#/track/10-auto-door/reflect");
  await expect(page).toHaveURL(/#\/track\/10-auto-door$/);
  // 끝내야 할 첫 단계를 이름으로 알려 준다 (아무것도 안 했으면 첫 단계)
  await expect(page.getByText(/^「.+」 단계를 먼저 끝내 주세요$/)).toBeVisible();
});

test("읽기 체크: 틀리면 힌트, 고쳐서 맞히면 완료", async ({ page }) => {
  await seedDone(page, "10-auto-door", ["problem", "analysis", "predict", "run1"]);
  await page.goto("/#/track/10-auto-door/readcheck1");
  await expect(page.getByTestId("step-position")).toHaveText(ch10At(5));
  await expect(page.getByTestId("code-panel")).toContainText("trig = Pin(13, Pin.OUT)");

  const q0 = page.getByTestId("readcheck-q-0");
  await expect(page.getByRole("button", { name: "확인" })).toBeDisabled();
  await q0.getByLabel("echo").check();
  await page.getByTestId("readcheck-q-1").getByRole("textbox").fill("999"); // 메아리를 못 들으면 999
  await page.getByTestId("readcheck-q-2").getByRole("textbox").fill("10"); // 580 // 58
  await page.getByRole("button", { name: "확인" }).click();

  await expect(q0).toContainText("다시 생각해 보세요");
  await expect(q0).toContainText("힌트: trig 는 trigger(방아쇠)");
  await expect(page.getByTestId("readcheck-q-1")).toContainText("맞았어요");
  await expect(completeButton(page)).toBeDisabled();

  await q0.getByLabel("trig").check();
  await page.getByRole("button", { name: "확인" }).click();
  await expect(q0).toContainText("맞았어요");
  await expect(page.getByText("확인 2번").or(page.getByText("모두 맞았어요"))).toBeVisible();
  await completeButton(page).click();
  await expect(page.getByText("완료한 단계예요")).toBeVisible();

  const saved = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), KEY)) ?? "{}");
  expect(saved.chapters["10-auto-door"].readcheck1).toMatchObject({ status: "done", attempts: 2 });
});

test("읽기 체크: 코드 줄 번호를 눌러 줄 문항에 답한다", async ({ page }) => {
  await seedDone(page, "01-led", ["problem", "analysis", "predict", "run"]);
  await page.goto("/#/track/01-led/readcheck");
  await page.getByTestId("readcheck-q-0").getByRole("textbox").fill("1");
  await page.getByTestId("readcheck-q-1").getByLabel("led.value(0)").check();
  await page.getByTestId("code-panel").locator(".cm-lineNumbers .cm-gutterElement", { hasText: /^8$/ }).click();
  await expect(page.getByTestId("line-answer-2")).toHaveText("고른 줄: 8번");
  await page.getByRole("button", { name: "확인" }).click();
  await expect(page.getByText("모두 맞았어요")).toBeVisible();
  await expect(completeButton(page)).toBeEnabled();
});

test("설정: 내보내기 JSON 에 진행 기록이 들어 있다", async ({ page }) => {
  await page.goto("/#/track/10-auto-door/problem");
  const boxes = page.getByRole("textbox");
  await boxes.nth(0).fill("내보내기 확인용 답");
  await boxes.nth(1).fill("나");
  await boxes.nth(2).fill("다");
  await completeButton(page).click();

  await page.getByRole("link", { name: "설정" }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "내보내기" }).click()]);
  const text = await readFile(await download.path(), "utf8");
  const data = JSON.parse(text);
  expect(data.version).toBe(1);
  expect(data.chapters["10-auto-door"].problem.status).toBe("done");
  expect(text).toContain("내보내기 확인용 답");
});

test("선택 편집기 단계만 건너뛸 수 있고, 교사 모드면 자유 코딩에서 정답 코드를 연다", async ({ page }) => {
  // 필수 편집기 단계(설계)는 건너뛰기가 없다 — 판정을 통과해야 끝난다 (§8.3)
  await seedDone(page, "10-auto-door", ["problem", "analysis", "predict", "run1", "readcheck1", "mission1", "debug1", "design", "run2", "readcheck2", "mission2"]);
  await page.goto("/#/track/10-auto-door/design");
  await expect(page.getByText("1. 우리말 설계도의 빈칸 채우기")).toBeVisible();
  await expect(page.getByRole("link", { name: /정답 코드 열기/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "건너뛰기" })).toHaveCount(0);

  // 선택 단계(디버깅 ②)는 건너뛸 수 있다
  await page.goto("/#/track/10-auto-door/debug2");
  await page.getByRole("button", { name: "건너뛰기" }).click();
  await expect(page.getByText("완료한 단계예요")).toBeVisible();
  await expect(page.getByRole("link", { name: "다음" })).toBeVisible();

  await page.getByRole("link", { name: "설정" }).click();
  await page.getByLabel("교사 모드").click();
  await page.goto("/#/track/10-auto-door/design");
  await page.getByRole("link", { name: "정답 코드 열기 (step2_door.py)" }).click();
  await expect(page).toHaveURL(/#\/lab\?code=10-auto-door\/step2_door\.py$/);
  await expect(page.getByTestId("code-panel")).toContainText("def get_distance():");
});

test("설정: 교사 모드면 모든 단계가 열리고 예시 답이 바로 보인다", async ({ page }) => {
  await page.goto("/#/settings");
  await page.getByLabel("교사 모드").click();
  await page.goto("/#/track/10-auto-door");
  // 설정은 새로 고쳐도 남는다
  await page.reload();
  await expect(stepRow(page, "reflect")).toHaveAttribute("data-state", "open");
  await stepRow(page, "analysis").getByRole("link").click();
  await expect(page.getByTestId("analysis-answer")).toContainText("앞에 무언가 있는지");
  await expect(page.getByRole("button", { name: "예시 답 보기" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "대조했어요" })).toBeDisabled();
});

test("설정: 가짜 보드를 켜면 자유 코딩이 가짜 장치로 연결된다, 잘못된 파일 불러오기는 알려 준다", async ({ page }) => {
  await page.goto("/#/settings");
  await page.getByLabel("가짜 보드").click();
  await page.getByTestId("import-file").setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from("{\"version\": 2}") });
  await expect(page.getByText(/불러오지 못했어요: 지원하지 않는 버전/)).toBeVisible();

  await page.getByRole("link", { name: "자유 코딩" }).click();
  await page.getByRole("button", { name: "보드 연결", exact: true }).click();
  await expect(page.getByTestId("device-status")).toHaveText("연결됨");
});

test("localStorage 가 막힌 브라우저에서도 트랙이 열리고, 저장할 수 없다고 한 번 알려 준다", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { configurable: true, get() { throw new DOMException("blocked", "SecurityError"); } });
  });
  await page.goto("/#/track/10-auto-door/problem");
  const boxes = page.getByRole("textbox");
  await boxes.nth(0).fill("가");
  await expect(page.getByText("이 브라우저에서는 기록을 저장할 수 없어요")).toHaveCount(1);
  await boxes.nth(1).fill("나");
  await boxes.nth(2).fill("다");
  await completeButton(page).click();
  await expect(page.getByText("완료한 단계예요")).toBeVisible();
  await page.getByRole("link", { name: "다음" }).click();
  await expect(page.getByTestId("step-position")).toHaveText(ch10At(2));

  await page.getByRole("link", { name: "설정" }).click();
  await expect(page.getByText(/저장이 막혀 있어/)).toBeVisible();
});

test("단계 화면: 안내 칸을 접으면 활동 칸이 넓어지고, 새로 고쳐도 접힌 채로 남는다", async ({ page }) => {
  await page.goto("/#/track/10-auto-door/problem");
  const guide = page.getByTestId("step-guide");
  const activity = page.getByTestId("step-activity");
  const toggle = page.getByTestId("guide-toggle");
  await expect(guide).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const before = (await activity.boundingBox())!.width;

  await toggle.click();
  await expect(guide).toBeHidden();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  const after = (await activity.boundingBox())!.width;
  expect(after).toBeGreaterThan(before + 300);

  await page.reload();
  await expect(page.getByTestId("step-guide")).toBeHidden();
  await page.getByTestId("guide-toggle").click();
  await expect(page.getByTestId("step-guide")).toBeVisible();
});

test("챕터 화면: 소개 탭에 표지 그림·준비물이 보이고, 작업대는 3D 배선이 먼저, 「그림」 을 누르면 배선도가 나온다", async ({ page }) => {
  // 시험 브라우저는 그래픽 가속이 없어 3D 가 꺼지므로(느린 기기 보호) 이 시험에서만 켠다
  await page.addInitScript(() => localStorage.setItem("esp32-blocklab:3d", "on"));
  await page.goto("/#/track/01-led");
  // 처음에는 단계 탭 — 소개 탭으로 바꾸면 표지와 준비물
  await expect(page.getByTestId("chapter-steps")).toBeVisible();
  await expect(page.getByTestId("chapter-intro")).toBeHidden();
  await page.getByRole("tab", { name: "소개" }).click();
  await expect(page.getByTestId("chapter-cover").locator("svg[role=img]")).toBeVisible();
  await expect(page.getByTestId("material-chips")).toContainText("220Ω 저항");
  // 작업대: 3D 가 먼저 (배선도 그림은 아직 없다)
  const wiring = page.getByTestId("chapter-wiring");
  await expect(wiring.getByTestId("wiring-3d")).toBeVisible();
  await expect(wiring.getByTestId("illustration")).toHaveCount(0);
  await wiring.getByTestId("wiring-view-picture").click();
  await expect(wiring.getByTestId("illustration").locator("svg[role=img]")).toBeVisible();
  // 배선 탭: 3D 로 돌아오면 연결 목록이 옆 칸에
  await wiring.getByTestId("wiring-view-3d").click();
  await page.getByRole("tab", { name: "배선" }).click();
  await expect(page.getByTestId("chapter-wiring-info")).toContainText("LED 긴 다리");
});

test("3D 조립 순서: 보드 놓기부터 한 단계씩 넘기고, 단계마다 이을 선이 글로 나온다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("esp32-blocklab:3d", "on"));
  await page.goto("/#/track/03-traffic-light");
  const wiring = page.getByTestId("chapter-wiring");
  await wiring.getByTestId("wiring-3d-steps").click();
  const card = wiring.getByTestId("wiring-3d-step");
  await expect(card).toContainText("1 /");
  await expect(card).toContainText("보드와 브레드보드");
  await wiring.getByTestId("wiring-3d-step-next").click();
  await expect(card).toContainText("2 /");
  await expect(card).toContainText("선:");
  await card.getByRole("button", { name: "조립 순서 닫기" }).click();
  await expect(card).toHaveCount(0);
});

test("조립 안전: 위험한 챕터는 배선 탭에 경고, 조립 순서는 「USB 를 뺐어요」 뒤에 넘어간다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("esp32-blocklab:3d", "on"));
  await page.goto("/#/track/07-fan");
  await page.getByRole("tab", { name: "배선" }).click();
  const notice = page.getByTestId("chapter-wiring-info").getByTestId("safety-notice");
  await expect(notice).toHaveAttribute("data-level", "danger");
  await expect(notice).toContainText("USB 를 먼저 빼고 조립해요");
  const wiring = page.getByTestId("chapter-wiring");
  await wiring.getByTestId("wiring-3d-steps").click();
  const card = wiring.getByTestId("wiring-3d-step");
  await expect(card.getByTestId("wiring-3d-safety-gate")).toBeVisible();
  await expect(wiring.getByTestId("wiring-3d-step-next")).toBeDisabled();
  await page.keyboard.press("ArrowRight");
  await expect(card).toContainText("1 /");
  await card.getByTestId("wiring-3d-safety-ok").check();
  await wiring.getByTestId("wiring-3d-step-next").click();
  await expect(card).toContainText("2 /");
  // 경고가 없는 챕터는 띠도 없다
  await page.goto("/#/track/01-led");
  await page.getByRole("tab", { name: "배선" }).click();
  await expect(page.getByTestId("safety-notice")).toHaveCount(0);
});

test("융합 챕터 3D: 현장 보기가 먼저, 회로 보기로 바꾸면 조립 순서가 나온다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("esp32-blocklab:3d", "on"));
  await page.goto("/#/track/10-auto-door");
  const wiring = page.getByTestId("chapter-wiring");
  await expect(wiring.getByTestId("wiring-3d-mode-site")).toHaveAttribute("aria-pressed", "true");
  await expect(wiring.getByTestId("wiring-3d-steps")).toHaveCount(0);
  await wiring.getByTestId("wiring-3d-mode-circuit").click();
  await expect(wiring.getByTestId("wiring-3d-mode-circuit")).toHaveAttribute("aria-pressed", "true");
  await expect(wiring.getByTestId("wiring-3d-steps")).toBeVisible();
});

test("핀 배치도: 3D 에서 열면 보드 그림과 한글 설명, Esc 로 닫힌다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("esp32-blocklab:3d", "on"));
  await page.goto("/#/track/01-led");
  const wiring = page.getByTestId("chapter-wiring");
  await wiring.getByTestId("wiring-3d-pinout-open").click();
  const dialog = wiring.getByTestId("wiring-3d-pinout");
  await expect(dialog).toContainText("핀 배치도");
  await expect(dialog).toContainText("마음껏 쓰는 핀");
  await expect(dialog.getByTestId("wiring-3d-pinout-info")).toContainText("핀에 마우스를 올려 보세요");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("원리 카드, 실행 단계의 이렇게 되면 성공과 코드 설명(누르면 원본 코드에서 그 줄 표시)", async ({ page }) => {
  await seedDone(page, "01-led", ["problem", "analysis", "predict"]);
  await page.goto("/#/track/01-led");
  await page.getByRole("tab", { name: "원리" }).click();
  const principle = page.getByTestId("chapter-principle");
  await expect(principle).toContainText("HIGH");
  await expect(principle.locator("svg[role=img]")).toBeVisible();
  await principle.getByRole("button", { name: "원리" }).click();
  await expect(principle).not.toContainText("HIGH");

  await page.getByRole("tab", { name: "단계" }).click();
  await stepRow(page, "run").getByRole("link").click();
  await expect(page.getByTestId("step-expected")).toContainText("이렇게 되면 성공");
  await expect(page.getByTestId("step-expected")).toContainText("LED에 불이 들어오고");

  const notes = page.getByTestId("code-notes-panel");
  await expect(notes.getByTestId("code-notes")).toHaveCount(0);
  await notes.getByRole("button", { name: /코드 설명/ }).click();
  const note = notes.getByTestId("code-note-3");
  await expect(note).toContainText("3번 줄");
  await note.click();
  await expect(note).toHaveAttribute("aria-pressed", "true");
  await expect(notes.getByTestId("code-panel").locator(".cm-lint-focus")).toContainText("led = Pin(26, Pin.OUT)");
  await notes.getByTestId("code-note-5").click();
  await expect(notes.getByTestId("code-panel").locator(".cm-lint-focus")).toContainText("led.value(1)");
});

test("안내 칸 그림: 크게 보기를 누르면 큰 창에 그림이 나오고 Esc 로 닫힌다", async ({ page }) => {
  await page.goto("/#/track/10-auto-door/problem");
  await page.getByTestId("step-guide").getByTestId("illustration-zoom").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("문에는 눈이 없어요");
  await expect(dialog.locator("svg[role=img]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("배선 그림 크게 보기: 3D 장면이 있으면 창에서 3D 시뮬레이션이 먼저, 「그림」 으로 바꾸면 배선도", async ({ page }) => {
  // 시험 브라우저는 그래픽 가속이 없어 3D 가 꺼지므로 이 시험에서만 켠다
  await page.addInitScript(() => localStorage.setItem("esp32-blocklab:3d", "on"));
  await page.goto("/#/track/03-traffic-light/problem");
  const kit = page.getByTestId("step-kit");
  await kit.getByRole("button", { name: "부품과 배선" }).click();
  await kit.getByTestId("illustration-zoom").click();
  const dialog = page.getByTestId("illustration-dialog");
  await expect(dialog.getByTestId("illustration-view-3d")).toHaveAttribute("aria-selected", "true");
  await expect(dialog.getByTestId("wiring-3d")).toBeVisible();
  await dialog.getByTestId("illustration-view-picture").click();
  await expect(dialog.locator("svg[role=img]")).toBeVisible();
  await expect(dialog.getByTestId("wiring-3d")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("그래픽 가속이 없는 기기: 3D 대신 배선도 그림이 작업대에 바로 보인다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("esp32-blocklab:3d", "off"));
  await page.goto("/#/track/01-led");
  const wiring = page.getByTestId("chapter-wiring");
  await expect(wiring.getByTestId("illustration").locator("svg[role=img]")).toBeVisible();
  await expect(wiring.getByTestId("wiring-3d")).toHaveCount(0);
  await expect(wiring.getByTestId("wiring-view-3d")).toHaveCount(0);
});
