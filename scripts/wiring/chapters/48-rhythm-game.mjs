// 융합 F21 "리듬 게임" — 버튼 1 · 2 · 3 · 4(13 · 14 · 27 · 26, 풀업, 왼→오 = 도 레 미 솔), 수동 부저 + → 25번,
// 74HC595 LED 8개(DS 23 · SHCP 5 · STCP 2, 칩 전원 3V3) = 음표가 떨어지는 길, OLED(SCL 22 · SDA 21) = 점수 · 콤보.
// 키트의 400칸 브레드보드 하나에 모두 꽂는다.
//   - 74HC595 한 벌(shift595-kit.mjs): 칩 2~9번 줄(가운데 홈을 건넘), Q0 LED 11 · 12번 줄 아래 칸, Q1~Q7 LED 14~27번 줄 위 칸.
//   - 버튼 넷은 아래 칸(f~j)에만 꽂는다: 다리 (col, f) (col+2, f) (col, i) (col+2, i). 같은 열 두 다리(f · i)는 버튼 안에서
//     늘 이어진 짝이라 판의 세로 다섯 칸에 함께 꽂혀도 괜찮다. 누르면 col 줄과 col+2 줄이 이어진다.
//     신호는 (col, j), 반대쪽 (col+2, j) → 점퍼 → 아래 − 줄. 풀업이라 저항이 없다.
//   - 수동 부저: + 다리 (p, f), − 다리 (p+3, f), 몸통은 아래 칸 위에 눕힌다. 신호 (p, j), − 쪽 (p+3, j) → 아래 − 줄.
// 보드 선은 모두 아래 칸 j 나 아래 + · − 줄로 밑에서 꽂는다. 보드마다 핀 자리가 달라 버튼 · 부저 열 순서와 선 길이 다르다.
// 엇갈림은 칩 다리 순서(SHCP · STCP · DS)와 보드 핀 순서가 맞지 않아 생긴다 (보드마다 서너 곳).
import { COLORS as C, compose, connectionTable, ffWire, mfWire, mmWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, button, buzzer, oled } from "../parts.mjs";
import { railCol } from "./11-button-touch.mjs";
import { SR_TOP_SPAN, shift595Bar } from "./shift595-kit.mjs";
import { seamX } from "./03-traffic-light.mjs";

const TITLE = "이렇게 꽂아요 — 브레드보드 하나에 74HC595 · LED 8개 · 버튼 넷 · 부저";
const text = (at, s, size = 15) =>
  `<text x="${at.x}" y="${at.y}" text-anchor="middle" dominant-baseline="central" font-size="${size}" font-weight="700" fill="#343a40" stroke="#f1f3f5" stroke-width="4" paint-order="stroke">${s}</text>`;

const K = { k1: C.green, k2: C.yellow, k3: C.teal ?? "#0c8599", k4: C.purple, buz: C.orange };
const NOTE = { k1: "도", k2: "레", k3: "미", k4: "솔" };
const BB_Y = SR_TOP_SPAN + 14;

/** 아래 칸에만 꽂는 풀업 버튼 (머리말 참고). 단추 위에 번호 */
function halfButton(bb, col, n) {
  const btn = button({ hole: (c, r) => bb.hole(c, r === "e" ? "f" : "i") }, col);
  bb.tint(col, "bottom");
  bb.tint(col + 2, "bottom");
  const mid = { x: bb.hole(col + 1, "f").x, y: (bb.hole(col, "f").y + bb.hole(col, "i").y) / 2 };
  const jumper = mmWire(bb.hole(col + 2, "j"), bb.rail("bottom", "-", railCol(col + 2)), C.black);
  return { svg: [btn.svg, text(mid, n)], jumper, hole: bb.hole(col, "j"), cols: { sig: col, gnd: col + 2 } };
}

/** 수동 부저 (머리말 참고) */
function buzzerOn(bb, p) {
  [p, p + 3].forEach((c) => bb.tint(c, "bottom"));
  const svg = buzzer(bb.hole(p, "f"), bb.hole(p + 3, "f"), { up: false, lift: 26 }).svg;
  const jumper = mmWire(bb.hole(p + 3, "j"), bb.rail("bottom", "-", railCol(p + 3)), C.black);
  return { svg: [svg], jumper, hole: bb.hole(p, "j"), cols: { plus: p, minus: p + 3 } };
}

/** 브레드보드 하나: 74HC595 한 벌 + 버튼 넷 + 부저. cols = { k1, k2, k3, k4, buz } (버튼은 col ~ col+2, 부저는 p ~ p+3) */
function rhythmBoard(x, y, cols) {
  const bb = breadboard({ x, y });
  const sr = shift595Bar(bb, 2);
  const keys = Object.fromEntries(["k1", "k2", "k3", "k4"].map((k, i) => [k, halfButton(bb, cols[k], String(i + 1))]));
  const bz = buzzerOn(bb, cols.buz);
  const parts = [...Object.values(keys), bz];
  return {
    bb, sr, ...keys, bz,
    svg: [bb.svg, ...sr.svg, ...parts.flatMap((p) => p.svg)],
    jumpers: [...sr.jumpers, ...parts.map((p) => p.jumper)],
    bottom: bb.y + bb.h,
  };
}

/** 꺾은 선 (M-F): 점 목록을 차례로 */
const path = (pin, hole, color, pts) => mfWire(pin, hole, color, pts, "orth");
/** 핀에서 laneY 까지 곧게, 가로로 구멍 x 까지, 다시 곧게 */
const step = (pin, hole, color, laneY) => path(pin, hole, color, [{ x: pin.x, y: laneY }, { x: hole.x, y: laneY }]);

/** 연결 표: 버튼 · 부저 줄 */
function keyRows(c, where) {
  return [
    ...["k1", "k2", "k3", "k4"].map((k, i) => ({ color: K[k], part: `${where[k]}`, to: `${c[k].cols.sig}번 줄 아래 칸 (${i + 1}번 버튼 · ${NOTE[k]}, 반대쪽 ${c[k].cols.gnd}번 줄 → − 줄)` })),
    { color: K.buz, part: `${where.buz}`, to: `${c.bz.cols.plus}번 줄 아래 칸 (부저 + 다리, − 다리 ${c.bz.cols.minus}번 줄 → − 줄)` },
  ];
}
/** 연결 표: 칩 · 전원 줄 */
function chipRows(c, w) {
  const s = c.sr.cols;
  return [
    { color: C.yellow, part: `${w.DS} → 칩 DS`, to: `${s.DS}번 줄 아래 칸` },
    { color: C.green, part: `${w.SHCP} → 칩 SHCP`, to: `${s.SHCP}번 줄 아래 칸` },
    { color: C.blue, part: `${w.STCP} → 칩 STCP`, to: `${s.STCP}번 줄 아래 칸` },
    { color: C.red, part: `${w.V}`, to: "아래 + 줄 (칩 VCC · MR)" },
    { color: C.black, part: `${w.G}`, to: "아래 − 줄 (위 − 줄과는 판 끝 점퍼)" },
    { color: C.orange, part: "칩 Q0~Q7 → LED 8개", to: "LED 마다 220Ω, 짧은 다리 쪽 − 줄 (27장과 같은 자리)" },
  ];
}

/* ───── ESP32 Plus: 브레드보드 위, 보드 아래. 위 한 줄 핀은 곧게 올라간다 ───── */
function plus() {
  // 버튼 열은 DevKit · 확장 보드와 같다(부저가 4번 버튼 다음). 부저(지름 약 12mm)를 3번과 4번 버튼 사이에 두면 두 버튼에 닿는다.
  // 보드 위 한 줄은 io25 가 io26 보다 앞이라 부저 선과 4번 선이 한 번 엇갈린다
  const c = rhythmBoard(80, BB_Y, { k1: 13, k2: 16, k3: 19, k4: 22, buz: 26 });
  const b = makePlus({ x: 100, y: c.bottom + 46 });
  const top = b.gpio(13).y;
  const L = (k) => top - 12 - 7 * k; // 0 이 보드에 가장 가까운 길
  const used = [];
  const P = (p) => (used.push(p), p);
  const wires = [...c.jumpers];
  // 왼쪽으로 가는 무리 (가장 왼쪽 구멍이 가장 낮은 길): GND · SHCP · DS · 1번 · 2번
  wires.push(step(P(b.power("GND", 0)), c.bb.rail("bottom", "-", 2), C.black, L(0)));
  wires.push(step(P(b.gpio(5)), c.sr.holes.SHCP, C.green, L(1)));
  wires.push(step(P(b.gpio(23)), c.sr.holes.DS, C.yellow, L(2)));
  wires.push(step(P(b.gpio(13)), c.k1.hole, K.k1, L(3)));
  wires.push(step(P(b.gpio(14)), c.k2.hole, K.k2, L(4)));
  wires.push(step(P(b.gpio(27)), c.k3.hole, K.k3, L(2)));
  // 4번은 거의 곧게(가장 낮은 길), 부저는 그 위 길로 4번 선을 한 번 건너 26번 줄로
  wires.push(step(P(b.gpio(26)), c.k4.hole, K.k4, L(0)));
  wires.push(step(P(b.gpio(25)), c.bz.hole, K.buz, L(1)));
  // STCP(ANALOG io2 S) · 3V3(아래 줄): 보드 아래로 나와 왼쪽 바깥 길로 올라간다 (STCP 가 안쪽)
  const bot = b.bounds.y + b.bounds.h;
  const stcp = P(b.gpio(2)), v33 = P(b.power("3V3"));
  const vHole = c.bb.rail("bottom", "+", 1);
  // STCP 는 아래 줄 3V3 핀 위를 지나지 않게 ANALOG 묶음 바로 밑에서 왼쪽으로 비켜 아래 줄 왼쪽 끝 밖으로 내려간다
  wires.push(path(stcp, c.sr.holes.STCP, C.blue, [{ x: stcp.x, y: stcp.y + 9 }, { x: 262, y: stcp.y + 9 }, { x: 262, y: bot - 14 }, { x: 44, y: bot - 14 }, { x: 44, y: L(5) }, { x: c.sr.holes.STCP.x, y: L(5) }]));
  wires.push(path(v33, vHole, C.red, [{ x: v33.x, y: bot - 6 }, { x: 34, y: bot - 6 }, { x: 34, y: L(6) }, { x: vHole.x, y: L(6) }]));
  // OLED: 보드 오른쪽 위, 핀이 아래. I2C 묶음 첫 줄에서 보드 안 빈 띠로 올라가 오른쪽으로 (왼쪽 핀이 높은 길)
  const o = oled(530, b.bounds.y - 42, { side: "bottom", titleAt: { x: 584, y: b.bounds.y + 150 } });
  const bus = b.i2c(0);
  const lane = { GND: b.lane.top + 1, VCC: b.lane.top + 6, SDA: b.lane.top + 11, SCL: b.lane.top + 16 };
  const oc = { GND: C.black, VCC: C.red, SDA: C.blue, SCL: C.purple };
  for (const k of ["GND", "VCC", "SDA", "SCL"]) wires.push(ffWire(bus[k], o.pins[k], oc[k], [{ x: bus[k].x, y: lane[k] }, { x: o.pins[k].x, y: lane[k] }], "orth"));
  used.push(bus.GND, bus.VCC, bus.SDA, bus.SCL);

  const rows = [
    ...keyRows(c, { k1: "io13", k2: "io14", k3: "io27", k4: "io26", buz: "io25" }),
    ...chipRows(c, { DS: "io23", SHCP: "io5", STCP: "io2 (ANALOG S)", V: "3V3 (아래 줄, 보드 바깥을 돌아서)", G: "GND (위 한 줄)" }),
    { colors: [C.black, C.red, C.blue, C.purple], part: "OLED GND · VCC · SDA · SCL", to: "I2C 묶음 GND · 5V · SDA · SCL" },
  ];
  const table = connectionTable(bot + 20, TITLE, rows, "plus");
  return { body: compose(b.draw(used), [...c.svg, o.svg], wires, [table.svg]), height: table.bottom };
}

/* ───── 기본 보드(DevKit 38핀): 보드 위, 브레드보드 아래. 칩 · 버튼 선은 보드 왼쪽 바깥 길로 내려가 판 밑에서 올라온다 ───── */
// 바깥 길일수록 판 밑 길이 깊고 오른쪽 구멍으로 간다. 안쪽 → 바깥: DS · SHCP · STCP (아래 줄), 1번 · GND · 2번 · 3번 · 4번 · 부저 · 3V3 (위 줄)
function devkit() {
  const b = makeDevkit({ x: 98, y: 64 });
  const top = b.gpio(13).y, bot = b.bounds.y + b.bounds.h;
  // OLED: 보드 아래 오른쪽, 핀이 아래 (바로 밑 판의 위 + · − 줄로)
  const o = oled(510, bot + 30, { side: "bottom", titleAt: { x: 502, y: bot + 80, anchor: "end" } });
  const c = rhythmBoard(100, o.pins.GND.y + 28 + SR_TOP_SPAN, { k1: 13, k2: 16, k3: 19, k4: 22, buz: 26 });
  const used = [];
  const P = (p) => (used.push(p), p);
  const wires = [...c.jumpers];
  const under = (k) => c.bottom + 10 + 7 * k; // 판 밑 길 (0 이 가장 얕다)
  const over = (i) => top - 10 - 6 * i; // 보드 위 길
  const side = (k) => 84 - 7 * k; // 보드 왼쪽 바깥 길 (0 이 가장 안쪽)
  const ub = (k) => bot + 8 + 7 * k; // 보드 아래 길
  const low = [
    [P(b.gpio(2)), c.sr.holes.STCP, C.blue],
    [P(b.gpio(5)), c.sr.holes.SHCP, C.green],
    [P(b.gpio(23)), c.sr.holes.DS, C.yellow],
  ];
  // 아래 줄 무리: 왼쪽 핀일수록 얕은 길 · 바깥 길 · 판 밑 깊은 길 (DS 는 칩 다리 순서와 맞지 않아 STCP · SHCP 와 엇갈린다)
  low.forEach(([pin, hole, color], k) => wires.push(path(pin, hole, color, [{ x: pin.x, y: ub(k) }, { x: side(2 - k), y: ub(k) }, { x: side(2 - k), y: under(2 - k) }, { x: hole.x, y: under(2 - k) }])));
  const high = [
    [P(b.gpio(13)), c.k1.hole, K.k1],
    [P(b.power("GND", 0)), c.bb.rail("bottom", "-", 14), C.black],
    [P(b.gpio(14)), c.k2.hole, K.k2],
    [P(b.gpio(27)), c.k3.hole, K.k3],
    [P(b.gpio(26)), c.k4.hole, K.k4],
    [P(b.gpio(25)), c.bz.hole, K.buz],
    [P(b.power("3V3")), c.bb.rail("bottom", "+", 27), C.red],
  ];
  high.forEach(([pin, hole, color], i) => {
    const k = i + 3;
    wires.push(path(pin, hole, color, [{ x: pin.x, y: over(i) }, { x: side(k), y: over(i) }, { x: side(k), y: under(k) }, { x: hole.x, y: under(k) }]));
  });
  // OLED 전원: 위 + 줄 28번 열 · 위 − 줄 27번 열, 위 + 줄 ↔ 아래 + 줄은 판 오른쪽 점퍼
  const tP = c.bb.rail("top", "+", 28), tM = c.bb.rail("top", "-", 27);
  wires.push(path(o.pins.VCC, tP, C.red, [{ x: o.pins.VCC.x, y: tP.y - 30 }, { x: tP.x, y: tP.y - 30 }]));
  wires.push(path(o.pins.GND, tM, C.black, [{ x: o.pins.GND.x, y: tM.y - 26 }, { x: tM.x, y: tM.y - 26 }]));
  const rx = c.bb.x + c.bb.w + 6;
  const pTop = c.bb.rail("top", "+", 30), pBot = c.bb.rail("bottom", "+", 30);
  wires.push(mmWire(pTop, pBot, C.red, [{ x: rx, y: pTop.y }, { x: rx, y: pBot.y }], "orth"));
  // OLED SDA · SCL: 보드 오른쪽 바깥 길로 올라가 보드 아래 줄 D21 · D22
  const sda = P(b.gpio(21)), scl = P(b.gpio(22));
  const py = o.pins.SDA.y;
  wires.push(ffWire(o.pins.SCL, scl, C.purple, [{ x: o.pins.SCL.x, y: py + 12 }, { x: 632, y: py + 12 }, { x: 632, y: ub(3) }, { x: scl.x, y: ub(3) }], "orth"));
  wires.push(ffWire(o.pins.SDA, sda, C.blue, [{ x: o.pins.SDA.x, y: py + 6 }, { x: 622, y: py + 6 }, { x: 622, y: ub(4) }, { x: sda.x, y: ub(4) }], "orth"));

  const rows = [
    ...keyRows(c, { k1: "D13", k2: "D14", k3: "D27", k4: "D26", buz: "D25" }),
    ...chipRows(c, { DS: "D23", SHCP: "D5", STCP: "D2", V: "3V3 (위 줄 끝)", G: "GND (위 줄)" }),
    { colors: [C.red, C.black], part: "OLED VCC · GND", to: "위 + 줄 · 위 − 줄 끝 (위 + 줄 ↔ 아래 + 줄은 판 끝 점퍼)" },
    { colors: [C.blue, C.purple], part: "OLED SDA · SCL", to: "D21 · D22 (보드 바깥을 돌아서)" },
  ];
  const table = connectionTable(under(9) + 24, TITLE, rows, "devkit");
  return { body: compose(b.draw(used), [...c.svg, o.svg], wires, [table.svg]), height: table.bottom };
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit, 점퍼 3.3V): 브레드보드 위, 보드 아래 ───── */
// 위 줄 칸 S 는 곧게 위로. 아래 줄 칸 S(STCP · SHCP · DS)는 보드 아래로 나와 칸 사이 틈(seamX)으로 보드를 건너 올라온다.
// OLED 는 보드 아래: SDA · SCL → P21 · P22 칸 S, VCC → P19 칸 V, GND → P19 칸 G (틈으로). DS 선은 OLED 밑으로 지나간다.
function expansion() {
  const c = rhythmBoard(80, BB_Y, { k1: 13, k2: 16, k3: 19, k4: 22, buz: 26 });
  const b = makeExpansion({ x: 22, y: c.bottom + 64, jumper: "3V3" });
  const used = [];
  const P = (p) => (used.push(p), p);
  const wires = [...c.jumpers];
  const L = (k) => b.bounds.y - 8 - 7 * k; // 0 이 보드에 가장 가까운 길
  const seam = (i) => seamX(b.bounds.x, i);
  // 위 줄: 1번은 거의 곧게, 2~4번 · 부저는 오른쪽으로 (왼쪽 핀이 높은 길)
  wires.push(step(P(b.triple(13).S), c.k1.hole, K.k1, L(4)));
  wires.push(step(P(b.triple(14).S), c.k2.hole, K.k2, L(4)));
  wires.push(step(P(b.triple(27).S), c.k3.hole, K.k3, L(3)));
  wires.push(step(P(b.triple(26).S), c.k4.hole, K.k4, L(2)));
  wires.push(step(P(b.triple(25).S), c.bz.hole, K.buz, L(1)));
  // − 줄: P12 칸 G → 왼쪽 틈(P13 · P12 사이)으로 올라가 1번과 2번 사이 − 줄 구멍
  const g12 = P(b.triple(12).G), gs = seam(4), gHole = c.bb.rail("bottom", "-", 14);
  wires.push(path(g12, gHole, C.black, [{ x: gs, y: g12.y }, { x: gs, y: L(3) }, { x: gHole.x, y: L(3) }]));
  // + 줄: P33 칸 V → 오른쪽 틈으로 올라가 + 줄 오른쪽 끝
  const v33 = P(b.triple(33).V), vs = seam(10), vHole = c.bb.rail("bottom", "+", 27);
  wires.push(path(v33, vHole, C.red, [{ x: vs, y: v33.y }, { x: vs, y: L(0) }, { x: vHole.x, y: L(0) }]));
  // OLED: 보드 아래, 핀이 위
  const bot = b.triple(2).S.y;
  const ub = (k) => bot + 10 + 7 * k;
  const o = oled(404, ub(3) + 28, { side: "top" });
  const deep = ub(3) + 28 + 112 + 32; // OLED 이름 글 밑
  // 칩: 아래 줄 P2 · P5 · P23 칸 S → 보드 아래 → 틈 2 · 1 · 3 → 판 밑 (DS 는 OLED 밑으로)
  const chip = [
    [P(b.triple(2).S), c.sr.holes.STCP, C.blue, seam(2), ub(0), 6],
    [P(b.triple(5).S), c.sr.holes.SHCP, C.green, seam(1), ub(1), 5],
    [P(b.triple(23).S), c.sr.holes.DS, C.yellow, seam(3), deep, 7],
  ];
  for (const [pin, hole, color, sx, uy, l] of chip) wires.push(path(pin, hole, color, [{ x: pin.x, y: uy }, { x: sx, y: uy }, { x: sx, y: L(l) }, { x: hole.x, y: L(l) }]));
  const s19 = b.triple(19), s21 = b.triple(21), s22 = b.triple(22);
  const T = o.pins;
  const gx = s19.G.x - 9.9, vx = s19.V.x + 9.9;
  wires.push(ffWire(T.GND, P(s19.G), C.black, [{ x: T.GND.x, y: ub(2) }, { x: gx, y: ub(2) }, { x: gx, y: s19.G.y }], "orth"));
  wires.push(ffWire(T.VCC, P(s19.V), C.red, [{ x: T.VCC.x, y: ub(3) - 2 }, { x: vx, y: ub(3) - 2 }, { x: vx, y: s19.V.y }], "orth"));
  wires.push(ffWire(T.SDA, P(s21.S), C.blue, [{ x: T.SDA.x, y: ub(4) + 4 }, { x: s21.S.x, y: ub(4) + 4 }], "orth"));
  wires.push(ffWire(T.SCL, P(s22.S), C.purple, [{ x: T.SCL.x, y: ub(3) + 6 }, { x: s22.S.x, y: ub(3) + 6 }], "orth"));

  const rows = [
    ...keyRows(c, { k1: "P13 칸 S", k2: "P14 칸 S", k3: "P27 칸 S", k4: "P26 칸 S", buz: "P25 칸 S" }),
    ...chipRows(c, { DS: "P23 칸 S", SHCP: "P5 칸 S", STCP: "P2 칸 S", V: "P33 칸 V (점퍼 3.3V)", G: "P12 칸 G" }),
    { colors: [C.blue, C.purple], part: "OLED SDA · SCL", to: "P21 칸 S · P22 칸 S" },
    { colors: [C.red, C.black], part: "OLED VCC · GND", to: "P19 칸 V · P19 칸 G (칸 사이 틈으로)" },
  ];
  const table = connectionTable(deep + 24, TITLE, rows, b.legend);
  return { body: compose(b.draw(used, { note: false }), [...c.svg, o.svg], wires, [table.svg]), height: table.bottom };
}

const T = {
  plus: "리듬 게임 배선도(ESP32 Plus 확장 보드)",
  devkit: "기본 보드(ESP32 DevKit 38핀) 리듬 게임 배선도",
  expansion: "확장 보드(38핀 확장 보드) 리듬 게임 배선도",
};

export const builders = { plus, devkit, expansion };

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wrg", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wrgk", T.devkit, r.body, r.height); },
    expansion: () => { const r = expansion(); return svgDoc("wrgx", T.expansion, r.body, r.height); },
  },
};
