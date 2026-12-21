import type { NumFeature } from "./numbers";

/*
 * 소리 모양 (피지컬 AI P8): 노트북 마이크 소리를 숫자 다섯 개로 — 소리 크기 + 높낮이 네 칸의 세기.
 * Web Audio AnalyserNode 의 두 가지 읽기를 쓴다:
 *   - 시간 파형(getFloatTimeDomainData, −1~1) → RMS → 소리 크기 0~100점
 *   - 주파수 세기(getFloatFrequencyData, dB) → 칸마다 가장 센 값(peak) → 0~100점
 * 칸마다 평균 대신 가장 센 값을 쓴다: 휘파람은 한 음(가는 봉우리)이라 평균을 내면 넓은 칸에 묻힌다.
 * 순수(DOM 없음) — 마이크 여는 것은 화면 쪽(src/app/teach).
 */

export type SoundBand = { name: string; lo: number; hi: number };

/** 높낮이 네 칸 (Hz). 휘파람은 보통 1000~3000Hz, 손뼉은 모든 칸에 고루 크다 */
export const SOUND_BANDS: readonly SoundBand[] = [
  { name: "낮은 소리", lo: 80, hi: 500 },
  { name: "가운데", lo: 500, hi: 1200 },
  { name: "높은 소리", lo: 1200, hi: 3200 },
  { name: "아주 높은 소리", lo: 3200, hi: 8000 },
];

/** dB → 0~100점의 바닥 · 꼭대기 (AnalyserNode minDecibels · maxDecibels 와 맞춘다) */
export const DB_FLOOR = -100;
export const DB_TOP = -20;

/** 소리 모양 숫자 다섯 개의 이름 · 범위 (이미 0~100점이라 눈금이 같다) */
export const SOUND_FEATURES: readonly NumFeature[] = [
  { name: "소리 크기", min: 0, max: 100 },
  ...SOUND_BANDS.map((b) => ({ name: b.name, min: 0, max: 100 })),
];

const clamp100 = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

/** 시간 파형(−1~1) → 소리 크기 0~100점. RMS 0.001(아주 조용) 이 0, 1(가장 큼) 이 100 (dB 로 고르게) */
export function loudness(time: ArrayLike<number>): number {
  const n = time.length;
  if (!n) return 0;
  let s = 0;
  for (let i = 0; i < n; i++) s += time[i] * time[i];
  const rms = Math.sqrt(s / n);
  if (rms <= 0) return 0;
  return clamp100(((20 * Math.log10(rms) + 60) / 60) * 100);
}

/** 주파수 세기(dB, 칸 i 의 가운데 = i × sampleRate / fftSize) → 높낮이 네 칸 0~100점 */
export function bandLevels(freqDb: ArrayLike<number>, sampleRate: number, fftSize: number): number[] {
  const hz = sampleRate / fftSize;
  return SOUND_BANDS.map((band) => {
    const from = Math.max(1, Math.ceil(band.lo / hz));
    const to = Math.min(freqDb.length - 1, Math.floor(band.hi / hz));
    let peak = -Infinity;
    for (let i = from; i <= to; i++) if (freqDb[i] > peak) peak = freqDb[i];
    if (!Number.isFinite(peak)) return 0;
    return clamp100(((peak - DB_FLOOR) / (DB_TOP - DB_FLOOR)) * 100);
  });
}

/** 소리 모양: [소리 크기, 낮은 소리, 가운데, 높은 소리, 아주 높은 소리] */
export function soundShape(time: ArrayLike<number>, freqDb: ArrayLike<number>, sampleRate: number, fftSize: number): number[] {
  return [loudness(time), ...bandLevels(freqDb, sampleRate, fftSize)];
}

/**
 * 짧은 소리(손뼉은 0.1초도 안 된다)를 놓치지 않게: 최근 몇 번 들은 소리 모양 가운데 **가장 큰 것**을 「지금 소리」로 본다.
 * push 로 새 모양을 넣고, peak 가 최근 size 개 가운데 소리 크기가 가장 큰 모양을 준다.
 */
export class PeakWindow {
  private readonly items: number[][] = [];
  private readonly size: number;
  constructor(size = 8) {
    this.size = size;
  }

  push(shape: number[]): void {
    this.items.push(shape);
    if (this.items.length > this.size) this.items.shift();
  }

  get peak(): number[] | null {
    let best: number[] | null = null;
    for (const s of this.items) if (!best || s[0] > best[0]) best = s;
    return best;
  }

  clear(): void {
    this.items.length = 0;
  }
}

/**
 * 마이크가 없을 때 쓰는 견본 소리 (수업 · 시험용). 실제 마이크로 잰 모양과 비슷하게, 부를 때마다 조금씩 흔들린다.
 * rand: 0~1 (시험에서 고정)
 */
export const SAMPLE_SOUNDS = {
  박수: [82, 70, 74, 72, 66],
  휘파람: [58, 22, 30, 84, 26],
  조용: [8, 18, 10, 6, 4],
} as const satisfies Record<string, readonly number[]>;
export type SampleSound = keyof typeof SAMPLE_SOUNDS;
/** 견본 박수는 실제처럼 짧게 — 이만큼 뒤 조용으로 */
export const SAMPLE_CLAP_MS = 400;

export function sampleShape(name: SampleSound, rand: () => number = Math.random, jitter = 6): number[] {
  return SAMPLE_SOUNDS[name].map((v) => clamp100(v + (rand() * 2 - 1) * jitter));
}
