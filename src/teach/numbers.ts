/*
 * 「숫자로 가르치기」 분류기 (피지컬 AI P7 · P8). 카메라 대신 **숫자 몇 개**(센서 값 · 소리 모양)로 배운다.
 * - 예시 하나 = 이름 + 숫자 몇 개(그대로의 값). 사진 · 소리는 두지 않는다.
 * - 거리: 숫자마다 범위(min~max)가 달라서(온도 0~40, 빛 0~4095) 그대로 재면 범위가 큰 숫자만 중요해진다.
 *   그래서 숫자마다 0~100점으로 바꾼 뒤(눈금 맞추기, scaleTo100) 곧은 거리(유클리드)를 잰다. scaled: false 면 그대로의 값으로 잰다
 *   (수업에서 「눈금을 안 맞추면 어떻게 될까」 를 보여 주려고 남겨 둔다).
 * - 분류: 가장 가까운 예시 k(3)개의 투표 (kNN). 확신 = 표 비율 × exp(−가장 가까운 거리(점) / 25).
 * 순수(React · DOM 없음).
 */

export type NumFeature = {
  /** 화면 이름 (온도 · 빛 …) */
  name: string;
  unit?: string;
  /** 0점 · 100점이 되는 값 (이 밖은 0 · 100 에 붙인다) */
  min: number;
  max: number;
};

export type NumExample = { label: string; v: number[] };

export type NumNeighbor = { index: number; label: string; d: number };

export type NumPrediction = {
  /** 알아본 이름 (확신이 기준보다 낮으면 null = 잘 모르겠어요) */
  label: string | null;
  /** 투표로 뽑힌 이름 (확신이 낮아도) */
  best: string | null;
  confidence: number;
  /** 투표한 가까운 예시 (가까운 차례, index 는 examples 안의 자리) */
  neighbors: NumNeighbor[];
};

export const K = 3;
/** 0~100점 거리 25 마다 확신이 e 분의 1 로 */
const CLOSE = 25;
/** 이보다 확신이 낮으면 「잘 모르겠어요」 */
export const NUM_THRESHOLD = 0.4;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** 값 하나를 0~100점으로 (범위 밖은 0 · 100) */
export function to100(value: number, f: NumFeature): number {
  const span = f.max - f.min;
  if (!(span > 0)) return 0;
  return clamp(((value - f.min) / span) * 100, 0, 100);
}

/** 숫자들을 모두 0~100점으로 (눈금 맞추기) */
export function scaleTo100(v: readonly number[], features: readonly NumFeature[]): number[] {
  return features.map((f, i) => to100(v[i] ?? f.min, f));
}

/** 두 숫자 묶음의 곧은 거리. scaled 면 0~100점으로 바꾼 뒤 잰다 */
export function numDistance(a: readonly number[], b: readonly number[], features: readonly NumFeature[], scaled = true): number {
  let s = 0;
  for (let i = 0; i < features.length; i++) {
    const x = scaled ? to100(a[i] ?? 0, features[i]) : (a[i] ?? 0);
    const y = scaled ? to100(b[i] ?? 0, features[i]) : (b[i] ?? 0);
    s += (x - y) ** 2;
  }
  return Math.sqrt(s);
}

/** 가장 가까운 예시 k 개의 투표 (kNN). 표가 같으면 더 가까운 예시가 있는 이름 */
export function predictNumbers(
  examples: readonly NumExample[],
  v: readonly number[],
  features: readonly NumFeature[],
  { k = K, scaled = true, threshold = NUM_THRESHOLD }: { k?: number; scaled?: boolean; threshold?: number } = {},
): NumPrediction {
  if (examples.length === 0) return { label: null, best: null, confidence: 0, neighbors: [] };
  const neighbors = examples
    .map((e, index) => ({ index, label: e.label, d: numDistance(e.v, v, features, scaled) }))
    .sort((a, b) => a.d - b.d || a.index - b.index)
    .slice(0, k);
  const votes = new Map<string, number>();
  for (const n of neighbors) votes.set(n.label, (votes.get(n.label) ?? 0) + 1);
  // 표가 많은 이름, 같으면 먼저(더 가까이) 나온 이름
  let best = neighbors[0].label;
  for (const n of neighbors) if ((votes.get(n.label) ?? 0) > (votes.get(best) ?? 0)) best = n.label;
  const nearest = neighbors.find((n) => n.label === best)!;
  // 확신은 늘 눈금을 맞춘 거리로 (그대로의 값으로 재면 빛 숫자 하나가 확신을 다 깎는다)
  const d100 = numDistance(examples[nearest.index].v, v, features, true);
  const confidence = ((votes.get(best) ?? 0) / neighbors.length) * Math.exp(-d100 / CLOSE);
  return { label: confidence >= threshold ? best : null, best, confidence, neighbors };
}

/* ───────────── 보드가 보내는 숫자 줄 ───────────── */

/**
 * 보드 코드가 찍는 숫자 줄의 첫 낱말. 수업 코드는 블록으로도 쓸 수 있게 숫자를 리스트 하나에 담아 찍는다:
 *   numbers = [t, h, value] / print("data", numbers) → "data [24, 45, 1800]"
 * (블록의 출력은 값 둘까지라 print("data", t, h, value) 는 블록이 되지 않는다. 그 꼴 "data 24 45 1800" 도 읽는다)
 */
export const DATA_WORD = "data";

const NUM = /^[-+]?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/;

/**
 * 「data [24, 45, 1800]」 · 「data 24 45 1800」 한 줄 → [24, 45, 1800]. 첫 낱말이 data 가 아니거나, 숫자가 아닌 칸이 있거나,
 * count 를 주었는데 개수가 다르면 null. 칸은 빈칸 · 쉼표 · 리스트 괄호로 나눈다.
 */
export function parseDataLine(line: string, count?: number): number[] | null {
  const parts = line.trim().split(/[\s,[\]()]+/).filter(Boolean);
  if (parts[0] !== DATA_WORD) return null;
  const rest = parts.slice(1);
  if (rest.length === 0 || !rest.every((p) => NUM.test(p))) return null;
  if (count !== undefined && rest.length !== count) return null;
  return rest.map(Number);
}

/** 보드 출력 조각(여러 줄일 수 있다)에서 마지막 숫자 줄 */
export function lastDataLine(text: string, count?: number): number[] | null {
  let found: number[] | null = null;
  for (const line of text.split(/\r?\n/)) {
    const v = parseDataLine(line, count);
    if (v) found = v;
  }
  return found;
}

/* ───────────── 보드에 보내는 한 줄 ───────────── */

/** AI 가 이름을 정하면 보드에서 실행하는 한 줄: on_label("덥다") */
export const onLabelLine = (label: string) => `on_label(${JSON.stringify(label)})`;
/** 보드에게 숫자 한 줄을 달라고 부르는 한 줄 */
export const SEND_DATA_LINE = "send_data()";
