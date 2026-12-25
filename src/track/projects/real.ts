import type { Inputs } from "../sim/engine";
import { soilAdc, waterAdc } from "../sim/engine";
import { thresholdOf, type CodeOptions } from "./code";
import type { Recipe } from "./recipe";

/*
 * 실물 따라가기: 보드에서 학생 코드가 도는 동안 보드가 보내 준 값(텔레메트리 한 줄)을 화면 모형에 옮긴다.
 *   알아채는 부품 — 코드가 값을 담아 둔 변수(d · value · s …)나 핀 값(button.value())을 읽어, 모형의 세상(거리 · 흙 · 버튼 …)을 실물에 맞춘다.
 *   움직이는 부품 — 핀이 켜졌는지(led.value() · servo.duty_u16() …)를 읽어, 모형도 켜거나 끈다. 학생이 코드를 고쳤어도 실물이 하는 대로 따라간다.
 * 보드에서 읽는 식은 변수와 핀 값뿐이다 (센서를 다시 재거나 I2C 를 건드리지 않는다 — 학생 코드와 부딪히지 않게).
 * 그래서 박수(순간 소리) · 카드(I2C)는 읽지 않고, 그 조합은 움직이는 부품의 상태만 따라간다.
 * 이름은 만들어 준 코드의 이름을 따른다. 학생이 이름을 바꿨으면 그 값은 비어서 오고, 그 부품은 따라가지 않는다.
 */

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

type InputReal = { expr: string; apply(i: Inputs, part: number, v: number, th: number): void };

const INPUT_REAL: Record<string, InputReal> = {
  ultrasonic: { expr: "d", apply: (i, part, v) => { i.distance[part] = Math.max(0, Math.min(400, v)); } },
  // 엔진의 빛 식(어두울수록 큰 값)을 거꾸로 푼다
  light: {
    expr: "value",
    apply: (i, part, v) => {
      const x = Math.max(0, Math.min(0.999, (4095 - v) / (4095 * 1.25)));
      i.covered[part] = false;
      i.light = clamp01((0.25 * x) / (1 - x));
    },
  },
  soil: { expr: "s", apply: (i, _, v) => { i.soil = clamp01((v - soilAdc(0)) / (soilAdc(1) - soilAdc(0))); } },
  water: { expr: "w", apply: (i, _, v) => { i.water = clamp01(v / waterAdc(1)); } },
  dht: { expr: "temp", apply: (i, _, v) => { i.temp = v; } },
  pir: { expr: "pir.value()", apply: (i, _, v) => { i.motion = v === 1; } },
  flame: { expr: "f", apply: (i, _, v, th) => { i.flame = v >= th; } },
  tilt: { expr: "tilt.value()", apply: (i, part, v) => { i.tilted[part] = v === 1; } },
  obstacle: { expr: "obstacle.value()", apply: (i, part, v) => { i.obstacle[part] = v === 0; } },
  button: { expr: "button.value()", apply: (i, part, v) => { i.pressed[part] = v === 0; } },
  knob: { expr: "dial", apply: (i, part, v) => { i.knob[part] = clamp01(v / 4095); } },
};

type OutputReal = { expr: string; on(v: number): boolean };

const OUTPUT_REAL: Record<string, OutputReal> = {
  led: { expr: "led.value()", on: (v) => v === 1 },
  boardled: { expr: "led.value()", on: (v) => v === 1 },
  buzzer: { expr: "buzzer.value()", on: (v) => v === 1 },
  relay: { expr: "relay.value()", on: (v) => v === 1 },
  fan: { expr: "motor1a.value()", on: (v) => v === 1 },
  // 0도 1638 · 180도 8118: 가운데(90도)를 넘으면 돌아간 것으로 본다
  servo: { expr: "servo.duty_u16()", on: (v) => v > 1638 + 90 * 36 },
  // 조건이 맞으면 빨강을 켠다
  rgb: { expr: "red.duty()", on: (v) => v > 0 },
};

/** 가짜 보드 시연에 쓰는 값: [평소, 조건이 맞을 때] (기본 기준 숫자에 맞춘 값) */
const INPUT_DEMO: Record<string, readonly [number, number]> = {
  ultrasonic: [40, 6], light: [600, 3300], soil: [2600, 700], water: [2500, 200], dht: [24, 30], pir: [0, 1],
  flame: [300, 3000], tilt: [0, 1], obstacle: [1, 0], button: [1, 0], knob: [800, 3200],
};
/** [꺼짐, 켜짐] */
const OUTPUT_DEMO: Record<string, readonly [number, number]> = {
  led: [0, 1], boardled: [0, 1], buzzer: [0, 1], relay: [0, 1], fan: [0, 1], servo: [1638, 8118], rgb: [0, 1000],
};
/** 시연 한 바퀴 (초): 평소 → 조건이 맞음 → 평소 */
export const DEMO_PERIOD = 6;

export type RealPlan = {
  /** 보드에서 주기적으로 계산할 파이썬 식 (없으면 이 조합은 따라갈 것이 없다) */
  exprs: string[];
  /**
   * 텔레메트리 한 줄을 모형에 옮긴다. inputs 는 시뮬레이션의 세상 (그 자리에서 고친다).
   * 돌려주는 값: 실물의 움직이는 부품이 켜졌는지 (읽을 수 있는 부품이 없거나 값이 비었으면 null — 규칙대로 움직이게 둔다)
   */
  apply(frame: readonly (string | null)[], inputs: Inputs): boolean | null;
  /**
   * 가짜 보드 시연: 보드가 t 초에 보냈을 법한 한 줄. 알아채는 값이 평소 ↔ 조건 사이를 천천히 오가고,
   * 움직이는 부품은 만든 코드의 규칙대로 켜지고 꺼진다. 보드 없이 「실물 따라가기」 가 어떻게 보이는지 미리 볼 때 쓴다.
   */
  demo(t: number): (string | null)[];
};

/** part: 부품 id → 시뮬레이션 장치의 부품 번호 (장면의 index) */
export function realPlan(r: Recipe, part: Readonly<Record<string, number>>, o: Pick<CodeOptions, "thresholds"> = {}): RealPlan {
  const ins = r.inputs.flatMap((m) => (INPUT_REAL[m.id] ? [{ m, real: INPUT_REAL[m.id] }] : []));
  const outs = r.outputs.flatMap((m) => (OUTPUT_REAL[m.id] ? [{ m, real: OUTPUT_REAL[m.id] }] : []));
  const exprs = [...ins.map((x) => x.real.expr), ...outs.map((x) => x.real.expr)];
  const num = (s: string | null | undefined) => {
    if (s === null || s === undefined) return null;
    const v = Number(s);
    return Number.isFinite(v) ? v : null;
  };
  return {
    exprs,
    apply(frame, inputs) {
      ins.forEach(({ m, real }, k) => {
        const v = num(frame[k]);
        if (v !== null) real.apply(inputs, part[m.id] ?? 0, v, thresholdOf(m, o));
      });
      let on: boolean | null = null;
      outs.forEach(({ real }, k) => {
        const v = num(frame[ins.length + k]);
        if (v !== null) on = on === true || real.on(v);
      });
      return on;
    },
    demo(t) {
      // 0 → 1 → 0 세모 물결을 부드럽게
      const w = 1 - Math.abs(((t % DEMO_PERIOD) / DEMO_PERIOD) * 2 - 1);
      const k = w * w * (3 - 2 * w);
      const values = ins.map(({ m }) => {
        const [idle, hit] = INPUT_DEMO[m.id];
        const v = idle + (hit - idle) * k;
        return Number.isInteger(idle) && Number.isInteger(hit) && Math.abs(hit - idle) === 1 ? Math.round(v) : Math.round(v * 10) / 10;
      });
      // 읽지 않는 부품(박수 · 카드)은 물결의 위쪽 절반에서 조건이 맞은 것으로 친다
      const hits = r.inputs.map((m) => {
        const at = ins.findIndex((x) => x.m === m);
        return at < 0 ? k > 0.5 : m.sim.hit(values[at], thresholdOf(m, o));
      });
      const on = r.op === "or" ? hits.some(Boolean) : hits.every(Boolean);
      return [...values.map(String), ...outs.map(({ m }) => String(OUTPUT_DEMO[m.id][on ? 1 : 0]))];
    },
  };
}
