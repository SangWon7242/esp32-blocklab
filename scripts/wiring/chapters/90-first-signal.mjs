// 체험 T1 "내 손으로 만드는 신호등" — 한 브레드보드가 세 단계로 자란다.
//   1단계 wiring-one-led.svg  : 빨강 LED 하나(13번)
//   2단계 wiring-traffic.svg  : + 노랑(14번) · 초록(16번) = 신호등 (3장과 같은 LED 자리)
//   3단계 wiring-crosswalk.svg: + 보행자 버튼(25번, 풀업 — 대각선 다리는 위 − 줄)
// 두 보드 모두 브레드보드를 보드 위에 두고, 25번은 두 보드 모두 13 · 14 · 16 보다 오른쪽이라 선이 엇갈리지 않는다.
// 확장 보드(점퍼 3.3V — LED 와 버튼뿐): 16번(P16)이 아래 줄이라 보드 아래로 나와 오른쪽 바깥 길로 올라온다.
//   그래서 초록 LED 를 맨 오른쪽(26번 줄)에, 버튼은 노랑과 초록 사이(14 · 16번 줄)에 둔다 — 선이 엇갈리지 않게.
//   + − 줄 없이 GND 는 바로(검정 G 는 모두 GND): 빨강 → 전원 헤더 GND, 노랑 → P12 칸 G, 버튼 → P33 칸 G, 초록 → P32 칸 G.
//   보드는 x 18 (오른쪽 바깥 길이 그림 폭 안에 들게).
import { COLORS as C, compose, connectionTable, mfWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, button } from "../parts.mjs";
import { ledCircuit, route } from "./01-led.mjs";
import { buttonPullup, railLink } from "./11-button-touch.mjs";

const LEDS = [
  { gpio: 13, wire: C.purple, led: "#e03131", name: "빨강" },
  { gpio: 14, wire: C.yellow, led: "#fab005", name: "노랑" },
  { gpio: 16, wire: C.green, led: "#2f9e44", name: "초록" },
];
const KS = [6, 13, 21]; // 3장과 같은 신호 열
const BUTTON_COL = 25; // 버튼 다리 25 · 27번 줄
const BUTTON_GPIO = 25;

function draw(kind, stage) {
  const isPlus = kind === "plus";
  const withButton = stage === 3;
  const leds = stage === 1 ? LEDS.slice(0, 1) : LEDS;
  const bb = breadboard({ x: isPlus ? 96 : 80, y: 30, cols: 30, rails: { top: withButton, bottom: true } });
  const gap = 40;
  const b = isPlus ? makePlus({ x: 56, y: bb.y + bb.h + gap }) : makeDevkit({ x: 110, y: bb.y + bb.h + gap });
  const laneAbove = bb.y + bb.h + gap / 2;
  const parts = [bb.svg], wires = [], used = [], rows = [];

  const circs = leds.map((l, i) => ledCircuit(bb, KS[i], { span: 3, color: l.led }));
  circs.forEach((c) => parts.push(...c.svg));
  leds.forEach((l, i) => {
    const p = b.gpio(l.gpio), h = circs[i].signalHole;
    used.push(p);
    if (p.side === "bot") {
      // DevKit 의 16번(RX2)은 아래 줄: 보드 아래로 나와 오른쪽 바깥 길로 올라온다
      const below = b.bounds.y + b.bounds.h + 14, outX = b.bounds.x + b.bounds.w + 18;
      wires.push(mfWire(p, h, l.wire, [{ x: p.x, y: below }, { x: outX, y: below }, { x: outX, y: laneAbove }, { x: h.x, y: laneAbove }], "orth"));
    } else {
      wires.push(mfWire(p, h, l.wire, route(p, h, laneAbove), "orth"));
    }
    const c = circs[i].cols;
    rows.push({ color: l.wire, part: `${p.label} 핀`, to: `${c.sig}번 줄 → 220Ω 저항 → ${c.anode}번 줄 ${l.name} LED 긴 다리(+)` });
  });

  if (withButton) {
    const btn = buttonPullup(bb, BUTTON_COL);
    parts.push(...btn.svg);
    const p = b.gpio(BUTTON_GPIO);
    used.push(p);
    wires.push(mfWire(p, btn.signalHole, C.blue, route(p, btn.signalHole, laneAbove + 8), "orth"), btn.jumper, railLink(bb));
    rows.push({ color: C.blue, part: `${p.label} 핀`, to: `${btn.cols.sig}번 줄 (보행자 버튼 한쪽 다리)` });
    rows.push({ color: C.black, part: `버튼 대각선 다리 ${btn.cols.gnd}번 줄`, to: "위 − 줄, 위 − 줄 ↔ 아래 − 줄 점퍼" });
  }

  const gnd = b.power("GND");
  const gRail = bb.rail("bottom", "-", 4);
  wires.push(mfWire(gnd, gRail, C.black, route(gnd, gRail, laneAbove), "orth"));
  used.push(gnd);
  circs.forEach((c) => wires.push(c.jumper));
  rows.push({ color: C.black, part: `LED 짧은 다리(−) ${circs.map((c) => c.cols.cathode).join(" · ")}번 줄`, to: "아래 − 줄 → GND" });

  const tableY = b.bounds.y + b.bounds.h + (isPlus ? 16 : 34);
  const heading = ["", "1단계 — LED 하나를 저항과 함께", "2단계 — LED 세 개, 저항도 하나씩", "3단계 — 신호등 + 보행자 버튼"][stage];
  const table = connectionTable(tableY, `이렇게 꽂아요 · ${heading}`, rows, b.legend);
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit), 점퍼 3.3V ─────
 * 검정 G 핀이 모두 GND 라 − 줄 없이 LED 짧은 다리 줄 · 버튼 대각선 다리 줄을 G 핀에 바로 꽂는다.
 * 빨강 짧은 다리(2번 줄)는 바로 아래 왼쪽 위 전원 헤더 GND 가 가장 가깝다. 노랑 → P12 칸 G, 버튼 → P33 칸 G, 초록 → P32 칸 G.
 * 부품 줄과 보드 칸 순서가 같아 선이 엇갈리지 않게, 오른쪽으로 가는 선일수록 높은 길(브레드보드 가까이)로.
 */
const XKS = [6, 12, 26]; // 빨강 · 노랑 · 초록 신호 열
const XBUTTON = 14;
function drawExpansion(stage) {
  const withButton = stage === 3;
  const leds = stage === 1 ? LEDS.slice(0, 1) : LEDS;
  const bb = breadboard({ x: 72, y: 30, cols: 28, rails: { top: false, bottom: false } });
  const b = makeExpansion({ x: 18, y: bb.y + bb.h + 76, jumper: "3V3" });
  const top = b.bounds.y, bot = top + b.bounds.h - 24;
  const lane = (k) => top - 12 - k * 9;
  const parts = [], wires = [], used = [], rows = [];

  const circs = leds.map((l, i) => ledCircuit(bb, XKS[i], { span: 3, color: l.led }));
  circs.forEach((c) => parts.push(...c.svg));
  let btnSvg = null;
  if (withButton) {
    btnSvg = button(bb, XBUTTON).svg;
    bb.tint(XBUTTON, "bottom"); bb.tint(XBUTTON + 2, "top");
  }
  parts.unshift(bb.svg); // 옅은 칠(tint)이 들어간 뒤에 그린다
  if (btnSvg) parts.push(btnSvg);
  const go = (p, h, color, k) => mfWire(p, h, color, route(p, h, lane(k)), "orth");
  // 선마다 길: 빨강 신호 0 · 빨강 GND 0, 노랑 GND 1 · 노랑 신호 2, 버튼 신호 3 · 버튼 GND 4, 초록 GND 4 · 초록 신호(오른쪽 바깥) 1
  const LANE = { 13: 0, 14: 2, 16: 1 };
  const GLANE = [0, 1, 4];
  const pins = leds.map((l) => b.gpio(l.gpio));
  const bPin = withButton ? b.gpio(BUTTON_GPIO) : null;
  used.push(...pins, ...(bPin ? [bPin] : []));
  // GND 핀: 빨강은 전원 헤더 GND(바로 아래), 노랑 · 초록은 가까운 G 핀 — 단계가 바뀌어도 같은 핀이게 모든 신호 핀을 피한다
  const allSig = [...LEDS.map((l) => b.gpio(l.gpio)), b.gpio(BUTTON_GPIO)];
  const gPins = [];
  circs.forEach((c, i) => {
    const hole = bb.hole(c.cols.cathode, "j");
    // 5V 칸 G 는 S 핀이 5V 라 헷갈리지 않게, 빨강 신호선을 건너지 않게 비킨다
    const g = i === 0 ? b.power("GND", 2) : b.ground(hole, { side: "top", avoid: [...allSig, ...gPins, "top:5V:S"] });
    gPins.push(g);
  });
  let gBtn = null;
  if (withButton) {
    const hole = bb.hole(XBUTTON + 2, "a"), ax = hole.x + 24;
    // P25(버튼 신호) 오른쪽 G 가운데 가장 가까운 것 — 노랑 GND(P12)와 P27 · P26 은 버튼 신호선을 건너므로 비킨다
    gBtn = b.ground({ x: ax + 56, y: hole.y }, { side: "top", avoid: [...allSig, ...gPins, "top:P27:S", "top:P26:S"] });
    wires.push(go(bPin, bb.hole(XBUTTON, "j"), C.blue, 3));
    wires.push(mfWire(gBtn, hole, C.black, [{ x: gBtn.x, y: lane(4) }, { x: ax, y: lane(4) }, { x: ax, y: hole.y + 8 }, { x: hole.x, y: hole.y + 8 }], "orth"));
  }
  leds.forEach((l, i) => {
    const p = pins[i], h = circs[i].signalHole, c = circs[i].cols;
    if (l.gpio === 16) {
      // 아래 줄 P16: 보드 아래로 나와 오른쪽 바깥 길로 올라와 신호 줄
      const outX = 636, below = bot + 10;
      wires.push(mfWire(p, h, l.wire, [{ x: p.x, y: below }, { x: outX, y: below }, { x: outX, y: lane(LANE[16]) }, { x: h.x, y: lane(LANE[16]) }], "orth"));
    } else {
      wires.push(go(p, h, l.wire, LANE[l.gpio]));
    }
    wires.push(go(gPins[i], bb.hole(c.cathode, "j"), C.black, GLANE[i]));
    rows.push({ color: l.wire, part: `${l.gpio === 16 ? "아래 줄 " : ""}${p.label} 칸 S`, to: `${c.sig}번 줄 → 220Ω 저항 → ${c.anode}번 줄 ${l.name} LED 긴 다리(+)` });
    rows.push({ color: C.black, part: `${l.name} 짧은 다리(−) ${c.cathode}번 줄`, to: i === 0 ? "왼쪽 위 전원 헤더 GND" : `위 줄 ${gPins[i].label} 핀${i === 1 ? " (검정 G 는 모두 GND)" : ""}` });
  });
  used.push(...gPins);
  if (withButton) {
    used.push(gBtn);
    rows.push({ color: C.blue, part: `${bPin.label} 칸 S`, to: `${XBUTTON}번 줄 (보행자 버튼 한쪽 다리)` });
    rows.push({ color: C.black, part: `버튼 대각선 다리 ${XBUTTON + 2}번 줄(a 칸)`, to: `위 줄 ${gBtn.label} 핀` });
  }

  const heading = ["", "1단계 — LED 하나를 저항과 함께", "2단계 — LED 세 개, 저항도 하나씩", "3단계 — 신호등 + 보행자 버튼"][stage];
  const table = connectionTable(b.bounds.y + b.bounds.h + 16, `이렇게 꽂아요 · ${heading}`, rows, b.legend, { columns: 1 });
  return { body: compose(b.draw(used, { note: "left" }), parts, wires, [table.svg]), height: table.bottom };
}

const T = {
  1: {
    plus: "1단계 배선도(ESP32 Plus 확장 보드): 보드 위쪽 io13 → 브레드보드 6번 줄 → 220Ω 저항 → 3번 줄 빨강 LED 긴 다리(+). 짧은 다리(−) 2번 줄 → 점퍼선 → − 줄 → 보드 GND",
    devkit: "1단계 배선도(기본 보드 DevKit 38핀): D13 → 브레드보드 6번 줄 → 220Ω 저항 → 3번 줄 빨강 LED 긴 다리(+). 짧은 다리(−) 2번 줄 → 점퍼선 → − 줄 → 보드 GND",
    expansion: "확장 보드(ESP32 38핀 확장 보드 + DevKit) 1단계 배선도: JUMP 점퍼는 평소 자리(3.3V 쪽). 위 줄 P13 칸 S 핀 → 브레드보드 6번 줄 → 220Ω 저항 → 3번 줄 빨강 LED 긴 다리(+). 짧은 다리(−) 2번 줄 → 바로 아래 왼쪽 위 전원 헤더 GND 핀",
  },
  2: {
    plus: "2단계 신호등 배선도(ESP32 Plus 확장 보드): io13 → 6번 줄 → 220Ω → 3번 줄 빨강 LED, io14 → 13번 줄 → 220Ω → 10번 줄 노랑 LED, io16 → 21번 줄 → 220Ω → 18번 줄 초록 LED. 짧은 다리(−)는 2 · 9 · 17번 줄에서 점퍼선으로 − 줄, − 줄은 보드 GND",
    devkit: "2단계 신호등 배선도(기본 보드 DevKit 38핀): D13 → 6번 줄 → 220Ω → 3번 줄 빨강 LED, D14 → 13번 줄 → 220Ω → 10번 줄 노랑 LED, 아래 줄 RX2(16) → 보드 바깥으로 돌아 21번 줄 → 220Ω → 18번 줄 초록 LED. 짧은 다리(−)는 2 · 9 · 17번 줄에서 점퍼선으로 − 줄, − 줄은 보드 GND",
    expansion: "확장 보드(ESP32 38핀 확장 보드 + DevKit) 2단계 신호등 배선도: JUMP 점퍼는 평소 자리(3.3V 쪽). P13 칸 S 핀 → 6번 줄 → 220Ω → 3번 줄 빨강 LED, P14 칸 S 핀 → 12번 줄 → 220Ω → 9번 줄 노랑 LED, 아래 줄 P16 칸 S 핀 → 보드 아래로 나와 오른쪽 바깥으로 돌아 26번 줄 → 220Ω → 23번 줄 초록 LED. 짧은 다리(−)는 − 줄 없이 바로: 빨강 2번 줄 → 왼쪽 위 전원 헤더 GND, 노랑 8번 줄 → 위 줄 P12 칸 G 핀, 초록 22번 줄 → 위 줄 P32 칸 G 핀(검정 G 핀은 모두 GND)",
  },
  3: {
    plus: "3단계 보행자 신호등 배선도(ESP32 Plus 확장 보드): 2단계 신호등에 버튼을 더해요. 버튼은 가운데 홈에 걸쳐 25 · 27번 줄, io25 → 25번 줄(버튼 한쪽 다리), 대각선 반대쪽 27번 줄 → 위 − 줄, 위 − 줄과 아래 − 줄은 점퍼선으로 이어요",
    devkit: "3단계 보행자 신호등 배선도(기본 보드 DevKit 38핀): 2단계 신호등에 버튼을 더해요. 버튼은 가운데 홈에 걸쳐 25 · 27번 줄, D25 → 25번 줄(버튼 한쪽 다리), 대각선 반대쪽 27번 줄 → 위 − 줄, 위 − 줄과 아래 − 줄은 점퍼선으로 이어요",
    expansion: "확장 보드(ESP32 38핀 확장 보드 + DevKit) 3단계 보행자 신호등 배선도: JUMP 점퍼는 평소 자리(3.3V 쪽). 2단계 신호등에 버튼을 더해요. 버튼은 노랑과 초록 LED 사이, 가운데 홈에 걸쳐 14 · 16번 줄: P25 칸 S 핀 → 14번 줄(버튼 한쪽 다리), 대각선 반대쪽 16번 줄(a 칸) → 버튼 오른쪽으로 내려와 위 줄 P33 칸 G 핀(검정 G 핀은 모두 GND)",
  },
};

const pair = (stage, id) => ({
  plus: () => { const r = draw("plus", stage); return svgDoc(id, T[stage].plus, r.body, r.height); },
  devkit: () => { const r = draw("devkit", stage); return svgDoc(`${id}k`, T[stage].devkit, r.body, r.height); },
  expansion: () => { const r = drawExpansion(stage); return svgDoc(`${id}x`, T[stage].expansion, r.body, r.height); },
});

export default {
  "wiring-one-led.svg": pair(1, "fs1"),
  "wiring-traffic.svg": pair(2, "fs2"),
  "wiring-crosswalk.svg": pair(3, "fs3"),
};
