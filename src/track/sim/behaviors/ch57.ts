import { every, once, type Behavior, type Board } from "../engine";
import { SENSOR_FEATURES } from "../../../teach/inputs";
import { predictNumbers, type NumExample } from "../../../teach/numbers";
import { setColor } from "./program";

/**
 * 57장 피지컬 AI P7 「쾌적한 교실 AI」 — 미션 2 mission2_hot_dark.py: 노트북이 1.5초마다 send_data() 를 불러 숫자 줄
 * 「data [온도, 습도, 빛]」 을 받고, 아이가 가르친 예시(쾌적 · 덥다 · 어둡다 · 덥고 어둡다)로 이름을 정하면 on_label(label).
 * 3D 에는 노트북이 없으니, 수업에서 아이들이 흔히 가르치는 예시를 미리 넣어 둔 「가르친 AI」 가 대신 정한다 (노트북 패널과 같은 kNN · 눈금 맞추기).
 * 빛 센서 값은 조도 센서 모듈 AO(34) — 어두울수록 크다. 온도 · 습도 · 밝기는 3D 조절판으로 바꾼다.
 */
const RGB: [number, number, number] = [27, 25, 26];
const FAN = { a: 32, b: 33 };
const LIGHT = 34;

/** 아이들이 가르친 예시 (밝은 교실 빛 센서 300~900, 손으로 가리면 3000 넘게) */
export const TAUGHT: NumExample[] = [
  { label: "쾌적", v: [23, 45, 500] }, { label: "쾌적", v: [25, 50, 700] }, { label: "쾌적", v: [22, 40, 400] },
  { label: "덥다", v: [30, 65, 500] }, { label: "덥다", v: [32, 75, 600] }, { label: "덥다", v: [31, 70, 400] },
  { label: "어둡다", v: [23, 45, 3400] }, { label: "어둡다", v: [25, 50, 3600] }, { label: "어둡다", v: [22, 42, 3200] },
  { label: "덥고 어둡다", v: [31, 70, 3400] }, { label: "덥고 어둡다", v: [33, 75, 3600] }, { label: "덥고 어둡다", v: [30, 65, 3300] },
];

const forward = (b: Board, speed: number) => { b.pwm(FAN.a, speed / 1023); b.pwm(FAN.b, 0); };
const stop = (b: Board) => { b.pwm(FAN.a, 0); b.pwm(FAN.b, 0); };

function onLabel(b: Board, label: string) {
  b.print(`AI 가 정한 이름: ${label}`);
  if (label === "쾌적") { setColor(b, RGB, [0, 100, 0]); stop(b); }
  else if (label === "덥다") { setColor(b, RGB, [100, 0, 0]); forward(b, 800); }
  else if (label === "어둡다") { setColor(b, RGB, [100, 100, 100]); stop(b); }
  else if (label === "덥고 어둡다") { setColor(b, RGB, [100, 100, 100]); forward(b, 800); }
}

const behavior: Behavior = (b) => {
  const s = b.state as { last?: string | null };
  if (once(b)) {
    setColor(b, RGB, [0, 0, 0]);
    stop(b);
    b.print("AI 를 기다려요");
  }
  // 노트북이 1.5초마다 send_data() 를 부른다 → 숫자 줄 → AI 가 이름을 정해 바뀌었을 때만 on_label
  every(b, 1.5, () => {
    const { temp, humidity } = b.dht();
    const value = b.adc(LIGHT);
    b.print(`data [${temp}, ${humidity}, ${value}]`);
    const label = predictNumbers(TAUGHT, [temp, humidity, value], SENSOR_FEATURES).label;
    if (label && label !== s.last) {
      s.last = label;
      onLabel(b, label);
    }
  });
};
export default behavior;
