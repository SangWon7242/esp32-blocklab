import { beforeEach, describe, expect, it } from "vitest";
import { extractFeatures, FEATURE_SIZE, meanRgb, predict, Steady, type Example, type Rgb } from "./classifier";
import { addExample, clearExamples, countOf, examplesOf, MAX_PER_CARD, resetVisionMemory } from "./store";
import { cameraErrorCode } from "./camera";

/** 48×48 단색 + 약간의 흔들림(조명) */
function patch(rgb: Rgb, seed = 1, jitter = 18): Uint8ClampedArray {
  const out = new Uint8ClampedArray(48 * 48 * 4);
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * jitter;
  for (let i = 0; i < 48 * 48; i++) {
    out[i * 4] = rgb[0] + rnd();
    out[i * 4 + 1] = rgb[1] + rnd();
    out[i * 4 + 2] = rgb[2] + rnd();
    out[i * 4 + 3] = 255;
  }
  return out;
}

const CARDS: Record<string, Rgb> = { red: [210, 40, 40], yellow: [235, 200, 40], green: [40, 160, 70], blue: [40, 90, 210] };
const WALL: Rgb = [235, 235, 230];

function taught(): Example[] {
  const ex: Example[] = [];
  for (const [label, rgb] of Object.entries(CARDS)) for (const seed of [1, 2, 3]) ex.push({ label, f: extractFeatures(patch(rgb, seed)) });
  for (const seed of [1, 2, 3]) ex.push({ label: "none", f: extractFeatures(patch(WALL, seed)) });
  return ex;
}

describe("카드 분류기", () => {
  it("특징은 56칸이고 합이 1, 평균 색은 세 숫자", () => {
    const f = extractFeatures(patch(CARDS.red));
    expect(f).toHaveLength(FEATURE_SIZE);
    expect(f.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
    const [r, g, b] = meanRgb(patch(CARDS.red, 1, 0));
    expect([r, g, b]).toEqual([210, 40, 40]);
  });

  it("3장씩 배운 색을 다른 조명 흔들림에서도 맞히고, 벽은 「카드 없음」", () => {
    const ex = taught();
    for (const [label, rgb] of Object.entries(CARDS)) {
      const p = predict(ex, extractFeatures(patch(rgb, 99, 26)));
      expect(p.label).toBe(label);
      expect(p.confidence).toBeGreaterThan(0.6);
    }
    expect(predict(ex, extractFeatures(patch(WALL, 42))).label).toBe("none");
  });

  it("배우지 않은 색은 확신이 낮아 잘 모르겠어요(null). 배운 것이 없으면 모른다", () => {
    const p = predict(taught(), extractFeatures(patch([150, 60, 200], 7)));
    expect(p.label).toBeNull();
    expect(p.best).not.toBeNull();
    expect(predict([], extractFeatures(patch(CARDS.red)))).toEqual({ label: null, best: null, confidence: 0 });
  });
});

describe("Steady", () => {
  it("같은 결과가 세 번 이어져야 굳고, 굳은 것과 같으면 다시 알리지 않는다", () => {
    const s = new Steady(3);
    expect(s.push("red")).toBeUndefined();
    expect(s.push("red")).toBeUndefined();
    expect(s.push("red")).toBe("red");
    expect(s.push("red")).toBeUndefined();
    expect(s.push("blue")).toBeUndefined();
    expect(s.push("red")).toBeUndefined();
    expect(s.push(null)).toBeUndefined();
    expect(s.push(null)).toBeUndefined();
    expect(s.push(null)).toBeNull();
  });
});

/** 시험 환경(node)에는 localStorage 가 없어 작은 것을 둔다 */
const mem = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), clear: () => mem.clear() },
});

describe("예시 저장", () => {
  beforeEach(() => {
    localStorage.clear();
    resetVisionMemory();
  });

  it("챕터마다 따로 두고, 카드마다 최근 것만 남기며, 새로 불러도 남는다", () => {
    const f = extractFeatures(patch(CARDS.red));
    for (let i = 0; i < MAX_PER_CARD + 3; i++) addExample("51-a", "red", f);
    addExample("51-a", "blue", f);
    expect(countOf("51-a", "red")).toBe(MAX_PER_CARD);
    expect(examplesOf("99-b")).toEqual([]);
    resetVisionMemory();
    expect(countOf("51-a", "blue")).toBe(1);
    clearExamples("51-a", ["red"]);
    expect(countOf("51-a", "red")).toBe(0);
    expect(countOf("51-a", "blue")).toBe(1);
    clearExamples("51-a");
    expect(examplesOf("51-a")).toEqual([]);
  });

  it("깨진 저장 값은 버린다", () => {
    localStorage.setItem("esp32-blocklab:vision:v1", JSON.stringify({ "51-a": [{ label: "red", f: [1, 2] }, "x"] }));
    expect(examplesOf("51-a")).toEqual([]);
  });
});

describe("카메라 오류", () => {
  it("허락 거절 · 없음 · 사용 중을 구분한다", () => {
    expect(cameraErrorCode(new DOMException("", "NotAllowedError"))).toBe("denied");
    expect(cameraErrorCode(new DOMException("", "NotFoundError"))).toBe("missing");
    expect(cameraErrorCode(new DOMException("", "NotReadableError"))).toBe("busy");
  });
});

describe("물건 이름 (56장 쓰레기 분류기)", () => {
  it("물건은 우리말 이름, 물건 장의 none 은 「물건 없음」, 카드 장은 그대로", async () => {
    const { cardLabel, visionNoun, CARD_SWATCH } = await import("./store");
    expect(cardLabel("can")).toBe("캔");
    expect(cardLabel("plastic", true)).toBe("플라스틱");
    expect(cardLabel("none", true)).toBe("물건 없음");
    expect(cardLabel("none")).toBe("카드 없음");
    expect(cardLabel("red")).toBe("빨강 카드");
    expect(visionNoun(["can", "paper", "none"])).toBe("물건");
    expect(visionNoun(["red", "none"])).toBe("카드");
    expect(CARD_SWATCH.paper).toMatch(/^#/);
  });

  it("vision.cards 는 색깔 카드와 물건을 받는다 (모르는 이름은 걸린다)", async () => {
    const { VisionSchema } = await import("@/track/schema");
    expect(VisionSchema.safeParse({ mode: "camera", cards: ["can", "paper", "plastic", "none"] }).success).toBe(true);
    expect(VisionSchema.safeParse({ mode: "buttons", cards: ["red", "can"] }).success).toBe(true);
    expect(VisionSchema.safeParse({ mode: "buttons", cards: ["glass"] }).success).toBe(false);
  });
});
