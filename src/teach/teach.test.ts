import { beforeEach, describe, expect, it } from "vitest";
import { lastDataLine, numDistance, onLabelLine, parseDataLine, predictNumbers, scaleTo100, to100, type NumExample } from "./numbers";
import { bandLevels, loudness, PeakWindow, sampleShape, SAMPLE_SOUNDS, soundShape, SOUND_FEATURES } from "./sound";
import { SENSOR_FEATURES, labelColor } from "./inputs";
import { micErrorCode, MIC_ERROR_MESSAGES } from "./mic";
import { addTeachExample, clearTeachExamples, MAX_PER_LABEL, resetTeachMemory, teachExamples, undoTeachExample } from "./store";

describe("눈금 맞추기 (0~100점)", () => {
  it("범위의 처음 · 끝 · 가운데", () => {
    const temp = SENSOR_FEATURES[0];
    expect(to100(0, temp)).toBe(0);
    expect(to100(40, temp)).toBe(100);
    expect(to100(20, temp)).toBe(50);
  });
  it("범위 밖은 0 · 100 에 붙인다", () => {
    expect(to100(-5, SENSOR_FEATURES[0])).toBe(0);
    expect(to100(5000, SENSOR_FEATURES[2])).toBe(100);
  });
  it("숫자 셋을 한 번에", () => {
    expect(scaleTo100([20, 50, 4095], SENSOR_FEATURES)).toEqual([50, 50, 100]);
  });
  it("범위가 0 이면 0 점 (나누기 0 없음)", () => {
    expect(to100(3, { name: "x", min: 1, max: 1 })).toBe(0);
  });
  it("그대로 재면 빛 숫자만 중요해지고, 눈금을 맞추면 온도도 같이 본다", () => {
    // 온도 10도 차이 vs 빛 50 차이
    const a = [20, 50, 1000], hot = [30, 50, 1000], dim = [20, 50, 1050];
    expect(numDistance(a, hot, SENSOR_FEATURES, false)).toBeLessThan(numDistance(a, dim, SENSOR_FEATURES, false));
    expect(numDistance(a, hot, SENSOR_FEATURES, true)).toBeGreaterThan(numDistance(a, dim, SENSOR_FEATURES, true));
  });
});

describe("숫자 kNN", () => {
  const ex: NumExample[] = [
    { label: "쾌적", v: [23, 45, 1200] },
    { label: "쾌적", v: [24, 50, 1100] },
    { label: "쾌적", v: [22, 40, 1300] },
    { label: "덥다", v: [31, 70, 1200] },
    { label: "덥다", v: [32, 75, 1150] },
    { label: "덥다", v: [30, 65, 1250] },
    { label: "어둡다", v: [23, 45, 3600] },
    { label: "어둡다", v: [24, 48, 3800] },
    { label: "어둡다", v: [22, 44, 3500] },
  ];
  it("예시가 없으면 모른다", () => {
    expect(predictNumbers([], [24, 45, 1200], SENSOR_FEATURES)).toEqual({ label: null, best: null, confidence: 0, neighbors: [] });
  });
  it("가까운 무리의 이름을 고른다", () => {
    expect(predictNumbers(ex, [24, 46, 1180], SENSOR_FEATURES).label).toBe("쾌적");
    expect(predictNumbers(ex, [31, 72, 1200], SENSOR_FEATURES).label).toBe("덥다");
    expect(predictNumbers(ex, [23, 46, 3700], SENSOR_FEATURES).label).toBe("어둡다");
  });
  it("가까운 이웃 셋을 가까운 차례로 돌려준다", () => {
    const p = predictNumbers(ex, [31, 72, 1200], SENSOR_FEATURES);
    expect(p.neighbors).toHaveLength(3);
    expect(p.neighbors.every((n) => n.label === "덥다")).toBe(true);
    expect(p.neighbors[0].d).toBeLessThanOrEqual(p.neighbors[1].d);
    expect(p.confidence).toBeGreaterThan(0.8);
  });
  it("모든 무리에서 멀면 잘 모르겠어요 (best 는 남는다)", () => {
    const p = predictNumbers(ex, [5, 5, 100], SENSOR_FEATURES);
    expect(p.label).toBeNull();
    expect(p.best).not.toBeNull();
  });
  it("눈금을 안 맞추면 빛이 비슷한 더운 순간을 쾌적이라고 착각한다", () => {
    const few: NumExample[] = [{ label: "쾌적", v: [23, 45, 1200] }, { label: "덥다", v: [32, 75, 1300] }];
    const now = [31, 72, 1205];
    expect(predictNumbers(few, now, SENSOR_FEATURES, { k: 1, scaled: true }).best).toBe("덥다");
    expect(predictNumbers(few, now, SENSOR_FEATURES, { k: 1, scaled: false }).best).toBe("쾌적");
  });
  it("표가 같으면 가장 가까운 예시의 이름", () => {
    const two: NumExample[] = [{ label: "덥다", v: [30, 60, 1000] }, { label: "쾌적", v: [24, 45, 1000] }];
    expect(predictNumbers(two, [25, 45, 1000], SENSOR_FEATURES).best).toBe("쾌적");
  });
});

describe("보드 숫자 줄", () => {
  it("print(\"data\", numbers) 가 찍는 줄 (리스트)", () => {
    expect(parseDataLine("data [24, 45, 1800]")).toEqual([24, 45, 1800]);
    expect(parseDataLine("data [24, 45, 1800]\r", 3)).toEqual([24, 45, 1800]);
    expect(parseDataLine("data [24, 45]", 3)).toBeNull();
    expect(parseDataLine("data []")).toBeNull();
  });
  it("print(\"data\", t, h, light) 꼴도", () => {
    expect(parseDataLine("data 24 45 1800")).toEqual([24, 45, 1800]);
    expect(parseDataLine("data 24.5 45.0 1800\r")).toEqual([24.5, 45, 1800]);
    expect(parseDataLine("  data, 24, 45, 1800 ")).toEqual([24, 45, 1800]);
    expect(parseDataLine("data -3 10 0")).toEqual([-3, 10, 0]);
  });
  it("다른 줄 · 숫자가 아닌 칸 · 개수가 다른 줄은 null", () => {
    expect(parseDataLine("온도 24")).toBeNull();
    expect(parseDataLine("data")).toBeNull();
    expect(parseDataLine("data 24 abc 1800")).toBeNull();
    expect(parseDataLine("datas 24 45 1800")).toBeNull();
    expect(parseDataLine("data 24 45", 3)).toBeNull();
    expect(parseDataLine("data 24 45 1800", 3)).toEqual([24, 45, 1800]);
  });
  it("여러 줄 출력에서 마지막 숫자 줄", () => {
    expect(lastDataLine("AI 를 기다려요\r\ndata 24 45 1800\r\ndata 25 46 1700\r\n", 3)).toEqual([25, 46, 1700]);
    expect(lastDataLine("안녕\r\n", 3)).toBeNull();
  });
  it("보드에 보내는 한 줄은 이름을 글자로 감싼다", () => {
    expect(onLabelLine("덥다")).toBe('on_label("덥다")');
    expect(onLabelLine('a"b')).toBe('on_label("a\\"b")');
  });
});

describe("소리 모양", () => {
  const RATE = 48000, FFT = 2048;
  const silentFreq = () => new Float32Array(FFT / 2).fill(-110);

  it("소리 크기: 조용하면 0, 가장 크면 100", () => {
    expect(loudness(new Float32Array(256))).toBe(0);
    expect(loudness(new Float32Array(256).fill(1))).toBe(100);
    expect(loudness(new Float32Array(256).fill(0.03))).toBeGreaterThan(40);
    expect(loudness([])).toBe(0);
  });
  it("휘파람(한 음 2000Hz)은 높은 소리 칸만 크다", () => {
    const f = silentFreq();
    f[Math.round(2000 / (RATE / FFT))] = -25;
    const [low, mid, high, top] = bandLevels(f, RATE, FFT);
    expect(high).toBeGreaterThan(90);
    expect(low).toBe(0);
    expect(mid).toBe(0);
    expect(top).toBe(0);
  });
  it("손뼉(모든 칸이 고루 크다)은 네 칸 모두 크다", () => {
    const f = new Float32Array(FFT / 2).fill(-40);
    expect(bandLevels(f, RATE, FFT).every((v) => v >= 70)).toBe(true);
  });
  it("모양은 숫자 다섯 개 (크기 + 네 칸)", () => {
    const s = soundShape(new Float32Array(128).fill(0.1), silentFreq(), RATE, FFT);
    expect(s).toHaveLength(SOUND_FEATURES.length);
    expect(s).toHaveLength(5);
  });
  it("짧은 손뼉도 놓치지 않게 최근 가장 큰 소리를 본다", () => {
    const w = new PeakWindow(3);
    expect(w.peak).toBeNull();
    w.push([10, 1, 1, 1, 1]);
    w.push([80, 9, 9, 9, 9]);
    w.push([12, 2, 2, 2, 2]);
    expect(w.peak?.[0]).toBe(80);
    w.push([11, 0, 0, 0, 0]);
    w.push([13, 0, 0, 0, 0]);
    expect(w.peak?.[0]).toBe(13);
  });
  it("견본 소리는 조금씩 흔들려도 제 무리로 알아본다", () => {
    let seed = 1;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const ex: NumExample[] = [];
    for (const name of Object.keys(SAMPLE_SOUNDS) as (keyof typeof SAMPLE_SOUNDS)[]) for (let i = 0; i < 3; i++) ex.push({ label: name, v: sampleShape(name, rand) });
    for (const name of Object.keys(SAMPLE_SOUNDS) as (keyof typeof SAMPLE_SOUNDS)[]) {
      expect(predictNumbers(ex, sampleShape(name, rand), SOUND_FEATURES).label).toBe(name);
    }
  });
});

/** 시험 환경(node)에는 localStorage 가 없어 작은 것을 둔다 */
const mem = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), clear: () => mem.clear() },
});

describe("배운 예시 저장", () => {
  beforeEach(() => {
    localStorage.clear();
    resetTeachMemory();
  });
  it("더하기 · 되돌리기 · 지우기", () => {
    addTeachExample("57-comfort-ai", "쾌적", [24, 45, 1200]);
    addTeachExample("57-comfort-ai", "덥다", [31, 70, 1200]);
    expect(teachExamples("57-comfort-ai")).toHaveLength(2);
    undoTeachExample("57-comfort-ai");
    expect(teachExamples("57-comfort-ai").map((e) => e.label)).toEqual(["쾌적"]);
    clearTeachExamples("57-comfort-ai", ["쾌적"]);
    expect(teachExamples("57-comfort-ai")).toEqual([]);
  });
  it("하나 지우기는 이 단계의 이름 가운데 마지막 것만 (다른 단계의 「덥고 어둡다」 는 그대로)", () => {
    addTeachExample("57-comfort-ai", "쾌적", [24, 45, 1200]);
    addTeachExample("57-comfort-ai", "덥고 어둡다", [31, 70, 3400]);
    undoTeachExample("57-comfort-ai", ["쾌적", "덥다", "어둡다"]);
    expect(teachExamples("57-comfort-ai").map((e) => e.label)).toEqual(["덥고 어둡다"]);
    undoTeachExample("57-comfort-ai", ["쾌적", "덥다", "어둡다"]);
    expect(teachExamples("57-comfort-ai").map((e) => e.label)).toEqual(["덥고 어둡다"]);
  });
  it("이름마다 최근 것만 남긴다", () => {
    for (let i = 0; i < MAX_PER_LABEL + 3; i++) addTeachExample("c", "박수", [i, 0, 0, 0, 0]);
    const list = teachExamples("c");
    expect(list).toHaveLength(MAX_PER_LABEL);
    expect(list[0].v[0]).toBe(3);
  });
  it("숫자 개수가 다른 옛 예시는 빼고 본다", () => {
    addTeachExample("c", "쾌적", [1, 2]);
    addTeachExample("c", "쾌적", [1, 2, 3]);
    expect(teachExamples("c", 3)).toHaveLength(1);
  });
  it("새로 고쳐도 남는다", () => {
    addTeachExample("c", "쾌적", [24, 45, 1200]);
    resetTeachMemory();
    expect(teachExamples("c")).toEqual([{ label: "쾌적", v: [24, 45, 1200] }]);
  });
});

describe("이름 색", () => {
  it("차례대로, 모르는 이름은 회색", () => {
    expect(labelColor(["쾌적", "덥다"], "덥다")).toBe("#e03131");
    expect(labelColor(["쾌적"], null)).toBe("#adb5bd");
  });
});

describe("마이크 오류 문구", () => {
  const err = (name: string) => Object.assign(new Error(name), { name });
  it("허락 안 함 · 없음 · 쓰는 중", () => {
    expect(micErrorCode(err("NotAllowedError"))).toBe("denied");
    expect(micErrorCode(err("SecurityError"))).toBe("denied");
    expect(micErrorCode(err("NotFoundError"))).toBe("missing");
    expect(micErrorCode(err("NotReadableError"))).toBe("busy");
  });
  it("마이크를 못 쓰는 환경 (node 에는 mediaDevices 가 없다)", () => {
    expect(micErrorCode(err("TypeError"))).toBe("unsupported");
  });
  it("모든 문구가 있다", () => {
    for (const k of ["unsupported", "denied", "missing", "busy"] as const) expect(MIC_ERROR_MESSAGES[k].length).toBeGreaterThan(10);
  });
});
