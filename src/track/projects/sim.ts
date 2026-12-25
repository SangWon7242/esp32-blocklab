import type { Device } from "../sim/circuit";
import type { Behavior, Board } from "../sim/engine";
import { program } from "../sim/behaviors/program";
import { HOLD, intervalOf, thresholdOf, wordsOf } from "./code";
import type { Pins } from "./modules";
import type { Recipe } from "./recipe";

/*
 * 자율 프로젝트의 시뮬레이션: 만든 코드(code.ts)와 같은 차례로 움직인다.
 *   level — 반복마다 값을 읽고, 조건이 맞으면 켜고 아니면 끈다
 *   pulse — 조건이 맞으면 켜고 HOLD 초 뒤에 끈다 (카드 · 박수 · 사람 감지)
 * 기준 숫자는 바꿀 수 있다 (현장 모형 옆의 기준 칸). 학생이 코드를 마음대로 고친 것까지 따라가지는 않는다 —
 * 다만 보드에서 그 코드를 실행하는 동안은 실물이 하는 대로 따라간다 (real.ts 의 실물 따라가기).
 */

export type SimOptions = {
  /** 입력 id → 기준 숫자 */
  thresholds?: Readonly<Record<string, number>>;
  /** 켜 두는 초 (pulse) */
  hold?: number;
  /**
   * 실물 따라가기: 실물의 움직이는 부품이 지금 켜졌는지 (real.ts). true · false 를 돌려주는 동안은 규칙 대신 그 값대로 켜고 끈다.
   * null 이면 (실물이 돌고 있지 않거나 읽을 수 있는 부품이 없으면) 규칙대로 움직인다.
   */
  real?: () => boolean | null;
  /** 움직이는 부품을 켜거나 끌 때마다 알린다 (폰 조작 화면에 「켜졌어요」 를 보여 줄 때) */
  onSet?(on: boolean): void;
};

/** 실물을 따라가는 동안 모형을 고치는 간격 (초) */
const FOLLOW_TICK = 0.1;

/** 부품마다 시뮬레이션 장치 하나 (부품 번호는 목록 차례) */
export function projectDevices(r: Recipe): Device[] {
  return [...r.inputs, ...r.outputs].map((m, k) => m.device(k, r.pins.get(m.id) ?? {}));
}

/** 센서가 깨어나길 기다리는 시간: 화면에서는 길어야 1초 (PIR 의 30초를 그대로 기다리지 않는다) */
const WAKE_MAX = 1;

export function projectBehavior(r: Recipe, o: SimOptions = {}): Behavior {
  const pins = (id: string): Pins => r.pins.get(id) ?? {};
  const [onWord, offWord] = wordsOf(r);
  const hold = o.hold ?? HOLD;
  const set = (b: Board, on: boolean) => {
    for (const x of r.outputs) (on ? x.sim.on : x.sim.off)(b, pins(x.id), on ? onWord : offWord);
    o.onSet?.(on);
  };
  return program(function* (b) {
    if (r.pulse) for (const x of r.outputs) if (x.id === "oled" || x.id === "rgb") x.sim.off(b, pins(x.id), offWord);
    const wake = Math.max(0, ...r.inputs.map((i) => i.wake ?? 0));
    if (wake) yield Math.min(wake, WAKE_MAX);
    for (;;) {
      const values = r.inputs.map((i) => i.sim.value(b, pins(i.id)));
      const shown = values.filter((_, k) => r.inputs[k].style === "level" && r.inputs[k].show);
      if (shown.length) b.print(shown.join(" "));
      const real = o.real?.() ?? null;
      if (real !== null) {
        set(b, real);
        yield FOLLOW_TICK;
        continue;
      }
      const hits = r.inputs.map((i, k) => i.sim.hit(values[k], thresholdOf(i, o)));
      const hit = r.op === "or" ? hits.some(Boolean) : hits.every(Boolean);
      if (hit) {
        set(b, true);
        if (r.pulse) {
          yield hold;
          set(b, false);
        }
      } else if (!r.pulse) {
        set(b, false);
      }
      yield intervalOf(r);
    }
  });
}
