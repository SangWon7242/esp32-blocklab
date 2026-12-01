import { afterEach, describe, expect, it } from "vitest";
import { changedEnough, handHeight, heightOf, heightsOf, mediapipeAssets, pickPoints, setMediapipePath } from "./pose";

describe("몸 인식 높이", () => {
  it("화면 위가 100, 아래가 0, 안 보이면 0", () => {
    expect(heightOf({ x: 0.5, y: 0, visible: true })).toBe(100);
    expect(heightOf({ x: 0.5, y: 1, visible: true })).toBe(0);
    expect(heightOf({ x: 0.5, y: 0.3, visible: true })).toBe(70);
    expect(heightOf({ x: 0.5, y: 0.3, visible: false })).toBe(0);
  });

  it("MediaPipe 점 33개에서 코(0) · 왼 손목(15) · 오른 손목(16)을 고르고, 흐린 점은 안 보이는 것으로", () => {
    const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.9, visibility: 0.9 }));
    lm[0] = { x: 0.5, y: 0.3, visibility: 0.99 };
    lm[15] = { x: 0.7, y: 0.1, visibility: 0.95 };
    lm[16] = { x: 0.3, y: 0.6, visibility: 0.2 };
    const p = pickPoints(lm);
    expect(heightsOf(p)).toEqual({ head: 70, left: 90, right: 0 });
    expect(handHeight(heightsOf(p))).toBe(90);
    expect(pickPoints(undefined)).toBeNull();
    expect(heightsOf(null)).toEqual({ head: 0, left: 0, right: 0 });
  });

  it("값이 3 넘게 바뀌어야 다시 보낸다", () => {
    expect(changedEnough(null, [70, 30, 30])).toBe(true);
    expect(changedEnough([70, 30, 30], [71, 32, 30])).toBe(false);
    expect(changedEnough([70, 30, 30], [70, 33, 30])).toBe(true);
  });
});

describe("MediaPipe 파일 주소", () => {
  afterEach(() => setMediapipePath(null));
  it("호스트가 폴더를 주면 그 아래, 아니면 공식 저장소(같은 판)", () => {
    expect(mediapipeAssets().wasm).toMatch(/cdn\.jsdelivr\.net\/npm\/@mediapipe\/tasks-vision@1\.2\.3\/wasm$/);
    setMediapipePath("/maker-day/mediapipe");
    expect(mediapipeAssets()).toEqual({ wasm: "/maker-day/mediapipe/wasm", model: "/maker-day/mediapipe/pose_landmarker_lite.task" });
  });
});
