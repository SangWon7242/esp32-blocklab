import { expect, test, type Page } from "@playwright/test";

/*
 * 피지컬 AI 트랙 P1 「색깔 카드로 켜는 불」 (lib-v1.14.0). 교사 모드 + 가짜 보드로 단계를 바로 연다.
 * 카메라는 색을 칠한 캔버스 영상으로 바꿔 끼운다 (실제 카메라 없이 가르치기 → 알아보기 → 보드로 보내기).
 */

async function teacher(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("esp32-blocklab:settings", JSON.stringify({ teacherMode: true, fakeBoard: true, explainGate: false, claudeApiKey: "", claudeModel: "" }));
  });
}

/** 캔버스 영상을 카메라로: window.__card(색) 으로 가운데 카드 색을 바꾼다 ("" 면 카드 없음) */
async function fakeCamera(page: Page) {
  await page.addInitScript(() => {
    const c = document.createElement("canvas");
    c.width = 640;
    c.height = 480;
    const g = c.getContext("2d")!;
    let card = "";
    const paint = () => {
      g.fillStyle = "#f0f0ea";
      g.fillRect(0, 0, 640, 480);
      if (card) {
        g.fillStyle = card;
        g.fillRect(220, 110, 200, 260);
      }
    };
    setInterval(paint, 40);
    paint();
    (window as unknown as { __card: (c: string) => void }).__card = (next: string) => { card = next; };
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: async () => c.captureStream(25) } });
  });
}

async function connectAndRun(page: Page) {
  await page.getByRole("button", { name: "보드 연결" }).click();
  await expect(page.getByTestId("device-status")).toHaveText("연결됨");
  await page.getByRole("button", { name: "내 코드로 보드 실행", exact: true }).click();
  await expect(page.getByText("실행에 성공했어요")).toBeVisible();
}

test("트랙 목록: 피지컬 AI 탭에 P1 · P2 · P3 이 있다", async ({ page }) => {
  await page.goto("/#/track?track=physical");
  await expect(page.getByRole("tab", { name: "피지컬 AI 트랙" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("chapter-card-51-color-card-light")).toContainText("색깔 카드로 켜는 불");
  await expect(page.getByTestId("chapter-card-52-arm-signal")).toContainText("팔 신호등");
  await expect(page.getByTestId("chapter-card-53-air-instrument")).toContainText("허공 악기");
});

test("몸 인식 밀대(P2): 자세 단추를 누르면 보드에 on_body(머리, 왼손, 오른손) 를 보낸다", async ({ page }) => {
  await teacher(page);
  await page.goto("/#/track/52-arm-signal/run-sliders");
  const panel = page.getByTestId("vision-panel");
  await expect(panel).toHaveAttribute("data-kind", "body");
  await connectAndRun(page);
  await panel.getByTestId("vision-preset-오른손 들기").click();
  await expect(panel.getByTestId("vision-log")).toContainText("on_body(70, 30, 90) 보냈어요");
  await panel.getByTestId("vision-preset-두 손 들기").click();
  await expect(panel.getByTestId("vision-log")).toContainText("on_body(70, 90, 90) 보냈어요");
});

test("손 높이 밀대(P3): 높이 단추를 누르면 보드에 on_hand(높이) 를 보낸다", async ({ page }) => {
  await teacher(page);
  await page.goto("/#/track/53-air-instrument/run-sliders");
  const panel = page.getByTestId("vision-panel");
  await expect(panel).toHaveAttribute("data-kind", "hand");
  await connectAndRun(page);
  await panel.getByTestId("vision-preset-높게").click();
  await expect(panel.getByTestId("vision-log")).toContainText("on_hand(90) 보냈어요");
  await expect(panel.getByTestId("vision-heights")).toHaveCount(0);
});

test("단추로 보내기: 실행으로 on_card 를 올린 뒤 카드 단추를 누르면 보드에 on_card(\"…\") 를 보낸다", async ({ page }) => {
  await teacher(page);
  await page.goto("/#/track/51-color-card-light/run-buttons");
  const panel = page.getByTestId("vision-panel");
  await expect(panel).toHaveAttribute("data-mode", "buttons");
  await panel.getByTestId("vision-send-red").click();
  await expect(panel.getByTestId("vision-log")).toContainText("보드 연결");
  await connectAndRun(page);
  await panel.getByTestId("vision-send-green").click();
  await expect(panel.getByTestId("vision-log")).toContainText('on_card("green") 보냈어요');
});

test("카메라: 카드마다 찰칵으로 가르치면 AI 가 알아보고 보드로 보낸다", async ({ page }) => {
  await teacher(page);
  await fakeCamera(page);
  await page.goto("/#/track/51-color-card-light/run-camera");
  await connectAndRun(page);
  const panel = page.getByTestId("vision-panel");
  await panel.getByTestId("vision-camera-on").click();
  const setCard = (color: string) => page.evaluate((c) => (window as unknown as { __card: (c: string) => void }).__card(c), color);
  for (const [id, color] of [["none", ""], ["red", "#d63030"], ["blue", "#1c7ed6"]] as const) {
    await setCard(color);
    await page.waitForTimeout(500);
    for (let i = 0; i < 3; i++) await panel.getByTestId(`vision-teach-${id}`).click();
  }
  await setCard("#e03131");
  await expect(panel.getByTestId("vision-guess")).toHaveAttribute("data-label", "red");
  await expect(panel.getByTestId("vision-log")).toContainText('on_card("red") 보냈어요');
  await setCard("");
  await expect(panel.getByTestId("vision-guess")).toHaveAttribute("data-label", "none");
});
