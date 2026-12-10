// 6장(S6) "초시계와 타이머" — 숫자 화면 TM1637(CLK 18 · DIO 19 · VCC 3.3V · GND), 풀업 버튼 a(14) · b(27), 수동 부저 + → 25번.
// 숫자 화면은 핀이 오른쪽으로 누운 모듈이라 F-F 듀폰선을 핀 끝에 옆에서 씌우고(ffSideWire) 보드에 바로 잇는다.
// 버튼 · 부저는 41장(바이러스 폭탄 피하기)과 같은 꼴로 브레드보드에 꽂는다(부저는 이 장에서 꼭 쓴다).
// Plus: 숫자 화면은 보드 아래 왼쪽. VCC · GND 는 아래 줄 3V3 · GND 로 짧게, CLK · DIO 는 보드 왼쪽을 돌아 위 줄 io18 · io19 로.
//   브레드보드 − 줄은 DIGITAL 묶음 io17 칸 G 핀에서 (위 줄 GND 를 쓰면 CLK · DIO 길을 가로막는다).
// DevKit: 숫자 화면은 보드 아래. CLK · DIO · GND 는 아래 줄 D18 · D19 · GND 로 곧게, VCC 는 보드 오른쪽을 돌아 위 줄 3V3 으로.
// 확장 보드(점퍼 3.3V, V 줄 = 3.3V): 숫자 화면은 보드 아래. CLK → P18 칸 S, DIO → P19 칸 S, VCC → P19 칸 V(칸 사이 틈으로),
//   GND → P21 칸 G(틈으로). 버튼 · 부저 GND 는 위 줄 가까운 G 핀(41장과 같은 길).
import { COLORS as C, compose, connectionTable, ffSideWire, mfWire, mmWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, button, buzzer, tm1637 } from "../parts.mjs";
import { railCol, railLink } from "./11-button-touch.mjs";

const TM = { CLK: C.blue, DIO: C.purple, VCC: C.red, GND: C.black };
const TITLE = "이렇게 꽂아요 — 숫자 화면은 보드에 바로, 버튼 · 부저는 브레드보드에";
const label = (at, s, size = 15, anchor = "middle") =>
  `<text x="${at.x}" y="${at.y}" text-anchor="${anchor}" dominant-baseline="central" font-size="${size}" font-weight="700" fill="#343a40" stroke="#f1f3f5" stroke-width="4" paint-order="stroke">${s}</text>`;

/** 풀업 버튼: 다리 (col,e)(col+2,e)(col,f)(col+2,f), 신호 (col, j), 대각선 (col+2, a) → 위 − 줄 */
function namedButton(bb, col, name) {
  const btn = button(bb, col);
  bb.tint(col, "bottom");
  bb.tint(col + 2, "top");
  const jumper = mmWire(bb.hole(col + 2, "a"), bb.rail("top", "-", railCol(col + 2)), C.black);
  return { svg: [btn.svg, label(bb.hole(col + 1, "i"), name)], jumper, signalHole: bb.hole(col, "j"), cols: { sig: col, gnd: col + 2 } };
}

/** 수동 부저: + 다리 (p, f), − 다리 (p+3, f). 신호 (p, j), − 쪽 (p+3, j) → 아래 − 줄 */
function buzzerCircuit(bb, p) {
  [p, p + 3].forEach((c) => bb.tint(c, "bottom"));
  const svg = buzzer(bb.hole(p, "f"), bb.hole(p + 3, "f")).svg;
  const at = { x: (bb.hole(p, "c").x + bb.hole(p + 3, "c").x) / 2, y: bb.hole(p, "c").y };
  const jumper = mmWire(bb.hole(p + 3, "j"), bb.rail("bottom", "-", railCol(p + 3)), C.black);
  return { svg: [svg, label(at, "수동 부저", 13)], jumper, signalHole: bb.hole(p, "j"), cols: { plus: p, minus: p + 3 } };
}

function circuits(bb, { a, b, buz }) {
  const btnA = namedButton(bb, a, "a"), btnB = namedButton(bb, b, "b"), bz = buzzerCircuit(bb, buz);
  return { btnA, btnB, bz, svg: [...btnA.svg, ...btnB.svg, ...bz.svg], jumpers: [btnA.jumper, btnB.jumper, bz.jumper, railLink(bb)] };
}

function bbRows(p, c, gndPart) {
  return [
    { color: C.green, part: `${p.a.label} 핀`, to: `${c.btnA.cols.sig}번 줄 (버튼 a 한쪽 다리)` },
    { color: C.yellow, part: `${p.b.label} 핀`, to: `${c.btnB.cols.sig}번 줄 (버튼 b 한쪽 다리)` },
    { color: C.black, part: `버튼 대각선 다리 ${c.btnA.cols.gnd} · ${c.btnB.cols.gnd}번 줄`, to: "위 − 줄" },
    { color: C.orange, part: `${p.buz.label} 핀`, to: `${c.bz.cols.plus}번 줄 수동 부저 + 다리 (− 다리 ${c.bz.cols.minus}번 줄 → 아래 − 줄)` },
    { color: C.black, part: gndPart, to: "아래 − 줄, 위 − 줄 ↔ 아래 − 줄 점퍼" },
  ];
}

/* ───── ESP32 Plus ───── */
function plus() {
  const bb = breadboard({ x: 122, y: 30, cols: 26, rails: { top: true, bottom: true } });
  const bbBottom = bb.y + bb.h;
  const b = makePlus({ x: 110, y: bbBottom + 30 });
  const c = circuits(bb, { a: 13, b: 17, buz: 22 });
  const p = { a: b.gpio(14), b: b.gpio(27), buz: b.gpio(25), gnd: { ...b.pin("io17:G"), label: "io17 칸 G" } };
  const wires = [
    mfWire(p.a, c.btnA.signalHole, C.green), mfWire(p.b, c.btnB.signalHole, C.yellow), mfWire(p.buz, c.bz.signalHole, C.orange),
    mfWire(p.gnd, bb.rail("bottom", "-", railCol(bb.nearestCol(p.gnd.x, true))), C.black),
    ...c.jumpers,
  ];
  const used = [p.a, p.b, p.buz, p.gnd];

  // 숫자 화면: 보드 아래 왼쪽, 핀이 오른쪽. 핀 끝 x ≈ 261
  const boardBottom = b.bounds.y + 275;
  const t = tm1637(0, b.bounds.y + 330, { titleAt: { x: 115, y: b.bounds.y + 330 + 132 + 18 } });
  const q = { CLK: b.gpio(18), DIO: b.gpio(19), VCC: b.power("3V3"), GND: b.power("GND", 1) };
  const P = t.pins;
  // VCC: 오른쪽으로 나와 올라가 왼쪽 3V3 으로. GND: 더 오른쪽으로 나와 올라가 GND 로 (서로 엇갈리지 않게 GND 길이 위)
  const yG = boardBottom + 8, yV = boardBottom + 16;
  wires.push(ffSideWire(P.VCC, q.VCC, TM.VCC, [{ x: P.VCC.x + 37, y: P.VCC.y }, { x: P.VCC.x + 37, y: yV }, { x: q.VCC.x, y: yV }]));
  wires.push(ffSideWire(P.GND, q.GND, TM.GND, [{ x: P.GND.x + 46, y: P.GND.y }, { x: P.GND.x + 46, y: yG }, { x: q.GND.x, y: yG }]));
  // CLK · DIO: 오른쪽으로 조금 나와 올라가, 보드 아래 길에서 왼쪽으로 → 보드 왼쪽을 따라 올라가 → 보드 위 길에서 위 줄 io18 · io19 로
  const yD = boardBottom + 24, yC = boardBottom + 32;
  const xD = 26, xC = 16;
  const topC = bbBottom + 9, topD = bbBottom + 18;
  wires.push(ffSideWire(P.CLK, q.CLK, TM.CLK, [{ x: P.CLK.x + 19, y: P.CLK.y }, { x: P.CLK.x + 19, y: yC }, { x: xC, y: yC }, { x: xC, y: topC }, { x: q.CLK.x, y: topC }]));
  wires.push(ffSideWire(P.DIO, q.DIO, TM.DIO, [{ x: P.DIO.x + 28, y: P.DIO.y }, { x: P.DIO.x + 28, y: yD }, { x: xD, y: yD }, { x: xD, y: topD }, { x: q.DIO.x, y: topD }]));
  used.push(q.CLK, q.DIO, q.VCC, q.GND);

  const rows = [
    { colors: [TM.CLK, TM.DIO], part: "숫자 화면 CLK · DIO", to: "io18 · io19 (위 줄, 보드 왼쪽을 돌아서)" },
    { colors: [TM.VCC, TM.GND], part: "숫자 화면 VCC · GND", to: "3V3 · GND (아래 줄)" },
    ...bbRows(p, c, "io17 칸 G 핀 (DIGITAL 묶음 G 줄)"),
  ];
  const table = connectionTable(t.pins.GND.y + 80, TITLE, rows, "plus");
  return { body: compose(b.draw(used), [bb.svg, ...c.svg, t.svg], wires, [table.svg]), height: table.bottom };
}

/* ───── 기본 보드(DevKit 38핀) ───── */
function devkit() {
  const bb = breadboard({ x: 72, y: 30, cols: 26, rails: { top: true, bottom: true } });
  const b = makeDevkit({ x: 95, y: bb.y + bb.h + 30 });
  const c = circuits(bb, { a: 7, b: 11, buz: 16 });
  const p = { a: b.gpio(14), b: b.gpio(27), buz: b.gpio(25), gnd: b.power("GND", 0) };
  const wires = [
    mfWire(p.a, c.btnA.signalHole, C.green), mfWire(p.b, c.btnB.signalHole, C.yellow), mfWire(p.buz, c.bz.signalHole, C.orange),
    mfWire(p.gnd, bb.rail("bottom", "-", railCol(bb.nearestCol(p.gnd.x, true))), C.black),
    ...c.jumpers,
  ];
  const used = [p.a, p.b, p.buz, p.gnd];

  // 숫자 화면: 보드 아래, 핀 끝 x ≈ 300. CLK · DIO · GND 는 오른쪽으로 나와 곧게 올라가 아래 줄로
  const bot = b.bounds.y + b.bounds.h;
  const t = tm1637(40, bot + 40);
  const q = { CLK: b.gpio(18), DIO: b.gpio(19), VCC: b.power("3V3"), GND: b.power("GND", 1) };
  const P = t.pins;
  for (const k of ["CLK", "DIO", "GND"]) wires.push(ffSideWire(P[k], q[k], TM[k], [{ x: q[k].x, y: P[k].y }]));
  // VCC: 보드 오른쪽을 돌아 위 줄 3V3 (GND 선과 한 번 엇갈린다)
  const right = b.bounds.x + b.bounds.w + 30, lane = b.bounds.y - 12;
  wires.push(ffSideWire(P.VCC, q.VCC, TM.VCC, [{ x: right, y: P.VCC.y }, { x: right, y: lane }, { x: q.VCC.x, y: lane }]));
  used.push(q.CLK, q.DIO, q.VCC, q.GND);

  const rows = [
    { colors: [TM.CLK, TM.DIO], part: "숫자 화면 CLK · DIO", to: "D18 · D19 (아래 줄)" },
    { color: TM.GND, part: "숫자 화면 GND", to: "GND (아래 줄, D19 옆)" },
    { color: TM.VCC, part: "숫자 화면 VCC", to: "3V3 (위 줄 오른쪽 끝, 보드 오른쪽을 돌아서)" },
    ...bbRows(p, c, `${p.gnd.label} 핀 (위 줄)`),
  ];
  const table = connectionTable(t.pins.GND.y + 80, TITLE, rows, "devkit");
  return { body: compose(b.draw(used), [bb.svg, ...c.svg, t.svg], wires, [table.svg]), height: table.bottom };
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit), 점퍼 3.3V ─────
 * 버튼 · 부저는 41장 확장 보드와 같은 자리 · 같은 길(GND 는 위 줄 가까운 G 핀).
 * 숫자 화면은 보드 아래: CLK → P18 칸 S, DIO → P19 칸 S 로 곧게, VCC → P19 칸 V(P19 · P21 사이 틈),
 * GND → P21 칸 G(P21 오른쪽 틈). 핀 위쪽 선부터 왼쪽 칸으로 가서 엇갈리지 않는다.
 */
function expansion() {
  const bb = breadboard({ x: 92, y: 30, cols: 26, rails: { top: false, bottom: false } });
  const b = makeExpansion({ x: 22, y: bb.y + bb.h + 56, jumper: "3V3" });
  const top = b.bounds.y;
  const lane = (k) => top - 12 - k * 9;
  const X = (c) => bb.hole(c, "a").x;
  const parts = [];
  const A = { g: 10, s: 12 }, B = { s: 14, g: 16 }, Z = { p: 19, m: 21 };
  parts.push(button(bb, A.g).svg, label(bb.hole(A.g + 1, "i"), "a"));
  bb.tint(A.s, "bottom"); bb.tint(A.g, "top");
  parts.push(button(bb, B.s).svg, label(bb.hole(B.s + 1, "i"), "b"));
  bb.tint(B.s, "bottom"); bb.tint(B.g, "top");
  [Z.p, Z.m].forEach((c) => bb.tint(c, "bottom"));
  parts.push(buzzer(bb.hole(Z.p, "f"), bb.hole(Z.m, "f")).svg);
  parts.push(label({ x: X(Z.p) - 6, y: bb.hole(Z.p, "c").y }, "수동 부저", 13, "start"));
  parts.unshift(bb.svg);

  const p = { a: b.gpio(14), b: b.gpio(27), buz: b.gpio(25) };
  const used = [p.a, p.b, p.buz];
  const H = (c) => bb.hole(c, "j");
  const go = (pin, hole, color, k) => mfWire(pin, hole, color, [{ x: pin.x, y: lane(k) }, { x: hole.x, y: lane(k) }], "orth");
  const viaAlley = (g, hole, ax, k) => mfWire(g, hole, C.black, [{ x: g.x, y: lane(k) }, { x: ax, y: lane(k) }, { x: ax, y: hole.y + 8 }, { x: hole.x, y: hole.y + 8 }], "orth");
  const aHole = bb.hole(A.g, "a"), aX = X(A.g) - 24;
  const bHole = bb.hole(B.g, "a"), bX = X(B.g) + 24;
  const gA = b.ground({ x: aX, y: aHole.y }, { side: "top", avoid: [...used, "top:5V:S"] });
  used.push(gA);
  const gB = b.ground({ x: bX, y: bHole.y }, { side: "top", avoid: used });
  used.push(gB);
  const gZ = b.ground(H(Z.m), { side: "top", avoid: used });
  used.push(gZ);
  const wires = [
    viaAlley(gA, aHole, aX, 1), go(p.a, H(A.s), C.green, 2), go(p.b, H(B.s), C.yellow, 3),
    viaAlley(gB, bHole, bX, 1), go(p.buz, H(Z.p), C.orange, 1), mfWire(gZ, H(Z.m), C.black),
  ];

  // 숫자 화면: 보드 아래, 핀 끝 x ≈ 400
  const bot = top + b.bounds.h;
  const t = tm1637(139, bot + 44);
  const s18 = b.triple(18), s19 = b.triple(19), s21 = b.triple(21);
  const q = { CLK: s18.S, DIO: s19.S, VCC: s19.V, GND: s21.G };
  const P = t.pins;
  const seamV = (s19.S.x + s21.S.x) / 2, seamG = s21.S.x + (s21.S.x - s19.S.x) / 2;
  wires.push(ffSideWire(P.CLK, q.CLK, TM.CLK, [{ x: q.CLK.x, y: P.CLK.y }]));
  wires.push(ffSideWire(P.DIO, q.DIO, TM.DIO, [{ x: q.DIO.x, y: P.DIO.y }]));
  wires.push(ffSideWire(P.VCC, q.VCC, TM.VCC, [{ x: seamV, y: P.VCC.y }, { x: seamV, y: q.VCC.y }]));
  wires.push(ffSideWire(P.GND, q.GND, TM.GND, [{ x: seamG, y: P.GND.y }, { x: seamG, y: q.GND.y }]));
  used.push(q.CLK, q.DIO, q.VCC, q.GND);

  const rows = [
    { colors: [TM.CLK, TM.DIO], part: "숫자 화면 CLK · DIO", to: "아래 줄 P18 칸 S · P19 칸 S" },
    { color: TM.VCC, part: "숫자 화면 VCC", to: "P19 칸 V (점퍼 3.3V 쪽이라 V 줄 = 3.3V)" },
    { color: TM.GND, part: "숫자 화면 GND", to: "P21 칸 G (검정 G 는 모두 GND)" },
    { color: C.green, part: `${p.a.label} 칸 S`, to: `${A.s}번 줄 (버튼 a 한쪽 다리)` },
    { color: C.black, part: `버튼 a 대각선 다리 ${A.g}번 줄`, to: `위 줄 ${gA.label} 핀` },
    { color: C.yellow, part: `${p.b.label} 칸 S`, to: `${B.s}번 줄 (버튼 b 한쪽 다리)` },
    { color: C.black, part: `버튼 b 대각선 다리 ${B.g}번 줄`, to: `위 줄 ${gB.label} 핀` },
    { color: C.orange, part: `${p.buz.label} 칸 S`, to: `${Z.p}번 줄 수동 부저 + 다리` },
    { color: C.black, part: `부저 − 다리 ${Z.m}번 줄`, to: `위 줄 ${gZ.label} 핀` },
  ];
  const table = connectionTable(t.pins.GND.y + 80, TITLE, rows, b.legend);
  // 점퍼 메모는 왼쪽에 (오른쪽은 GND 선이 지나간다)
  return { body: compose(b.draw(used, { note: "left" }), [...parts, t.svg], wires, [table.svg]), height: table.bottom };
}

const T = {
  plus: "초시계와 타이머 배선도(ESP32 Plus 확장 보드): 숫자 화면(TM1637)은 보드 아래 왼쪽, 핀이 오른쪽으로 누워 있어요. F-F 듀폰선으로 VCC → 아래 줄 3V3, GND → 아래 줄 GND, CLK → 위 줄 io18, DIO → 위 줄 io19 (CLK · DIO 선은 보드 왼쪽을 돌아 올라가요). 브레드보드는 보드 위: 버튼 a 는 가운데 홈에 걸쳐 13 · 15번 줄, io14 → 13번 줄, 대각선 다리 15번 줄 → 위 − 줄. 버튼 b 는 17 · 19번 줄, io27 → 17번 줄, 대각선 다리 19번 줄 → 위 − 줄. 수동 부저 + 다리 22번 줄 ← io25, − 다리 25번 줄 → 아래 − 줄. DIGITAL 묶음 io17 칸 G 핀 → 아래 − 줄, 위 − 줄과 아래 − 줄은 점퍼로 이어요",
  devkit: "기본 보드(ESP32 DevKit 38핀) 초시계와 타이머 배선도: 숫자 화면(TM1637)은 보드 아래, 핀이 오른쪽으로 누워 있어요. F-F 듀폰선으로 CLK → 아래 줄 D18, DIO → D19, GND → 아래 줄 GND(D19 옆), VCC → 위 줄 오른쪽 끝 3V3 (보드 오른쪽을 돌아서). 브레드보드는 보드 위: 버튼 a 는 가운데 홈에 걸쳐 7 · 9번 줄, D14 → 7번 줄, 대각선 다리 9번 줄 → 위 − 줄. 버튼 b 는 11 · 13번 줄, D27 → 11번 줄, 대각선 다리 13번 줄 → 위 − 줄. 수동 부저 + 다리 16번 줄 ← D25, − 다리 19번 줄 → 아래 − 줄. 보드 위 줄 GND → 아래 − 줄, 위 − 줄과 아래 − 줄은 점퍼로 이어요",
  expansion: "확장 보드(ESP32 38핀 확장 보드 + DevKit) 초시계와 타이머 배선도: JUMP 점퍼는 평소 자리(3.3V 쪽)라 V 줄이 3.3V. 숫자 화면(TM1637)은 보드 아래, 핀이 오른쪽으로 누워 있어요. F-F 듀폰선으로 CLK → 아래 줄 P18 칸 S, DIO → P19 칸 S, VCC → P19 칸 V, GND → P21 칸 G. 브레드보드는 보드 위, + − 줄 없이 GND 선을 가까운 G 핀에 바로(검정 G 핀은 모두 GND). 버튼 a 는 가운데 홈에 걸쳐 10 · 12번 줄, 위 줄 P14 칸 S 핀 → 12번 줄, 대각선 다리 10번 줄 → 위 줄 P13 칸 G 핀. 버튼 b 는 14 · 16번 줄, P27 칸 S 핀 → 14번 줄, 대각선 다리 16번 줄 → 위 줄 P26 칸 G 핀. 수동 부저 + 다리 19번 줄 ← P25 칸 S 핀, − 다리 21번 줄 → 위 줄 P32 칸 G 핀",
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wss", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wssk", T.devkit, r.body, r.height); },
    expansion: () => { const r = expansion(); return svgDoc("wssx", T.expansion, r.body, r.height); },
  },
};
