// 융합 F20 "체육 반응속도 측정기" — 풀업 버튼 다섯(14 · 27 · 26 · 25 · 33), 짝 LED 다섯(13 · 16 · 17 · 23 · 32, 220Ω 하나씩),
// 능동 부저(4), 숫자 화면 TM1637(CLK 18 · DIO 19 · VCC 3.3V · GND). 키트의 400칸 브레드보드 하나에 모두 꽂는다.
// 브레드보드(보드 위) 열 배치: 부저 1 · 4번 줄(위 칸), 짝 k 마다 다섯 열 g = 6 · 11 · 16 · 21 · 26
//   LED 긴 다리 g, 짧은 다리 g+1(위 칸 b) → 220Ω → 위 − 줄, 버튼 g+2 ~ g+4(가운데 홈을 건너): 신호 (g+2, j), 대각선 (g+4, a) → 위 − 줄.
//   위 − 줄 ↔ 아래 − 줄은 오른쪽 바깥 점퍼, 보드 GND → 아래 − 줄.
// 버튼 선은 보드 위 줄 핀에서 곧게 올라가 아래 칸(j)에, LED · 부저 선은 보드 양옆 길로 브레드보드를 돌아 위 칸(a)에 위에서 꽂는다.
// 선 길은 서로 덜 엇갈리게 높이를 나눴다(엇갈림은 판마다 두세 군데 — 아래 칸 신호선과 위 칸 신호선이 갈라져 있어 판 위에서는 겹치지 않는다).
import { COLORS as C, compose, connectionTable, ffSideWire, mfWire, mmWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, button, buzzer, led, resistor, tm1637 } from "../parts.mjs";
import { railCol, railLink } from "./11-button-touch.mjs";
import { seamX } from "./03-traffic-light.mjs";

const PAIR = [C.green, C.yellow, C.blue, C.purple, C.pink];
const BUZ = C.orange;
const TM = { CLK: C.teal, DIO: C.brown, VCC: C.red, GND: C.black };
const GROUPS = [6, 11, 16, 21, 26];
const BUTTONS = [14, 27, 26, 25, 33];
const LEDS = [13, 16, 17, 23, 32];
const BB = { x: 55, y: 96 };
const TITLE = "이렇게 꽂아요 — 같은 번호 버튼과 LED 가 한 짝이에요";

/** 브레드보드 위 회로: 부저, 짝 다섯(LED + 220Ω + 버튼), − 줄 점퍼 */
function circuit() {
  const bb = breadboard({ x: BB.x, y: BB.y });
  const H = (c, r) => bb.hole(c, r);
  const topMinus = (c) => bb.rail("top", "-", railCol(c));
  const svg = [bb.svg], jumpers = [];
  // 능동 부저: + 다리 (1, b), − 다리 (4, b). 신호는 (1, a), − 쪽 (4, a) → 위 − 줄
  [1, 4].forEach((c) => bb.tint(c, "top"));
  svg.push(buzzer(H(1, "b"), H(4, "b"), { active: true, up: false, lift: 30 }).svg);
  jumpers.push(mmWire(H(4, "a"), topMinus(4), C.black));
  const pairs = GROUPS.map((g, i) => {
    [g, g + 1, g + 4].forEach((c) => bb.tint(c, "top"));
    bb.tint(g + 2, "bottom");
    svg.push(led(H(g, "b"), H(g + 1, "b"), "#e03131", { up: false, lift: 28, label: false }).svg);
    svg.push(resistor(H(g + 1, "a"), topMinus(g + 1), { label: "220Ω", drawLabel: false }).svg);
    svg.push(button(bb, g + 2).svg);
    jumpers.push(mmWire(H(g + 4, "a"), topMinus(g + 4), C.black));
    return { led: H(g, "a"), btn: H(g + 2, "j"), cols: { an: g, ca: g + 1, sig: g + 2, gnd: g + 4 }, n: i + 1 };
  });
  jumpers.push(railLink(bb, 30));
  // 짝 번호: 버튼 아래(h~i 칸 사이)에 크게
  const nums = pairs.map((p) => {
    const at = H(p.cols.sig + 1, "h");
    return `<text x="${at.x}" y="${at.y + 6}" text-anchor="middle" dominant-baseline="central" font-size="16" font-weight="700" fill="#343a40" stroke="#f1f3f5" stroke-width="4" paint-order="stroke">${p.n}</text>`;
  });
  const zAt = H(2.5, "e");
  nums.push(`<text x="${zAt.x}" y="${zAt.y + 14}" text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="700" fill="#343a40" stroke="#f1f3f5" stroke-width="3" paint-order="stroke">부저</text>`);
  return { bb, svg: [...svg, ...nums], jumpers, pairs, buzzer: H(1, "a") };
}

/** 위 칸(a)으로 위에서 꽂는 선: 핀 → exitY → 옆 길 laneX → 판 위 topY → 구멍 */
const fromAbove = (pin, hole, color, { exitY, laneX, topY, pre = [] }) =>
  mfWire(pin, hole, color, [...pre, { x: pre.at(-1)?.x ?? pin.x, y: exitY }, { x: laneX, y: exitY }, { x: laneX, y: topY }, { x: hole.x, y: topY }], "orth");
/** 아래 칸(j)으로 밑에서 꽂는 선: 핀 → turnY → 구멍 */
const straightUp = (pin, hole, color, turnY) => mfWire(pin, hole, color, [{ x: pin.x, y: turnY }, { x: hole.x, y: turnY }], "orth");
/** 옆 길을 돌아 아래 칸(j)으로 꽂는 선 */
const fromBelow = (pin, hole, color, { exitY, laneX, gapY }) =>
  mfWire(pin, hole, color, [{ x: pin.x, y: exitY }, { x: laneX, y: exitY }, { x: laneX, y: gapY }, { x: hole.x, y: gapY }], "orth");

function rowsFor(c, label, { gnd, tm, extra = [] }) {
  const n = (k) => c.pairs[k - 1].cols;
  return [
    ...[1, 2, 3, 4, 5].map((k) => ({ color: PAIR[k - 1], part: `짝 ${k} · 버튼 ${label(BUTTONS[k - 1])}`, to: `${n(k).sig}번 줄 아래 칸 (버튼 한쪽 다리, 대각선 다리 ${n(k).gnd}번 줄 → 위 − 줄)` })),
    ...[1, 2, 3, 4, 5].map((k) => ({ color: PAIR[k - 1], part: `짝 ${k} · LED ${label(LEDS[k - 1])}`, to: `${n(k).an}번 줄 위 칸 LED 긴 다리 (짧은 다리 ${n(k).ca}번 줄 → 220Ω → 위 − 줄)` })),
    { color: BUZ, part: `능동 부저 ${label(4)}`, to: "1번 줄 위 칸 부저 + 다리 (− 다리 4번 줄 → 위 − 줄)" },
    { color: C.black, part: gnd, to: "아래 − 줄, 위 − 줄 ↔ 아래 − 줄은 오른쪽 점퍼" },
    ...tm,
    ...extra,
  ];
}

/* ───── 기본 보드(DevKit 38핀) ───── */
function devkit() {
  const c = circuit();
  const top = c.bb.y + c.bb.h + 80;
  const b = makeDevkit({ x: 85, y: top });
  const bot = b.bounds.y + b.bounds.h;
  const wires = [...c.jumpers], used = [];
  const P = (n) => { const p = b.gpio(n); used.push(p); return p; };
  const gap = (k) => c.bb.y + c.bb.h + 12 + k * 7;
  // 버튼: 위 줄 D14 · D27 · D26 · D25 · D33 → 곧게 위로. 왼쪽으로 가는 선은 오른쪽 핀이 높이, 오른쪽으로 가는 선은 왼쪽 핀이 높이 꺾는다
  [3, 2, 1, 2, 3].forEach((k, i) => wires.push(straightUp(P(BUTTONS[i]), c.pairs[i].btn, PAIR[i], gap(k + (i < 2 ? 1 : 0)))));
  // GND: 위 줄 GND → 왼쪽으로 꺾어 아래 − 줄
  const g = b.power("GND", 0); used.push(g);
  const gRail = c.bb.rail("bottom", "-", railCol(6));
  wires.push(mfWire(g, gRail, C.black, [{ x: g.x, y: gap(6) }, { x: gRail.x, y: gap(6) }], "orth"));
  // LED · 부저: 왼쪽 길(부저 · 1 · 2 · 3) · 오른쪽 길(4 · 5)
  const above = (k) => 48 + k * 8;
  const L = { L3: 12, L2: 21, L1: 30, Z: 39 }, R = { L5: 602, L4: 612, VCC: 624 };
  const under = (k) => bot + 8 + k * 7;
  wires.push(fromAbove(P(17), c.pairs[2].led, PAIR[2], { exitY: under(2), laneX: L.L3, topY: above(0) }));
  wires.push(fromAbove(P(16), c.pairs[1].led, PAIR[1], { exitY: under(1), laneX: L.L2, topY: above(1) }));
  wires.push(fromAbove(P(13), c.pairs[0].led, PAIR[0], { exitY: top - 6, laneX: L.L1, topY: above(2) }));
  wires.push(fromAbove(P(4), c.buzzer, BUZ, { exitY: under(0), laneX: L.Z, topY: above(3) }));
  wires.push(fromAbove(P(23), c.pairs[3].led, PAIR[3], { exitY: under(0), laneX: R.L4, topY: above(0) }));
  wires.push(fromAbove(P(32), c.pairs[4].led, PAIR[4], { exitY: top - 6, laneX: R.L5, topY: above(1) }));
  // 숫자 화면: 보드 아래. CLK · DIO · GND 는 아래 줄로 곧게, VCC 는 보드 오른쪽 바깥을 돌아 위 줄 3V3 으로 (GND · 4번 LED 선과 엇갈린다)
  const t = tm1637(40, bot + 60);
  const q = { CLK: b.gpio(18), DIO: b.gpio(19), VCC: b.power("3V3"), GND: b.power("GND", 1) };
  const T = t.pins;
  for (const k of ["CLK", "DIO", "GND"]) wires.push(ffSideWire(T[k], q[k], TM[k], [{ x: q[k].x, y: T[k].y }]));
  wires.push(ffSideWire(T.VCC, q.VCC, TM.VCC, [{ x: R.VCC, y: T.VCC.y }, { x: R.VCC, y: top - 12 }, { x: q.VCC.x, y: top - 12 }]));
  used.push(q.CLK, q.DIO, q.VCC, q.GND);
  const label = (n) => b.gpio(n).label;
  const rows = rowsFor(c, label, {
    gnd: "GND (위 줄, D13 옆)",
    tm: [
      { colors: [TM.CLK, TM.DIO], part: "숫자 화면 CLK · DIO", to: "D18 · D19 (아래 줄)" },
      { colors: [TM.VCC, TM.GND], part: "숫자 화면 VCC · GND", to: "3V3 (위 줄 끝, 보드 오른쪽을 돌아서) · GND (아래 줄)" },
    ],
  });
  const table = connectionTable(T.GND.y + 80, TITLE, rows, "devkit");
  return { body: compose(b.draw(used), [...c.svg, t.svg], wires, [table.svg]), height: table.bottom };
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit, 점퍼 3.3V) ───── */
// 보드 폭이 그림 폭과 거의 같아 옆 길이 없다. 아래 줄 핀(P4 · P16 · P17 · P23) 선은 보드 아래로 나와
// 안 쓰는 칸 사이 틈(03-traffic-light.mjs 의 seamX)으로 보드를 세로로 건너 올라온 뒤, 브레드보드 옆 길로 돈다.
function expansion() {
  const c = circuit();
  const top = c.bb.y + c.bb.h + 80;
  const b = makeExpansion({ x: 14, y: top, jumper: "3V3" });
  const bot = b.bounds.y + b.bounds.h;
  const wires = [...c.jumpers], used = [];
  const P = (n) => { const p = b.gpio(n); used.push(p); return p; };
  const gap = (k) => c.bb.y + c.bb.h + 12 + k * 7;
  // 버튼: 위 줄 P14 · P27 · P26 → 왼쪽(오른쪽 핀이 높이), P25 · P33 → 오른쪽(왼쪽 핀이 높이). 모두 틈 선보다 높이 꺾는다
  [2, 1, 0, 0, 1].forEach((k, i) => wires.push(straightUp(P(BUTTONS[i]), c.pairs[i].btn, PAIR[i], gap(k))));
  // GND: P12 칸 G(검정 G 는 모두 GND) → 곧게 위로 아래 − 줄 (버튼 1 · 2 선과 엇갈린다)
  const g = b.power("GND", 0); used.push(g);
  const gRail = c.bb.rail("bottom", "-", c.bb.nearestCol(g.x, true));
  wires.push(mfWire(g, gRail, C.black, [{ x: g.x, y: gap(4) }, { x: gRail.x, y: gap(4) }], "orth"));
  const above = (k) => 48 + k * 8;
  const L = { L3: 12, L2: 21, Z: 30, L1: 39 }, R = { L5: 604, L4: 614 };
  const under = (k) => bot + 8 + k * 7;
  const seam = (i) => seamX(b.bounds.x, i);
  const viaSeam = (pin, hole, color, { s, u, gy, lane, ty }) =>
    mfWire(pin, hole, color, [{ x: pin.x, y: under(u) }, { x: s, y: under(u) }, { x: s, y: gy }, { x: lane, y: gy }, { x: lane, y: ty }, { x: hole.x, y: ty }], "orth");
  // 왼쪽: P17 → 틈 0, P16 → 틈 1, P4 → 틈 2 (오른쪽 핀일수록 보드 아래 낮게, 틈 위에서는 낮게)
  wires.push(viaSeam(P(17), c.pairs[2].led, PAIR[2], { s: seam(0), u: 2, gy: gap(9), lane: L.L3, ty: above(0) }));
  wires.push(viaSeam(P(16), c.pairs[1].led, PAIR[1], { s: seam(1), u: 1, gy: gap(8), lane: L.L2, ty: above(1) }));
  wires.push(viaSeam(P(4), c.buzzer, BUZ, { s: seam(2), u: 0, gy: gap(7), lane: L.Z, ty: above(3) }));
  wires.push(fromAbove(P(13), c.pairs[0].led, PAIR[0], { exitY: gap(5), laneX: L.L1, topY: above(2) }));
  // 오른쪽: P32 → 오른쪽 길, P23 → 틈 13(RX · TX 사이)
  wires.push(fromAbove(P(32), c.pairs[4].led, PAIR[4], { exitY: gap(6), laneX: R.L5, topY: above(1) }));
  wires.push(viaSeam(P(23), c.pairs[3].led, PAIR[3], { s: seam(13), u: 0, gy: gap(8), lane: R.L4, ty: above(0) }));
  // 숫자 화면: 보드 아래. CLK → P18 칸 S, DIO → P19 칸 S, VCC → P19 칸 V(칸 사이 틈으로), GND → P21 칸 G (6장과 같은 길)
  const t = tm1637(139, bot + 64);
  const s18 = b.triple(18), s19 = b.triple(19), s21 = b.triple(21);
  const q = { CLK: s18.S, DIO: s19.S, VCC: s19.V, GND: s21.G };
  const T = t.pins;
  const seamV = (s19.S.x + s21.S.x) / 2, seamG = s21.S.x + (s21.S.x - s19.S.x) / 2;
  wires.push(ffSideWire(T.CLK, q.CLK, TM.CLK, [{ x: q.CLK.x, y: T.CLK.y }]));
  wires.push(ffSideWire(T.DIO, q.DIO, TM.DIO, [{ x: q.DIO.x, y: T.DIO.y }]));
  wires.push(ffSideWire(T.VCC, q.VCC, TM.VCC, [{ x: seamV, y: T.VCC.y }, { x: seamV, y: q.VCC.y }]));
  wires.push(ffSideWire(T.GND, q.GND, TM.GND, [{ x: seamG, y: T.GND.y }, { x: seamG, y: q.GND.y }]));
  used.push(q.CLK, q.DIO, q.VCC, q.GND);
  const label = (n) => `${b.gpio(n).label} 칸 S`;
  const rows = rowsFor(c, label, {
    gnd: "P12 칸 G 핀",
    tm: [
      { colors: [TM.CLK, TM.DIO], part: "숫자 화면 CLK · DIO", to: "아래 줄 P18 칸 S · P19 칸 S" },
      { color: TM.VCC, part: "숫자 화면 VCC", to: "P19 칸 V (점퍼 3.3V 쪽이라 V 줄 = 3.3V)" },
      { color: TM.GND, part: "숫자 화면 GND", to: "P21 칸 G (검정 G 는 모두 GND)" },
    ],
  });
  const table = connectionTable(T.GND.y + 80, TITLE, rows, b.legend);
  return { body: compose(b.draw(used, { note: "left" }), [...c.svg, t.svg], wires, [table.svg]), height: table.bottom };
}

/* ───── ESP32 Plus ───── */
function plus() {
  const c = circuit();
  const top = c.bb.y + c.bb.h + 80;
  const b = makePlus({ x: 110, y: top });
  const bot = b.bounds.y + b.bounds.h;
  const wires = [...c.jumpers], used = [];
  const P = (n, o) => { const p = b.gpio(n, o); used.push(p); return p; };
  const gap = (k) => c.bb.y + c.bb.h + 12 + k * 7;
  // 버튼: 위 한 줄 io14 · io27 → 왼쪽, io25 · io26 → 오른쪽으로 곧게. io33 은 아래 줄(ANALOG IN)에서 보드 오른쪽을 돌아 올라온다
  wires.push(straightUp(P(14), c.pairs[0].btn, PAIR[0], gap(3)));
  wires.push(straightUp(P(27), c.pairs[1].btn, PAIR[1], gap(4)));
  wires.push(straightUp(P(26), c.pairs[2].btn, PAIR[2], gap(2)));
  wires.push(straightUp(P(25), c.pairs[3].btn, PAIR[3], gap(1)));
  const R = { B5: 600, L5: 610, L3: 620, L2: 630 };
  const under = (k) => bot + 8 + k * 7;
  wires.push(fromBelow(P(33, { at: "bottom" }), c.pairs[4].btn, PAIR[4], { exitY: under(0), laneX: R.B5, gapY: gap(0) }));
  // GND: 위 한 줄 GND → 곧게 아래 − 줄
  const g = b.power("GND", 0); used.push(g);
  const gRail = c.bb.rail("bottom", "-", c.bb.nearestCol(g.x, true));
  wires.push(mfWire(g, gRail, C.black, [{ x: g.x, y: gap(7) }, { x: gRail.x, y: gap(7) }], "orth"));
  // LED: io23 · io13 → 왼쪽 길, io16 · io17 → 오른쪽 길(io25 · io26 버튼 선과 엇갈린다), io32 → 아래 줄에서 오른쪽 길.
  // 부저 io4(ANALOG 묶음 S): 오른쪽으로 조금 나와 보드 · 숫자 화면 아래로 내려가 맨 바깥 왼쪽 길로 (숫자 화면 선과 엇갈리지 않게)
  const above = (k) => 48 + k * 8;
  const L = { Z: 6, L4: 14, L1: 22, DIO: 31, CLK: 39 };
  const t = tm1637(48, bot + 60, { titleAt: { x: 163, y: bot + 60 + 132 + 18 } });
  const tmBottom = bot + 60 + 132 + 30;
  wires.push(fromAbove(P(23), c.pairs[3].led, PAIR[3], { exitY: top - 20, laneX: L.L4, topY: above(0) }));
  wires.push(fromAbove(P(13), c.pairs[0].led, PAIR[0], { exitY: top - 14, laneX: L.L1, topY: above(1) }));
  const p4 = P(4);
  wires.push(fromAbove(p4, c.buzzer, BUZ, { pre: [{ x: p4.x + 60, y: p4.y }], exitY: tmBottom, laneX: L.Z, topY: above(2) }));
  wires.push(fromAbove(P(16), c.pairs[1].led, PAIR[1], { exitY: gap(5), laneX: R.L2, topY: above(3) }));
  wires.push(fromAbove(P(17), c.pairs[2].led, PAIR[2], { exitY: gap(6), laneX: R.L3, topY: above(4) }));
  wires.push(fromAbove(P(32, { at: "bottom" }), c.pairs[4].led, PAIR[4], { exitY: under(1), laneX: R.L5, topY: above(5) }));
  // 숫자 화면: 보드 아래 왼쪽. VCC · GND 는 아래 줄 3V3 · GND 로, CLK · DIO 는 숫자 화면 위 길에서 보드 왼쪽 바깥으로 올라가 위 한 줄 io18 · io19 로
  const q = { CLK: b.gpio(18), DIO: b.gpio(19), VCC: b.power("3V3"), GND: b.power("GND", 1) };
  const T = t.pins;
  const yG = bot + 30, yV = bot + 38;
  wires.push(ffSideWire(T.VCC, q.VCC, TM.VCC, [{ x: T.VCC.x + 37, y: T.VCC.y }, { x: T.VCC.x + 37, y: yV }, { x: q.VCC.x, y: yV }]));
  wires.push(ffSideWire(T.GND, q.GND, TM.GND, [{ x: T.GND.x + 46, y: T.GND.y }, { x: T.GND.x + 46, y: yG }, { x: q.GND.x, y: yG }]));
  const upC = top - 4, upD = top - 8;
  wires.push(ffSideWire(T.CLK, q.CLK, TM.CLK, [{ x: T.CLK.x + 19, y: T.CLK.y }, { x: T.CLK.x + 19, y: bot + 52 }, { x: L.CLK, y: bot + 52 }, { x: L.CLK, y: upC }, { x: q.CLK.x, y: upC }]));
  wires.push(ffSideWire(T.DIO, q.DIO, TM.DIO, [{ x: T.DIO.x + 28, y: T.DIO.y }, { x: T.DIO.x + 28, y: bot + 46 }, { x: L.DIO, y: bot + 46 }, { x: L.DIO, y: upD }, { x: q.DIO.x, y: upD }]));
  used.push(q.CLK, q.DIO, q.VCC, q.GND);
  const label = (n) => (n === 33 || n === 32 ? `${b.gpio(n, { at: "bottom" }).label} (아래 줄)` : n === 4 ? "io4 (ANALOG 묶음 S)" : `${b.gpio(n).label}`);
  const rows = rowsFor(c, label, {
    gnd: "GND (위 한 줄)",
    tm: [
      { colors: [TM.CLK, TM.DIO], part: "숫자 화면 CLK · DIO", to: "io18 · io19 (위 한 줄, 보드 왼쪽을 돌아서)" },
      { colors: [TM.VCC, TM.GND], part: "숫자 화면 VCC · GND", to: "3V3 · GND (아래 줄)" },
    ],
  });
  const table = connectionTable(tmBottom + 24, TITLE, rows, "plus");
  return { body: compose(b.draw(used), [...c.svg, t.svg], wires, [table.svg]), height: table.bottom };
}

const ALL = "버튼 다섯과 짝 LED 다섯, 능동 부저를 브레드보드 하나에 꽂아요. 브레드보드 열: 부저 + 다리 1번 줄 · − 다리 4번 줄(위 칸), 짝 1~5 는 6 · 11 · 16 · 21 · 26번 줄부터 다섯 줄씩 — LED 긴 다리 첫 줄, 짧은 다리 다음 줄 → 220Ω → 위 − 줄, 버튼은 셋째~다섯째 줄에서 가운데 홈을 건너고 신호는 셋째 줄 아래 칸, 대각선 다리 다섯째 줄 → 위 − 줄. 위 − 줄과 아래 − 줄은 오른쪽 점퍼로 이어요";
const T = {
  plus: `반응속도 측정기 배선도(ESP32 Plus 확장 보드): ${ALL}. 버튼 1~5 ← io14 · io27 · io26 · io25 · io33(아래 줄), LED 1~5 ← io13 · io16 · io17 · io23 · io32(아래 줄), 부저 ← io4(ANALOG 묶음 S). LED · 부저 선은 보드 양옆을 돌아 브레드보드 위 칸에 위에서 꽂아요. 위 한 줄 GND → 아래 − 줄. 숫자 화면(TM1637)은 보드 아래 왼쪽: VCC → 아래 줄 3V3, GND → 아래 줄 GND, CLK · DIO → 보드 왼쪽을 돌아 위 한 줄 io18 · io19`,
  devkit: `기본 보드(ESP32 DevKit 38핀) 반응속도 측정기 배선도: ${ALL}. 버튼 1~5 ← D14 · D27 · D26 · D25 · D33(위 줄, 곧게 위로), LED 1~5 ← D13 · RX2(16) · TX2(17) · D23 · D32, 부저 ← D4. LED · 부저 선은 보드 양옆을 돌아 브레드보드 위 칸에 위에서 꽂아요. 위 줄 GND → 아래 − 줄. 숫자 화면(TM1637)은 보드 아래: CLK → D18, DIO → D19, GND → 아래 줄 GND, VCC → 위 줄 3V3(보드 오른쪽을 돌아서)`,
  expansion: `확장 보드(ESP32 38핀 확장 보드 + DevKit) 반응속도 측정기 배선도: JUMP 점퍼는 평소 자리(3.3V 쪽)라 V 줄이 3.3V. ${ALL}. 버튼 1~5 ← 위 줄 P14 · P27 · P26 · P25 · P33 칸 S, LED 1~5 ← P13 · P16 · P17 · P23 · P32 칸 S, 부저 ← P4 칸 S. LED · 부저 선은 보드 양옆을 돌아 브레드보드 위 칸에 위에서 꽂아요. P12 칸 G → 아래 − 줄. 숫자 화면(TM1637)은 보드 아래: CLK → P18 칸 S, DIO → P19 칸 S, VCC → P19 칸 V, GND → P21 칸 G`,
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wrt", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wrtk", T.devkit, r.body, r.height); },
    expansion: () => { const r = expansion(); return svgDoc("wrtx", T.expansion, r.body, r.height); },
  },
};
