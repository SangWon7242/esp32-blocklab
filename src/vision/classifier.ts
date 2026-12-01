/*
 * 피지컬 AI 「AI 눈」의 카드 분류기 (lib-v1.14.0). 허브 메이커 데이 색깔 카드 AI 의 분류기와 같은 방법이다.
 * 모델을 내려받지 않고, 아이가 「찰칵」으로 보여 준 예시만으로 바로 배운다 (인터넷 없이도).
 *
 * 특징: 카드 네모 안 픽셀의 색 분포 — 색상 18칸 × 채도 3칸(채도 · 밝기가 0.2 넘는 픽셀) + 무채색 어두움 · 밝음 2칸 = 56칸, 합 1.
 * 분류: 배운 예시 가운데 가장 가까운 3개(L1 거리)의 투표 (kNN). 확신 = 표 비율 × exp(−가장 가까운 거리 / 0.6).
 * 사진은 저장하지 않는다 — 기억하는 것은 56개 숫자(특징)뿐이다.
 * 순수(React · DOM 없음).
 */

export type Rgb = readonly [number, number, number];

const H_BINS = 18;
const S_EDGES = [0.45, 0.7] as const;
export const FEATURE_SIZE = H_BINS * 3 + 2;
const K = 3;
const SCALE = 0.6;
/** 이보다 확신이 낮으면 「잘 모르겠어요」 */
export const DEFAULT_THRESHOLD = 0.6;

export function rgbToHsv([r, g, b]: Rgb): { h: number; s: number; v: number } {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn), d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === rn) h = 60 * (((gn - bn) / d) % 6);
    else if (max === gn) h = 60 * ((bn - rn) / d + 2);
    else h = 60 * ((rn - gn) / d + 4);
  }
  if (h < 0) h += 360;
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

/** 카드 네모 픽셀(RGBA)의 평균 색 — 화면에 「AI 가 보는 숫자」로 보여 준다 */
export function meanRgb(rgba: Uint8ClampedArray): Rgb {
  const n = rgba.length / 4;
  if (!n) return [0, 0, 0];
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < n; i++) {
    r += rgba[i * 4];
    g += rgba[i * 4 + 1];
    b += rgba[i * 4 + 2];
  }
  return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
}

export function extractFeatures(rgba: Uint8ClampedArray): number[] {
  const f = new Array<number>(FEATURE_SIZE).fill(0);
  const n = rgba.length / 4;
  if (!n) return f;
  for (let i = 0; i < n; i++) {
    const { h, s, v } = rgbToHsv([rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]]);
    if (s < 0.2 || v < 0.2) {
      f[H_BINS * 3 + (v < 0.5 ? 0 : 1)] += 1;
      continue;
    }
    const hb = Math.min(H_BINS - 1, Math.floor(h / (360 / H_BINS)));
    const sb = s < S_EDGES[0] ? 0 : s < S_EDGES[1] ? 1 : 2;
    f[hb * 3 + sb] += 1;
  }
  for (let i = 0; i < FEATURE_SIZE; i++) f[i] /= n;
  return f;
}

function l1(a: readonly number[], b: readonly number[]): number {
  let d = 0;
  for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - (b[i] ?? 0));
  return d;
}

export type Example = { label: string; f: number[] };

export type Prediction = {
  /** 알아본 카드 (확신이 기준보다 낮으면 null = 잘 모르겠어요) */
  label: string | null;
  /** 투표로 뽑힌 카드 (확신이 낮아도) */
  best: string | null;
  confidence: number;
};

/** 가장 가까운 예시 3개로 투표한다 (kNN) */
export function predict(examples: readonly Example[], f: readonly number[], threshold = DEFAULT_THRESHOLD): Prediction {
  if (examples.length === 0) return { label: null, best: null, confidence: 0 };
  const near = examples.map((e) => ({ label: e.label, d: l1(e.f, f) })).sort((a, b) => a.d - b.d).slice(0, K);
  const votes = new Map<string, number>();
  for (const n of near) votes.set(n.label, (votes.get(n.label) ?? 0) + 1);
  const [best, count] = [...votes.entries()].sort((a, b) => b[1] - a[1])[0];
  const nearest = near.find((n) => n.label === best)!.d;
  const confidence = (count / near.length) * Math.exp(-nearest / SCALE);
  return { label: confidence >= threshold ? best : null, best, confidence };
}

/**
 * 같은 결과가 연달아 몇 번 나와야 「정말 바뀌었다」고 볼지 (카드를 들어 올리는 도중의 흔들림을 보드에 보내지 않게).
 * push 가 새로 굳은 결과를 돌려준다 (그대로면 undefined).
 */
export class Steady {
  private last: string | null | undefined = undefined;
  private run = 0;
  private settled: string | null | undefined = undefined;
  private readonly need: number;
  constructor(need = 3) {
    this.need = need;
  }

  push(label: string | null): string | null | undefined {
    if (label === this.last) this.run += 1;
    else {
      this.last = label;
      this.run = 1;
    }
    if (this.run >= this.need && label !== this.settled) {
      this.settled = label;
      return label;
    }
    return undefined;
  }

  reset(): void {
    this.last = undefined;
    this.run = 0;
    this.settled = undefined;
  }
}
