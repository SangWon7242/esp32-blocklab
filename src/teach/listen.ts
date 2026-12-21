import { Steady } from "@/vision/classifier";
import { PeakWindow } from "./sound";

/*
 * 「숫자로 가르치기」 의 귀와 보내기 문 (React 를 모른다 — 시험으로 손뼉 흐름을 그대로 돌려 본다).
 *
 * 귀(Ear): 마이크를 READ_MS 마다 읽어 넣는다. AnalyserNode 는 최근 2048 샘플(약 43ms)만 보여 주므로 0.1초마다 읽으면
 *          사이 57ms 를 놓쳐 짧은 손뼉이 자주 빠진다. 「지금 소리」 는 최근 PEAK_MS 가운데 가장 큰 소리 —
 *          손뼉 한 번(큰 소리 한 칸 + 꼬리)이 0.8초 동안 그대로 보여서 AI 가 여러 번 생각할 수 있다.
 *          가르치기는 듣는 동안 들어온 것 가운데 가장 큰 소리 하나 (꼬리가 예시가 되지 않게).
 * 보내기 문(LabelGate): AI 는 THINK_MS 마다 「지금 소리」 로 생각하고, 같은 이름이 need 번 이어지면 보드로 한 번 보낸다.
 *          화면이 다시 그려질 때가 아니라 시계에 맞춰 센다 — 「지금 소리」 가 그대로면 화면은 다시 그리지 않아 세지 못하던 문제.
 */

/** 마이크를 읽는 간격 */
export const READ_MS = 25;
/** AI 가 생각하는 간격 (소리) · 화면을 고치는 간격 */
export const THINK_MS = 100;
/** 「지금 소리」 = 최근 이만큼 가운데 가장 큰 소리 */
export const PEAK_MS = 800;
/** 같은 이름이 이만큼 이어지면 보드로 (소리 0.3초 · 센서 두 번) */
export const SOUND_STEADY = 3;
export const SENSOR_STEADY = 2;

export class Ear {
  private readonly win = new PeakWindow(Math.round(PEAK_MS / READ_MS));
  private best: number[] | null = null;
  private listening = false;
  /** 가장 최근에 읽은 모양 */
  latest: number[] | null = null;

  hear(shape: number[]): void {
    this.latest = shape;
    this.win.push(shape);
    if (this.listening && (!this.best || shape[0] > this.best[0])) this.best = shape;
  }

  /** 지금 소리 (최근 PEAK_MS 가운데 가장 큰 것) */
  get now(): number[] | null {
    return this.win.peak;
  }

  clear(): void {
    this.win.clear();
    this.latest = null;
  }

  /** 가르치기 시작. recent: 방금 들린 소리도 받아 준다 (견본 단추를 먼저 눌렀을 때) */
  startListen(recent = false): void {
    this.listening = true;
    this.best = recent ? this.win.peak : null;
  }

  /** 가르치기 끝: 듣는 동안 가장 큰 소리 */
  stopListen(): number[] | null {
    this.listening = false;
    const b = this.best;
    this.best = null;
    return b;
  }
}

export class LabelGate {
  private readonly steady: Steady;
  constructor(need: number) {
    this.steady = new Steady(need);
  }

  /**
   * 한 번 생각할 때마다. label: AI 의 생각(모르면 null), open: 보낼 수 있는지(보드가 이어졌고 자동 보내기가 켜짐).
   * 닫혀 있으면 세지 않는다 — 열리면 그때 생각을 처음부터 세어 지금 이름을 보낸다. 보낼 이름이 생기면 돌려준다.
   */
  tick(label: string | null, open: boolean): string | undefined {
    if (!open) {
      this.steady.reset();
      return undefined;
    }
    return this.steady.push(label) ?? undefined;
  }

  /** 처음부터 다시 센다 (보드를 다시 「실행」해 초기화됐을 때, 자동 보내기를 다시 켤 때) — 같은 이름도 다시 보낸다 */
  reset(): void {
    this.steady.reset();
  }
}
