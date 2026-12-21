// 센서 S25 "두 가지 부저" — 풀업 버튼(14), 능동 부저 + → 25번, 수동 부저 + → 32번. 세 부품 모두 브레드보드(보드 위).
// 6장(초시계와 타이머)의 버튼 · 부저 꼴을 그대로 쓴다: 버튼은 대각선 다리 → 위 − 줄, 부저 − 다리 → 아래 − 줄.
// Plus: io14 · io25 는 위 한 줄. io32 는 위 줄에 없어 아래 줄 io32 에서 보드 오른쪽 바깥으로 돌아 올라온다(31장 io33 과 같은 길).
//   브레드보드 − 줄은 위 줄 GND → 아래 − 줄, 위 − 줄 ↔ 아래 − 줄 점퍼.
// DevKit: D14 · D25 · D32 가 모두 위 줄. 위 줄 GND → 아래 − 줄.
// 확장 보드(점퍼 3.3V — 맨 부품뿐): P14 · P25 · P32 칸 S 핀이 모두 위 줄. + − 줄 없이 GND 선을 가까운 G 핀에 바로(6장과 같은 길).
import { COLORS as C, compose, connectionTable, mfWire, mmWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, button, buzzer } from "../parts.mjs";
import { railCol, railLink } from "./11-button-touch.mjs";

const TITLE = "이렇게 꽂아요 — 버튼 하나, 능동 부저(스티커) 하나, 수동 부저(초록 판) 하나";
const label = (at, s, size = 13, anchor = "middle") =>
  `<text x="${at.x}" y="${at.y}" text-anchor="${anchor}" dominant-baseline="central" font-size="${size}" font-weight="700" fill="#343a40" stroke="#f1f3f5" stroke-width="4" paint-order="stroke">${s}</text>`;

/** 풀업 버튼: 다리 (col,e)(col+2,e)(col,f)(col+2,f), 신호 (col, j), 대각선 (col+2, a) → 위 − 줄 */
function pullButton(bb, col) {
  const btn = button(bb, col);
  bb.tint(col, "bottom");
  bb.tint(col + 2, "top");
  const jumper = mmWire(bb.hole(col + 2, "a"), bb.rail("top", "-", railCol(col + 2)), C.black);
  return { svg: [btn.svg, label(bb.hole(col + 1, "i"), "버튼", 13)], jumper, signalHole: bb.hole(col, "j"), cols: { sig: col, gnd: col + 2 } };
}

/** 부저: + 다리 (p, f), − 다리 (p+3, f). 신호 (p, j), − 쪽 (p+3, j) → 아래 − 줄 */
function buzzerCircuit(bb, p, active) {
  [p, p + 3].forEach((c) => bb.tint(c, "bottom"));
  const svg = buzzer(bb.hole(p, "f"), bb.hole(p + 3, "f"), { active }).svg;
  const at = { x: (bb.hole(p, "c").x + bb.hole(p + 3, "c").x) / 2, y: bb.hole(p, "c").y };
  const jumper = mmWire(bb.hole(p + 3, "j"), bb.rail("bottom", "-", railCol(p + 3)), C.black);
  return { svg: [svg, label(at, active ? "능동" : "수동")], jumper, signalHole: bb.hole(p, "j"), cols: { plus: p, minus: p + 3 } };
}

function circuits(bb, { btn, act, pas }) {
  const b = pullButton(bb, btn), a = buzzerCircuit(bb, act, true), z = buzzerCircuit(bb, pas, false);
  return { b, a, z, svg: [...b.svg, ...a.svg, ...z.svg], jumpers: [b.jumper, a.jumper, z.jumper, railLink(bb)] };
}

function bbRows(p, c, gndPart) {
  return [
    { color: C.green, part: `${p.btn.label} 핀`, to: `${c.b.cols.sig}번 줄 (버튼 한쪽 다리), 대각선 다리 ${c.b.cols.gnd}번 줄 → 위 − 줄` },
    { color: C.orange, part: `${p.act.label} 핀`, to: `${c.a.cols.plus}번 줄 능동 부저 + 다리 (− 다리 ${c.a.cols.minus}번 줄 → 아래 − 줄)` },
    { color: C.blue, part: `${p.pas.label} 핀`, to: `${c.z.cols.plus}번 줄 수동 부저 + 다리 (− 다리 ${c.z.cols.minus}번 줄 → 아래 − 줄)` },
    { color: C.black, part: gndPart, to: "아래 − 줄, 위 − 줄 ↔ 아래 − 줄 점퍼" },
  ];
}

/* ───── ESP32 Plus ───── */
function plus() {
  const bb = breadboard({ x: 122, y: 30, cols: 26, rails: { top: true, bottom: true } });
  const bbBottom = bb.y + bb.h;
  const b = makePlus({ x: 110, y: bbBottom + 30 });
  const c = circuits(bb, { btn: 12, act: 17, pas: 23 });
  const Y = b.bounds.y;
  const p = { btn: b.gpio(14), act: b.gpio(25), pas: b.gpio(32, { at: "bottom" }), gnd: b.power("GND") };
  const gr = bb.rail("bottom", "-", railCol(bb.nearestCol(p.gnd.x, true)));
  // io32: 아래 줄에서 보드 아래로 나와 오른쪽 바깥을 돌아 브레드보드와 보드 사이 길로 23번 줄에
  const right = b.bounds.x + b.bounds.w + 22, laneY = bbBottom + 14;
  const wires = [
    mfWire(p.btn, c.b.signalHole, C.green), mfWire(p.act, c.a.signalHole, C.orange),
    mfWire(p.pas, c.z.signalHole, C.blue, [{ x: p.pas.x, y: Y + 290 }, { x: right, y: Y + 290 }, { x: right, y: laneY }, { x: c.z.signalHole.x, y: laneY }], "orth"),
    mfWire(p.gnd, gr, C.black),
    ...c.jumpers,
  ];
  const used = [p.btn, p.act, p.pas, p.gnd];
  const rows = bbRows({ ...p, pas: { label: "아래 줄 io32" } }, c, "위 줄 GND 핀");
  const table = connectionTable(Y + 312, TITLE, rows, "plus");
  return { body: compose(b.draw(used), [bb.svg, ...c.svg], wires, [table.svg]), height: table.bottom, c };
}

/* ───── 기본 보드(DevKit 38핀) ───── */
function devkit() {
  const bb = breadboard({ x: 72, y: 30, cols: 26, rails: { top: true, bottom: true } });
  const b = makeDevkit({ x: 95, y: bb.y + bb.h + 30 });
  const c = circuits(bb, { btn: 9, act: 13, pas: 19 });
  const p = { btn: b.gpio(14), act: b.gpio(25), pas: b.gpio(32), gnd: b.power("GND", 0) };
  const wires = [
    mfWire(p.btn, c.b.signalHole, C.green), mfWire(p.act, c.a.signalHole, C.orange), mfWire(p.pas, c.z.signalHole, C.blue),
    mfWire(p.gnd, bb.rail("bottom", "-", railCol(bb.nearestCol(p.gnd.x, true))), C.black),
    ...c.jumpers,
  ];
  const used = [p.btn, p.act, p.pas, p.gnd];
  const rows = bbRows(p, c, `${p.gnd.label} 핀 (위 줄)`);
  const table = connectionTable(b.bounds.y + b.bounds.h + 16, TITLE, rows, "devkit");
  return { body: compose(b.draw(used), [bb.svg, ...c.svg], wires, [table.svg]), height: table.bottom, c };
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit), 점퍼 3.3V ─────
 * 6장 확장 보드와 같은 꼴: 버튼 대각선 다리(위 칸 a)는 빈 길을 따라 위 줄 G 핀으로, 부저 − 다리는 가까운 G 핀으로 바로.
 */
function expansion() {
  const bb = breadboard({ x: 92, y: 30, cols: 26, rails: { top: false, bottom: false } });
  const b = makeExpansion({ x: 22, y: bb.y + bb.h + 56, jumper: "3V3" });
  const top = b.bounds.y;
  const lane = (k) => top - 12 - k * 9;
  const X = (col) => bb.hole(col, "a").x;
  const parts = [bb.svg];
  const A = { g: 11, s: 13 }, Z1 = { p: 16, m: 19 }, Z2 = { p: 21, m: 24 };
  parts.push(button(bb, A.g).svg, label(bb.hole(A.g + 1, "i"), "버튼"));
  bb.tint(A.s, "bottom"); bb.tint(A.g, "top");
  for (const [z, active] of [[Z1, true], [Z2, false]]) {
    [z.p, z.m].forEach((col) => bb.tint(col, "bottom"));
    parts.push(buzzer(bb.hole(z.p, "f"), bb.hole(z.m, "f"), { active }).svg);
    parts.push(label({ x: (X(z.p) + X(z.m)) / 2, y: bb.hole(z.p, "c").y }, active ? "능동" : "수동"));
  }

  const p = { btn: b.gpio(14), act: b.gpio(25), pas: b.gpio(32) };
  const used = [p.btn, p.act, p.pas];
  const H = (col) => bb.hole(col, "j");
  const go = (pin, hole, color, k) => mfWire(pin, hole, color, [{ x: pin.x, y: lane(k) }, { x: hole.x, y: lane(k) }], "orth");
  const viaAlley = (g, hole, ax, k) => mfWire(g, hole, C.black, [{ x: g.x, y: lane(k) }, { x: ax, y: lane(k) }, { x: ax, y: hole.y + 8 }, { x: hole.x, y: hole.y + 8 }], "orth");
  const aHole = bb.hole(A.g, "a"), aX = X(A.g) - 24;
  const gA = b.ground({ x: aX, y: aHole.y }, { side: "top", avoid: [...used, "top:5V:S"] });
  used.push(gA);
  const g1 = b.ground(H(Z1.m), { side: "top", avoid: used });
  used.push(g1);
  const g2 = b.ground(H(Z2.m), { side: "top", avoid: used });
  used.push(g2);
  const wires = [
    viaAlley(gA, aHole, aX, 1), go(p.btn, H(A.s), C.green, 2),
    go(p.act, H(Z1.p), C.orange, 1), mfWire(g1, H(Z1.m), C.black),
    go(p.pas, H(Z2.p), C.blue, 1), mfWire(g2, H(Z2.m), C.black),
  ];
  const rows = [
    { color: C.green, part: `${p.btn.label} 칸 S`, to: `${A.s}번 줄 (버튼 한쪽 다리)` },
    { color: C.black, part: `버튼 대각선 다리 ${A.g}번 줄`, to: `위 줄 ${gA.label} 핀` },
    { color: C.orange, part: `${p.act.label} 칸 S`, to: `${Z1.p}번 줄 능동 부저 + 다리` },
    { color: C.black, part: `능동 부저 − 다리 ${Z1.m}번 줄`, to: `위 줄 ${g1.label} 핀` },
    { color: C.blue, part: `${p.pas.label} 칸 S`, to: `${Z2.p}번 줄 수동 부저 + 다리` },
    { color: C.black, part: `수동 부저 − 다리 ${Z2.m}번 줄`, to: `위 줄 ${g2.label} 핀 (검정 G 는 모두 GND)` },
  ];
  const table = connectionTable(top + b.bounds.h + 12, TITLE, rows, b.legend);
  return { body: compose(b.draw(used, { note: "left" }), parts, wires, [table.svg]), height: table.bottom, g: { gA, g1, g2 }, cols: { A, Z1, Z2 } };
}

const T = {
  plus: "두 가지 부저 배선도(ESP32 Plus 확장 보드): 브레드보드는 보드 위. 버튼은 가운데 홈에 걸쳐 12 · 14번 줄, 위 줄 io14 → 12번 줄, 대각선 다리 14번 줄 → 위 − 줄. 능동 부저(스티커) + 다리 17번 줄 ← 위 줄 io25, − 다리 20번 줄 → 아래 − 줄. 수동 부저(초록 판) + 다리 23번 줄 ← 아래 줄 io32(보드 오른쪽 바깥을 돌아서), − 다리 26번 줄 → 아래 − 줄. 위 줄 GND → 아래 − 줄, 위 − 줄과 아래 − 줄은 점퍼로 이어요",
  devkit: "기본 보드(ESP32 DevKit 38핀) 두 가지 부저 배선도: 브레드보드는 보드 위. 버튼은 가운데 홈에 걸쳐 9 · 11번 줄, D14 → 9번 줄, 대각선 다리 11번 줄 → 위 − 줄. 능동 부저(스티커) + 다리 13번 줄 ← D25, − 다리 16번 줄 → 아래 − 줄. 수동 부저(초록 판) + 다리 19번 줄 ← D32, − 다리 22번 줄 → 아래 − 줄. 위 줄 GND → 아래 − 줄, 위 − 줄과 아래 − 줄은 점퍼로 이어요",
  expansion: (g) => `확장 보드(ESP32 38핀 확장 보드 + DevKit) 두 가지 부저 배선도: JUMP 점퍼는 평소 자리(3.3V 쪽). 브레드보드는 보드 위, + − 줄 없이 GND 선을 가까운 G 핀에 바로(검정 G 핀은 모두 GND). 버튼은 가운데 홈에 걸쳐 11 · 13번 줄, 위 줄 P14 칸 S 핀 → 13번 줄, 대각선 다리 11번 줄 → 위 줄 ${g.gA.label} 핀. 능동 부저(스티커) + 다리 16번 줄 ← P25 칸 S 핀, − 다리 19번 줄 → 위 줄 ${g.g1.label} 핀. 수동 부저(초록 판) + 다리 21번 줄 ← P32 칸 S 핀, − 다리 24번 줄 → 위 줄 ${g.g2.label} 핀`,
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wtb", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wtbk", T.devkit, r.body, r.height); },
    expansion: () => { const r = expansion(); return svgDoc("wtbx", T.expansion(r.g), r.body, r.height); },
  },
};
