import { once, type Behavior, type Board } from "../engine";

/**
 * 58장 피지컬 AI P8 「박수 · 휘파람 구별」 — 미션 2 mission2_count.py: 노트북 마이크 AI 가 소리를 듣고 이름을 정하면 on_label(label).
 * 박수를 칠 때마다 LED 막대(74HC595, DS 23 · SHCP 5 · STCP 2)가 한 칸씩 늘고(8 넘으면 0), 낮은 「삑」(262Hz).
 * 휘파람이면 막대를 0 으로 되돌리고 높은 「삑」(1047Hz). 수동 부저 25. 부저는 0.2초 울리고 그친다 (time.sleep(0.2)).
 * 이름은 sim.inputs.aiLabel (3D 현장 모형에서 손뼉 · 휘파람을 누르면 잠깐 "박수" · "휘파람" 이 됐다가 "조용" 으로).
 */
const BUZZER = 25;
const BEEP = 0.2;

const showBar = (b: Board, k: number) => b.shift595(2 ** k - 1);

function beep(b: Board, s: { quietAt?: number }, hz: number) {
  b.tone(BUZZER, hz);
  s.quietAt = b.t + BEEP;
}

const behavior: Behavior = (b) => {
  const s = b.state as { last?: string; claps?: number; quietAt?: number };
  if (once(b)) {
    b.tone(BUZZER, 0);
    s.claps = 0;
    showBar(b, 0);
    b.print("AI 를 기다려요");
  }
  if (s.quietAt !== undefined && b.t >= s.quietAt) {
    b.tone(BUZZER, 0);
    s.quietAt = undefined;
  }
  // AI 는 이름이 바뀔 때만 보드에 알린다
  const label = b.aiLabel();
  if (!label || label === s.last) return;
  s.last = label;
  b.print(`AI 가 들은 소리: ${label}`);
  if (label === "박수") {
    s.claps = (s.claps ?? 0) + 1;
    if (s.claps > 8) s.claps = 0;
    showBar(b, s.claps);
    beep(b, s, 262);
  } else if (label === "휘파람") {
    s.claps = 0;
    showBar(b, 0);
    beep(b, s, 1047);
  }
};
export default behavior;
