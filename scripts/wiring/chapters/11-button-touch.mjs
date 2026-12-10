// 센서 S8 "버튼과 터치" — 풀업 버튼(14번) + LED(26번, 220Ω) 은 브레드보드, 터치 패드(4번)는 호일에 악어 클립.
// 두 보드 모두 브레드보드를 보드 위에 둔다. 버튼은 대각선 다리: 한쪽 → 14번, 반대쪽 → 위 − 줄.
// 이 파일의 도우미(buttonPullup · ledRight · ledLeft · railLink · foil · board 그리기 틀)는 23 · 24 · 25 장도 쓴다.
// 확장 보드 판: 맨 부품 + 호일뿐이라 점퍼는 평소 자리(3.3V). 버튼 · LED 는 위 줄 P14 · P26 칸 위 브레드보드, 터치는 아래 줄 P4 칸 S 핀.
//   검정 G 핀이 모두 GND 라 − 줄 없이 버튼 · LED 의 GND 줄을 가까운 G 핀에 바로 꽂는다.
import { COLORS as C, compose, connectionTable, mfWire, mmWire, note, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, button, led, resistor } from "../parts.mjs";
import { mark, pt, rec } from "../record.mjs";

/** + − 줄에서 구멍이 있는 열 (6·12·18… 은 비어 있어 옆 열로) */
export function railCol(c) {
  return (c - 1) % 6 === 5 ? c - 1 : c;
}

/**
 * 풀업 버튼: 다리 (col,e) (col+2,e) (col,f) (col+2,f). 신호는 왼쪽 아래 다리 줄 (col, j),
 * 대각선 반대쪽(오른쪽 위 다리) 줄 (col+2, a) → 점퍼 → 위 − 줄.
 */
export function buttonPullup(bb, col) {
  const b = button(bb, col);
  bb.tint(col, "bottom");
  bb.tint(col + 2, "top");
  const gndRail = bb.rail("top", "-", railCol(col + 2));
  const jumper = mmWire(bb.hole(col + 2, "a"), gndRail, C.black);
  return { svg: [b.svg], jumper, signalHole: bb.hole(col, "j"), cols: { sig: col, gnd: col + 2 } };
}

/** LED 회로(오른쪽으로): 신호 (k, j) → 저항 (k,h)~(k+4,h) → 긴 다리 (k+4, f), 짧은 다리 (k+5, f) → (k+5, j) → 아래 − 줄 */
export function ledRight(bb, k, color = "#e03131") {
  [k, k + 4, k + 5].forEach((c) => bb.tint(c, "bottom"));
  const svg = [resistor(bb.hole(k, "h"), bb.hole(k + 4, "h"), { label: "220Ω" }).svg, led(bb.hole(k + 4, "f"), bb.hole(k + 5, "f"), color).svg];
  const jumper = mmWire(bb.hole(k + 5, "j"), bb.rail("bottom", "-", railCol(k + 5)), C.black);
  return { svg, jumper, signalHole: bb.hole(k, "j"), cols: { sig: k, anode: k + 4, cathode: k + 5 } };
}

/** LED 회로(왼쪽으로, 1장과 같은 꼴): 신호 (k, j) → 저항 (k,h)~(k-5,h) → 긴 다리 (k-5, f), 짧은 다리 (k-6, f) → (k-6, j) → 아래 − 줄 */
export function ledLeft(bb, k, color = "#e03131") {
  [k, k - 5, k - 6].forEach((c) => bb.tint(c, "bottom"));
  const svg = [resistor(bb.hole(k, "h"), bb.hole(k - 5, "h"), { label: "220Ω" }).svg, led(bb.hole(k - 5, "f"), bb.hole(k - 6, "f"), color).svg];
  const jumper = mmWire(bb.hole(k - 6, "j"), bb.rail("bottom", "-", railCol(k - 6)), C.black);
  return { svg, jumper, signalHole: bb.hole(k, "j"), cols: { sig: k, anode: k - 5, cathode: k - 6 } };
}

/** 위 − 줄과 아래 − 줄을 브레드보드 끝 바깥으로 잇는 점퍼 (col 이 1 이면 왼쪽 끝, 아니면 오른쪽 끝 바깥) */
export function railLink(bb, col = 1) {
  const t = bb.rail("top", "-", col), b = bb.rail("bottom", "-", col);
  const x = col === 1 ? bb.x - 10 : bb.x + bb.w + 10;
  return mmWire(t, b, C.black, [{ x, y: t.y }, { x, y: b.y }], "orth");
}

/** 호일 터치 패드 + 악어 클립. 클립 입(선 끝)이 (x, y). 호일은 그 아래 */
export function foil(x, y, label = "호일 터치 패드") {
  const fx = x - 50, fy = y + 18;
  const svg = [
    mark(`<path d="M${fx} ${fy + 6} l22 -6 l26 5 l30 -4 l22 6 l-3 34 l-24 4 l-28 -5 l-26 4 l-22 -3 z" fill="#ced4da" stroke="#868e96" stroke-width="2"/>`),
    mark(`<path d="M${fx + 14} ${fy + 16} l20 4 M${fx + 50} ${fy + 26} l26 -3" stroke="#f8f9fa" stroke-width="2"/>`),
    mark(`<path d="M${x - 7} ${y + 2} l-4 22 h22 l-4 -22 z" fill="#e03131" stroke="#a61e1e" stroke-width="1.5"/>`),
    note(fx + 112, fy + 22, label, "start", 14),
  ];
  rec("parts", { type: "touch", pad: { x: fx - 3, y: fy, w: 103, h: 45 }, clip: pt({ x, y }), label });
  return { svg, clip: { x, y } };
}

/* ───── 장 11 ───── */

function plus() {
  const bb = breadboard({ x: 72, y: 30, cols: 26, rails: { top: true, bottom: true } });
  const b = makePlus({ x: 60, y: bb.y + bb.h + 24 });
  const btn = buttonPullup(bb, 15), lc = ledRight(bb, 21);
  const s14 = b.gpio(14), s26 = b.gpio(26), gnd = b.power("GND"), t4 = b.gpio(4);
  const pad = foil(b.bounds.x + 124, b.bounds.y + b.bounds.h + 22);
  const wires = [
    mfWire(s14, btn.signalHole, C.green), mfWire(s26, lc.signalHole, C.yellow),
    mfWire(gnd, bb.rail("bottom", "-", railCol(bb.nearestCol(gnd.x, true))), C.black),
    btn.jumper, lc.jumper, railLink(bb),
    mfWire(t4, pad.clip, C.orange, [{ x: pad.clip.x, y: t4.y }], "orth"),
  ];
  const rows = [
    { color: C.green, part: `${s14.label} 핀`, to: `${btn.cols.sig}번 줄 (버튼 한쪽 다리)` },
    { color: C.black, part: `버튼 대각선 다리 ${btn.cols.gnd}번 줄`, to: "위 − 줄" },
    { color: C.yellow, part: `${s26.label} 핀`, to: `${lc.cols.sig}번 줄 → 220Ω 저항 → ${lc.cols.anode}번 줄 LED 긴 다리(+)` },
    { color: C.black, part: `LED 짧은 다리(−) ${lc.cols.cathode}번 줄`, to: "아래 − 줄" },
    { color: C.black, part: "GND 핀", to: "아래 − 줄, 위 − 줄 ↔ 아래 − 줄 점퍼" },
    { color: C.orange, part: `${t4.label}`, to: "악어 클립 → 호일" },
  ];
  const table = connectionTable(pad.clip.y + 92, "이렇게 꽂아요 — 버튼 · LED 는 브레드보드, 터치는 호일", rows, b.legend);
  return { body: compose(b.draw([s14, s26, gnd, t4]), [bb.svg, ...btn.svg, ...lc.svg, ...pad.svg], wires, [table.svg]), height: table.bottom };
}

function devkit() {
  const bb = breadboard({ x: 72, y: 30, cols: 26, rails: { top: true, bottom: true } });
  const b = makeDevkit({ x: 95, y: bb.y + bb.h + 24 });
  const btn = buttonPullup(bb, 7), lc = ledRight(bb, 11);
  const s14 = b.gpio(14), s26 = b.gpio(26), gnd = b.power("GND", 0), t4 = b.gpio(4);
  const pad = foil(t4.x, b.bounds.y + b.bounds.h + 22);
  const wires = [
    mfWire(s14, btn.signalHole, C.green), mfWire(s26, lc.signalHole, C.yellow),
    mfWire(gnd, bb.rail("bottom", "-", railCol(bb.nearestCol(gnd.x, true))), C.black),
    btn.jumper, lc.jumper, railLink(bb),
    mfWire(t4, pad.clip, C.orange),
  ];
  const rows = [
    { color: C.green, part: `${s14.label} 핀`, to: `${btn.cols.sig}번 줄 (버튼 한쪽 다리)` },
    { color: C.black, part: `버튼 대각선 다리 ${btn.cols.gnd}번 줄`, to: "위 − 줄" },
    { color: C.yellow, part: `${s26.label} 핀`, to: `${lc.cols.sig}번 줄 → 220Ω 저항 → ${lc.cols.anode}번 줄 LED 긴 다리(+)` },
    { color: C.black, part: `LED 짧은 다리(−) ${lc.cols.cathode}번 줄`, to: "아래 − 줄" },
    { color: C.black, part: "GND 핀", to: "아래 − 줄, 위 − 줄 ↔ 아래 − 줄 점퍼" },
    { color: C.orange, part: `${t4.label} 핀`, to: "악어 클립 → 호일" },
  ];
  const table = connectionTable(pad.clip.y + 92, "이렇게 꽂아요 — 버튼 · LED 는 브레드보드, 터치는 호일", rows, b.legend);
  return { body: compose(b.draw([s14, s26, gnd, t4]), [bb.svg, ...btn.svg, ...lc.svg, ...pad.svg], wires, [table.svg]), height: table.bottom };
}

/**
 * 확장 보드(38핀 확장 보드 + DevKit): 검정 G 핀이 모두 GND 라 − 줄 없이 GND 선을 가까운 G 핀에 바로 꽂는다.
 * 버튼은 왼쪽으로 놓아(신호 다리가 오른쪽 아래) 신호 줄이 P14 칸 바로 위, 대각선 반대쪽(왼쪽 위) 다리 줄 a 칸 → 버튼 왼쪽 열 사이 길로
 * 내려와 P13 칸 G 핀. LED 는 P26 칸 바로 위에서 오른쪽으로, 짧은 다리 줄 → 바로 아래 G 핀. P4 칸 S 핀 → 아래로 악어 클립.
 */
function expansion() {
  const bb = breadboard({ x: 92, y: 30, cols: 26, rails: { top: false, bottom: false } });
  const b = makeExpansion({ x: 22, y: bb.y + bb.h + 30, jumper: "3V3" });
  const s14 = b.gpio(14), s26 = b.gpio(26), t4 = b.gpio(4);
  const col = (px) => Math.round((px - (bb.x + 28)) / 16) + 1;
  // 버튼: 다리 (g,e) (g+2,e) (g,f) (g+2,f). 신호 = 오른쪽 아래 다리 줄 (g+2, j), GND = 대각선 왼쪽 위 다리 줄 (g, a)
  const sigCol = col(s14.x), g = sigCol - 2;
  const btnSvg = button(bb, g).svg;
  bb.tint(sigCol, "bottom");
  bb.tint(g, "top");
  // LED (오른쪽으로): 신호 k → 220Ω → 긴 다리 k+4, 짧은 다리 k+5 (− 줄 점퍼 없이 G 핀으로 바로)
  const k = col(s26.x);
  [k, k + 4, k + 5].forEach((c) => bb.tint(c, "bottom"));
  const ledSvg = [resistor(bb.hole(k, "h"), bb.hole(k + 4, "h"), { label: "220Ω" }).svg, led(bb.hole(k + 4, "f"), bb.hole(k + 5, "f"), "#e03131").svg];
  const ledGndHole = bb.hole(k + 5, "j");
  const gLed = b.ground(ledGndHole, { side: "top", avoid: [s14, s26] });
  // 버튼 GND 선: (g, a) 에서 조금 올라가 버튼 왼쪽 열 사이 길(g-2 · g-1 열 사이)로 내려와 G 핀
  const btnGndHole = bb.hole(g, "a");
  const alley = bb.hole(g - 1, "a").x - 8;
  const gBtn = b.ground({ x: alley, y: btnGndHole.y }, { side: "top", avoid: [s14, s26, gLed] });
  const under = bb.y + bb.h + 10;
  const pad = foil(t4.x, b.bounds.y + b.bounds.h + 22);
  const wires = [
    mfWire(s14, bb.hole(sigCol, "j"), C.green), mfWire(s26, bb.hole(k, "j"), C.yellow),
    mfWire(gBtn, btnGndHole, C.black, [{ x: gBtn.x, y: under }, { x: alley, y: under }, { x: alley, y: btnGndHole.y - 10 }, { x: btnGndHole.x, y: btnGndHole.y - 10 }], "orth"),
    mfWire(gLed, ledGndHole, C.black),
    mfWire(t4, pad.clip, C.orange),
  ];
  const rows = [
    { color: C.green, part: `${s14.label} 칸 S 핀`, to: `${sigCol}번 줄 (버튼 한쪽 다리)` },
    { color: C.black, part: `버튼 대각선 다리 ${g}번 줄`, to: `위 줄 ${gBtn.label} 핀 (검정 G 는 모두 GND)` },
    { color: C.yellow, part: `${s26.label} 칸 S 핀`, to: `${k}번 줄 → 220Ω 저항 → ${k + 4}번 줄 LED 긴 다리(+)` },
    { color: C.black, part: `LED 짧은 다리(−) ${k + 5}번 줄`, to: `위 줄 ${gLed.label} 핀` },
    { color: C.orange, part: `아래 줄 ${t4.label} 칸 S 핀`, to: "악어 클립 → 호일" },
  ];
  const table = connectionTable(pad.clip.y + 92, "이렇게 꽂아요 — 버튼 · LED 는 브레드보드, 터치는 호일", rows, b.legend);
  const title = `확장 보드(ESP32 38핀 확장 보드 + DevKit) 버튼과 터치 배선도: 버튼은 브레드보드 가운데 홈에 걸쳐 ${g} · ${sigCol}번 줄에 꽂고, 위 줄 P14 칸 S 핀 → ${sigCol}번 줄(버튼 한쪽 다리), 대각선 반대쪽 ${g}번 줄 → 위 줄 ${gBtn.label} 핀. LED 는 위 줄 P26 칸 S 핀 → ${k}번 줄 → 220Ω 저항 → ${k + 4}번 줄의 긴 다리(+), 짧은 다리(−) ${k + 5}번 줄 → 위 줄 ${gLed.label} 핀(검정 G 핀은 모두 GND). 아래 줄 P4 칸 S 핀에 꽂은 선 끝을 악어 클립으로 호일에. JUMP 점퍼는 3.3V 쪽`;
  return svgDoc("wbtx", title, compose(b.draw([s14, s26, gBtn, gLed, t4]), [bb.svg, btnSvg, ...ledSvg, ...pad.svg], wires, [table.svg]), table.bottom);
}

const T = {
  plus: "버튼과 터치 배선도(ESP32 Plus 확장 보드): 버튼은 브레드보드 가운데 홈에 걸쳐 15 · 17번 줄에 꽂고, 보드 위쪽 io14 핀 → 15번 줄(버튼 한쪽 다리), 대각선 반대쪽 17번 줄 → 위 − 줄. LED 는 io26 핀 → 21번 줄 → 220Ω 저항 → 25번 줄의 긴 다리(+), 짧은 다리(−) 26번 줄 → 아래 − 줄. 보드 GND → 아래 − 줄, 위 − 줄과 아래 − 줄은 점퍼로 이어요. ANALOG 묶음 io4 의 S 핀에 꽂은 선 끝을 악어 클립으로 호일에",
  devkit: "기본 보드(ESP32 DevKit 38핀) 버튼과 터치 배선도: 버튼은 브레드보드 가운데 홈에 걸쳐 7 · 9번 줄에 꽂고, D14 핀 → 7번 줄(버튼 한쪽 다리), 대각선 반대쪽 9번 줄 → 위 − 줄. LED 는 D26 핀 → 11번 줄 → 220Ω 저항 → 15번 줄의 긴 다리(+), 짧은 다리(−) 16번 줄 → 아래 − 줄. 보드 GND → 아래 − 줄, 위 − 줄과 아래 − 줄은 점퍼로 이어요. D4 핀에 꽂은 선 끝을 악어 클립으로 호일에",
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wbt", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wbtk", T.devkit, r.body, r.height); },
    expansion,
  },
};
