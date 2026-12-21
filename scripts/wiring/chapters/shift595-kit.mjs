// 74HC595 + LED 8개(각 220Ω) 한 벌 — 키트 「시프트 레지스터」 를 쓰는 챕터의 공통 도우미 (rgb-module-kit.mjs 와 같은 쓰임).
// 수업 핀은 DS 23 · SHCP 5 · STCP 2 (src/devices/specs/led.ts 의 shift595 기본값).
//
// 칩은 반달 홈이 오른쪽(parts.mjs shift595 기본 flip) — 보드에서 오는 DS · SHCP · STCP 와 VCC · MR · OE 가 모두 아래 칸.
//   위 칸(e) 왼→오: GND Q7 Q6 Q5 Q4 Q3 Q2 Q1      아래 칸(f) 왼→오: Q7' MR SHCP STCP OE DS Q0 VCC
// LED 는 칩 오른쪽에 Q0 · Q1 … Q7 순서(왼→오)로 — show_bar(k) 가 왼쪽부터 k 칸을 채운다.
//   Q0      아래 칸: Q0 줄 → 220Ω → LED 긴 다리, 짧은 다리 줄 → 점퍼 → 아래 − 줄 (01-led.mjs 의 ledCircuit 꼴)
//   Q1~Q7   위 칸: Q 줄(a) → 점퍼(브레드보드 위로 넘어가는 길, Q1 이 가장 안쪽) → LED 긴 다리 줄(a),
//           LED 짧은 다리 줄(a) → 220Ω → 위 − 줄 (저항이 짧은 다리 쪽에 있어도 LED 하나에 저항 하나라 같다)
// 칩 전원: VCC · MR → 아래 + 줄, OE · GND → − 줄 (OE 아래, GND 위). 위 − 줄과 아래 − 줄은 왼쪽 점퍼(railLink)로.
// 보드 쪽은 챕터가 잇는다: holes.DS · SHCP · STCP (아래 칸 j), rails.plus (아래 + 줄) · rails.gnd (아래 − 줄).
import { COLORS as C, mmWire } from "../common.mjs";
import { led, resistor, shift595 } from "../parts.mjs";
import { railLink } from "./11-button-touch.mjs";

/** LED 8개 색 (왼→오 Q0~Q7). 키트 LED 는 빨강 · 노랑 · 초록이 섞여 있다 */
export const SR_LED_COLORS = ["#e03131", "#e03131", "#fab005", "#fab005", "#2f9e44", "#2f9e44", "#1c7ed6", "#1c7ed6"];
/** Q 점퍼가 브레드보드 위로 넘어가는 길: 첫 길(Q1)은 판 위 끝에서 SR_LANE_GAP, 그다음은 SR_LANE_STEP 씩 위로 */
export const SR_LANE_GAP = 10, SR_LANE_STEP = 9;
/** 판 위에 비워 둘 높이 (Q7 길까지 + 여유) */
export const SR_TOP_SPAN = SR_LANE_GAP + SR_LANE_STEP * 6 + 8;

/**
 * 브레드보드 bb 위에 칩(col ~ col+7) · 저항 8 · LED 8 · 점퍼를 놓는다. col 은 2 가 알맞다 (LED 가 col+9 ~ col+25 까지).
 * 반환 { svg, jumpers, holes: { DS, SHCP, STCP }, rails: { plus, gnd }, cols, chip, leds: [{ q, anode, cathode, color }] }
 *   rails.plus · rails.gnd 는 열을 받아 그 열 가까운 아래 + · − 줄 구멍을 준다 (보드 3V3 · GND 선 끝)
 */
export function shift595Bar(bb, col = 2, { colors = SR_LED_COLORS } = {}) {
  const chip = shift595(bb, col);
  const H = (c, r) => bb.hole(c, r);
  const svg = [chip.svg], jumpers = [], leds = [];
  const qCol = (k) => chip.col[`Q${k}`];
  // Q0: 아래 칸, Q0 줄 → 220Ω (col+6 → col+9) → LED (col+9, col+10)
  const q0 = qCol(0), a0 = col + 9, c0 = col + 10;
  [q0, a0, c0].forEach((c) => bb.tint(c, "bottom"));
  svg.push(resistor(H(q0, "h"), H(a0, "h"), { label: "220Ω", drawLabel: false }).svg);
  svg.push(led(H(a0, "f"), H(c0, "f"), colors[0], { label: false, lift: 22 }).svg);
  jumpers.push(mmWire(H(c0, "j"), bb.rail("bottom", "-", c0), C.black));
  leds.push({ q: 0, anode: a0, cathode: c0, color: colors[0] });
  // Q1~Q7: 위 칸, 점퍼로 LED 줄까지 (Q1 이 가장 안쪽 길)
  for (let k = 1; k <= 7; k++) {
    const q = qCol(k), an = col + 10 + 2 * k, ca = an + 1;
    [q, an, ca].forEach((c) => bb.tint(c, "top"));
    const lane = bb.y - SR_LANE_GAP - SR_LANE_STEP * (k - 1);
    const from = H(q, "a"), to = H(an, "a");
    jumpers.push(mmWire(from, to, C.orange, [{ x: from.x, y: lane }, { x: to.x, y: lane }], "orth"));
    svg.push(led(H(an, "c"), H(ca, "c"), colors[k], { up: false, label: false, lift: 24 }).svg);
    svg.push(resistor(H(ca, "a"), bb.rail("top", "-", ca), { label: "220Ω", drawLabel: false }).svg);
    leds.push({ q: k, anode: an, cathode: ca, color: colors[k] });
  }
  // 칩 전원
  jumpers.push(mmWire(chip.hole("VCC"), bb.rail("bottom", "+", chip.col.VCC), C.red));
  jumpers.push(mmWire(chip.hole("MR"), bb.rail("bottom", "+", chip.col.MR), C.red));
  jumpers.push(mmWire(chip.hole("OE"), bb.rail("bottom", "-", chip.col.OE), C.black));
  jumpers.push(mmWire(chip.hole("GND"), bb.rail("top", "-", chip.col.GND), C.black));
  jumpers.push(railLink(bb, 1));
  ["DS", "SHCP", "STCP", "VCC", "MR", "OE"].forEach((n) => bb.tint(chip.col[n], "bottom"));
  bb.tint(chip.col.GND, "top");
  return {
    svg, jumpers, chip, leds,
    holes: { DS: chip.hole("DS"), SHCP: chip.hole("SHCP"), STCP: chip.hole("STCP") },
    rails: { plus: (c) => bb.rail("bottom", "+", c), gnd: (c) => bb.rail("bottom", "-", c) },
    cols: { ...chip.col, chip: [col, col + 7], leds: [a0, col + 25] },
  };
}

/** 연결 표 줄 (보드 핀 글은 where(핀) 이 만든다) */
export function shift595Rows(b, sr, where, { power = "3V3", gnd = "GND" } = {}) {
  const c = sr.cols;
  return [
    { color: C.yellow, part: where(b.gpio(23)), to: `칩 DS (${c.DS}번 줄)` },
    { color: C.green, part: where(b.gpio(5)), to: `칩 SHCP (${c.SHCP}번 줄)` },
    { color: C.blue, part: where(b.gpio(2)), to: `칩 STCP (${c.STCP}번 줄)` },
    { color: C.red, part: `${power} · 칩 VCC · MR`, to: "아래 + 줄" },
    { color: C.black, part: `${gnd} · 칩 OE · GND`, to: "− 줄 (위 − 줄과 아래 − 줄은 왼쪽 점퍼로)" },
    { color: C.orange, part: `칩 Q1~Q7 (${c.Q1}~${c.Q7}번 줄)`, to: "점퍼 → LED 긴 다리 줄, 짧은 다리 줄 → 220Ω → 위 − 줄" },
    { color: "#5c636a", part: `칩 Q0 (${c.Q0}번 줄)`, to: `220Ω → ${sr.leds[0].anode}번 줄 LED, 짧은 다리 → 아래 − 줄` },
  ];
}
