// 융합 F21 "리듬 게임" — 버튼 1 · 2 · 3 · 4(13 · 14 · 27 · 26, 풀업, 왼→오 = 도 레 미 솔), 수동 부저 + → 25번,
// 74HC595 LED 8개(DS 23 · SHCP 5 · STCP 2, 칩 전원 3V3) = 음표가 떨어지는 길, OLED(SCL 22 · SDA 21) = 점수 · 콤보.
// 판이 둘이다: 위 브레드보드(버튼 넷 · 부저, 45장처럼 보드 위)와 아래 브레드보드(74HC595 한 벌, shift595-kit.mjs, 보드 아래).
// 아래 판의 칩 다리 DS · SHCP · STCP 는 판 아래 칸(j)이라, 보드에서 오는 선은 판 옆 바깥 길로 내려가 판 밑으로 돌아 올라온다.
// 칩 전원(3V3 · GND)은 판 위 + − 줄로 (위 + 줄 ↔ 아래 + 줄은 오른쪽 점퍼, 위 − 줄 ↔ 아래 − 줄은 왼쪽 점퍼).
// 엇갈림: 칩 다리 순서(SHCP · STCP · DS)와 보드 핀 자리가 맞지 않아 보드마다 한두 번 선이 엇갈린다 (kit-parts 보고와 같은 까닭).
import { COLORS as C, compose, connectionTable, ffWire, mfWire, mmWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, button, buzzer, oled } from "../parts.mjs";
import { railCol, railLink } from "./11-button-touch.mjs";
import { SR_TOP_SPAN, shift595Bar } from "./shift595-kit.mjs";
import { columnRun } from "./15-temp-humidity.mjs";

const TITLE = "이렇게 꽂아요 — 위 판은 버튼 넷 · 부저, 아래 판은 74HC595 와 LED 8개";
const label = (at, s, size = 15, anchor = "middle") =>
  `<text x="${at.x}" y="${at.y}" text-anchor="${anchor}" dominant-baseline="central" font-size="${size}" font-weight="700" fill="#343a40" stroke="#f1f3f5" stroke-width="4" paint-order="stroke">${s}</text>`;

const K = { k1: C.green, k2: C.yellow, k3: C.teal ?? "#0c8599", k4: C.purple, buz: C.orange };
const NAMES = { k1: "1(도)", k2: "2(레)", k3: "3(미)", k4: "4(솔)" };

/** 풀업 버튼: 다리 (col,e)(col+2,e)(col,f)(col+2,f), 신호 (col, j), 대각선 (col+2, a) → 위 − 줄 (railTop 이 없으면 점퍼 없이) */
function namedButton(bb, col, name, { jumper = true } = {}) {
  const btn = button(bb, col);
  bb.tint(col, "bottom");
  bb.tint(col + 2, "top");
  const j = jumper ? mmWire(bb.hole(col + 2, "a"), bb.rail("top", "-", railCol(col + 2)), C.black) : null;
  return { svg: [btn.svg, label(bb.hole(col + 1, "i"), name, 13)], jumper: j, signalHole: bb.hole(col, "j"), gndHole: bb.hole(col + 2, "a"), cols: { sig: col, gnd: col + 2 } };
}

/** 수동 부저: + 다리 (p, f), − 다리 (p+3, f). 신호 (p, j), − 쪽 (p+3, j) → 아래 − 줄 */
function buzzerCircuit(bb, p, { jumper = true } = {}) {
  [p, p + 3].forEach((c) => bb.tint(c, "bottom"));
  const svg = buzzer(bb.hole(p, "f"), bb.hole(p + 3, "f")).svg;
  const at = { x: (bb.hole(p, "c").x + bb.hole(p + 3, "c").x) / 2, y: bb.hole(p, "b").y };
  const j = jumper ? mmWire(bb.hole(p + 3, "j"), bb.rail("bottom", "-", railCol(p + 3)), C.black) : null;
  return { svg: [svg, label(at, "수동 부저", 13)], jumper: j, signalHole: bb.hole(p, "j"), minusHole: bb.hole(p + 3, "j"), cols: { plus: p, minus: p + 3 } };
}

/** 위 판: 버튼 넷 + 부저 (cols: { k1, k2, k3, k4, buz }) */
function topCircuits(bb, cols, opt = {}) {
  const c = {
    k1: namedButton(bb, cols.k1, NAMES.k1, opt), k2: namedButton(bb, cols.k2, NAMES.k2, opt),
    k3: namedButton(bb, cols.k3, NAMES.k3, opt), k4: namedButton(bb, cols.k4, NAMES.k4, opt),
    bz: buzzerCircuit(bb, cols.buz, opt),
  };
  const svg = [c.k1, c.k2, c.k3, c.k4, c.bz].flatMap((x) => x.svg);
  const jumpers = [c.k1, c.k2, c.k3, c.k4, c.bz].map((x) => x.jumper).filter(Boolean);
  if (opt.jumper !== false) jumpers.push(railLink(bb));
  return { ...c, svg, jumpers };
}

/** 보드 핀 → 위 판 구멍 (위로 올라가 lane 에서 가로로) */
const up = (pin, hole, color, laneY) => mfWire(pin, hole, color, [{ x: pin.x, y: laneY }, { x: hole.x, y: laneY }], "orth");

/**
 * 아래 판(74HC595 한 벌). 위 + 줄 ↔ 아래 + 줄 오른쪽 점퍼까지.
 * under(p, hole, color, sideX, laneY, depth): 보드 핀 p 에서 아래로 laneY 까지, 옆 길 sideX 로, 판 밑 depth 로, 구멍 아래까지 가서 위로.
 */
function lowerBar(x, y) {
  const bb = breadboard({ x, y });
  const sr = shift595Bar(bb, 2);
  const tp = bb.rail("top", "+", 30), bp = bb.rail("bottom", "+", 30);
  const rx = bb.x + bb.w + 8;
  const plusLink = mmWire(tp, bp, C.red, [{ x: rx, y: tp.y }, { x: rx, y: bp.y }], "orth");
  return { bb, sr, jumpers: [...sr.jumpers, plusLink], bottom: bb.y + bb.h };
}
function under(p, hole, color, sideX, laneY, depth, { ends = "mf" } = {}) {
  const via = [{ x: p.x, y: laneY }, { x: sideX, y: laneY }, { x: sideX, y: depth }, { x: hole.x, y: depth }];
  return ends === "ff" ? ffWire(p, hole, color, via, "orth") : mfWire(p, hole, color, via, "orth");
}

function barRows(sr, where) {
  const c = sr.cols;
  return [
    { color: C.yellow, part: `${where.DS} → 아래 판 칩 DS`, to: `${c.DS}번 줄 (판 옆으로 내려가 밑에서)` },
    { color: C.green, part: `${where.SHCP} → 칩 SHCP`, to: `${c.SHCP}번 줄` },
    { color: C.blue, part: `${where.STCP} → 칩 STCP`, to: `${c.STCP}번 줄` },
    { colors: [C.red, C.black], part: `${where.V} · ${where.G}`, to: "아래 판 위 + 줄 · 위 − 줄" },
    { color: C.red, part: "아래 판 위 + 줄 ↔ 아래 + 줄", to: "오른쪽 점퍼 (칩 VCC · MR 은 아래 + 줄)" },
    { color: C.orange, part: `칩 Q0~Q7 → LED 8개`, to: "LED 마다 220Ω, 짧은 다리 쪽 − 줄 (shift595 한 벌 그대로)" },
  ];
}

function topRows(p, c, gndPart) {
  return [
    { color: K.k1, part: `${p.k1.label}`, to: `위 판 ${c.k1.cols.sig}번 줄 (1번 버튼 · 도)` },
    { color: K.k2, part: `${p.k2.label}`, to: `${c.k2.cols.sig}번 줄 (2번 버튼 · 레)` },
    { color: K.k3, part: `${p.k3.label}`, to: `${c.k3.cols.sig}번 줄 (3번 버튼 · 미)` },
    { color: K.k4, part: `${p.k4.label}`, to: `${c.k4.cols.sig}번 줄 (4번 버튼 · 솔)` },
    { color: C.orange, part: `${p.buz.label}`, to: `${c.bz.cols.plus}번 줄 수동 부저 + 다리 (− 다리 ${c.bz.cols.minus}번 줄)` },
    { color: C.black, part: gndPart, to: "버튼 · 부저 GND (위 − 줄 ↔ 아래 − 줄 점퍼)" },
  ];
}

/* ───── ESP32 Plus ───── */
function plus() {
  // 위 판 (버튼 · 부저): 45장과 같은 자리. 보드 위 한 줄 io13 · io14 · io27 · io25 · io26 에서 바로 올라간다
  const bb = breadboard({ x: 72, y: 30 });
  const b = makePlus({ x: 100, y: bb.y + bb.h + 24 });
  const c = topCircuits(bb, { k1: 11, k2: 15, k3: 19, buz: 23, k4: 27 });
  const p = { k1: b.gpio(13), k2: b.gpio(14), k3: b.gpio(27), k4: b.gpio(26), buz: b.gpio(25), gnd: { ...b.pin("io17:G"), label: "io17 칸 G" } };
  const top = p.k1.y;
  const wires = [
    up(p.k1, c.k1.signalHole, K.k1, top - 30),
    up(p.k2, c.k2.signalHole, K.k2, top - 14),
    up(p.k3, c.k3.signalHole, K.k3, top - 14),
    up(p.buz, c.bz.signalHole, K.buz, top - 26),
    up(p.k4, c.k4.signalHole, K.k4, top - 18),
    mfWire(p.gnd, bb.rail("bottom", "-", railCol(bb.nearestCol(p.gnd.x, true))), C.black),
    ...c.jumpers,
  ];
  const used = [p.k1, p.k2, p.k3, p.k4, p.buz, p.gnd];
  const parts = [bb.svg, ...c.svg];

  // OLED: 보드 오른쪽, 빈 띠를 지나 I2C 묶음 첫 줄로 (45장과 같은 길)
  const o = oled(530, b.bounds.y + 162, { titleAt: { x: 584, y: b.bounds.y + 290 } });
  parts.push(o.svg);
  const bus = b.i2c(0);
  const lane = { GND: b.lane.top + 3, VCC: b.lane.top + 8, SDA: b.lane.top + 13, SCL: b.lane.top + 18 };
  const via = (k) => [{ x: o.pins[k].x, y: lane[k] }, { x: bus[k].x, y: lane[k] }];
  wires.push(ffWire(o.pins.GND, bus.GND, C.black, via("GND"), "orth"), ffWire(o.pins.VCC, bus.VCC, C.red, via("VCC"), "orth"), ffWire(o.pins.SDA, bus.SDA, C.blue, via("SDA"), "orth"), ffWire(o.pins.SCL, bus.SCL, C.purple, via("SCL"), "orth"));
  used.push(bus.GND, bus.VCC, bus.SDA, bus.SCL);

  // 아래 판: 보드 아래. 칩 줄은 판 밑에서 올라온다
  const boardBottom = b.bounds.y + b.bounds.h;
  const low = lowerBar(48, boardBottom + 40 + SR_TOP_SPAN);
  const { sr } = low;
  parts.push(low.bb.svg, ...sr.svg);
  wires.push(...low.jumpers);
  const depth = (k) => low.bottom + 10 + 8 * k;
  const ds = b.gpio(23), shcp = b.gpio(5), stcp = b.gpio(2);
  // DS · SHCP: 위 한 줄에서 위로 나와 보드 왼쪽 바깥 길로 내려간다 (DS 가 가장 바깥 · 가장 깊이)
  const topLane = (k) => top - 10 - 8 * k;
  wires.push(mfWire(ds, sr.holes.DS, C.yellow, [{ x: ds.x, y: topLane(1) }, { x: 8, y: topLane(1) }, { x: 8, y: depth(2) }, { x: sr.holes.DS.x, y: depth(2) }], "orth"));
  wires.push(mfWire(shcp, sr.holes.SHCP, C.green, [{ x: shcp.x, y: topLane(0) }, { x: 26, y: topLane(0) }, { x: 26, y: depth(0) }, { x: sr.holes.SHCP.x, y: depth(0) }], "orth"));
  // STCP: ANALOG io2 줄 S 에서 보드 아래로 나와 왼쪽 바깥 길로
  wires.push(under(stcp, sr.holes.STCP, C.blue, 17, boardBottom + 8, depth(1)));
  // 칩 전원: 아래 줄 3V3 · GND → 아래 판 위 + · − 줄 (LED 오른쪽 끝, 28 · 29번 줄 위)
  const v33 = b.power("3V3"), gnd = b.power("GND", 1);
  const pT = low.bb.rail("top", "+", 28), gT = low.bb.rail("top", "-", 29);
  wires.push(mfWire(v33, pT, C.red, [{ x: v33.x, y: boardBottom + 22 }, { x: pT.x, y: boardBottom + 22 }], "orth"));
  wires.push(mfWire(gnd, gT, C.black, [{ x: gnd.x, y: boardBottom + 14 }, { x: gT.x, y: boardBottom + 14 }], "orth"));
  used.push(ds, shcp, stcp, v33, gnd);

  const rows = [
    ...topRows(p, c, "io17 칸 G → 위 판 아래 − 줄"),
    { colors: [C.black, C.red, C.blue, C.purple], part: "OLED GND · VCC · SDA · SCL", to: "I2C 묶음 GND · 5V · SDA · SCL" },
    ...barRows(sr, { DS: "io23", SHCP: "io5", STCP: "io2 (ANALOG S)", V: "3V3(아래 줄)", G: "GND(아래 줄)" }),
  ];
  const table = connectionTable(depth(2) + 30, TITLE, rows, "plus");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/**
 * 기본 보드 · 확장 보드 공통: 보드 아래 띠 → OLED(핀이 아래로) → 아래 판(74HC595).
 * bot = 보드 아래 끝 y. src = { stcp, shcp, gnd, sda, scl, ds, v } — 각 { pin, pre: [보드에서 띠까지 앞 길] }.
 * 길 규칙 (엇갈림이 하나만 남게):
 *   왼쪽 무리(STCP · SHCP · GND): 보드 아래 줄에서 왼쪽 바깥 길(8 · 18 · 28)로. STCP · SHCP 는 판 밑을 돌아 j 칸으로,
 *     GND 는 판 바로 밑에서 아래 − 줄 2번 열 구멍으로 (위 − 줄과는 판 왼쪽 점퍼로 이어져 칩 GND 까지 간다).
 *   오른쪽 무리(SDA · SCL · DS · V): 오른쪽 바깥 길(596 · 606 · 616 · 628). SDA · SCL 은 OLED 핀 아래 틈으로 들어가 위로,
 *     DS 는 판 밑을 돌아 7번 열, V(3.3V) 는 아래 + 줄 28번 열 구멍(+ 줄과 − 줄 사이로 들어감). V 와 DS 가 한 번 엇갈린다.
 *   OLED VCC · GND 는 아래 판 위 + · − 줄 28번 열(바로 아래)에서. 위 + 줄 ↔ 아래 + 줄은 판 오른쪽 점퍼.
 */
function lowerHalf(bot, src) {
  const o = oled(480, bot + 40, { side: "bottom", titleAt: { x: 470, y: bot + 96, anchor: "end" } });
  const pinY = o.pins.GND.y;
  const low = lowerBar(48, bot + 210);
  const { bb, sr } = low;
  const bbBottom = bb.y + bb.h;
  const dep = (k) => bbBottom + 12 + 8 * k;
  const go = (s, color, rest) => mfWire(s.pin, rest.hole, color, [...(s.pre ?? []), ...rest.via], "orth");
  const ff = (s, pin, color, via) => ffWire(s.pin, pin, color, [...(s.pre ?? []), ...via], "orth");
  const lane = (s, y, x) => [{ x: (s.pre?.at(-1) ?? s.pin).x, y }, { x, y }];
  const wires = [...low.jumpers];
  // 왼쪽 무리
  wires.push(go(src.stcp, C.blue, { hole: sr.holes.STCP, via: [...lane(src.stcp, bot + 8, 8), { x: 8, y: dep(1) }, { x: sr.holes.STCP.x, y: dep(1) }] }));
  wires.push(go(src.shcp, C.green, { hole: sr.holes.SHCP, via: [...lane(src.shcp, bot + 16, 18), { x: 18, y: dep(0) }, { x: sr.holes.SHCP.x, y: dep(0) }] }));
  const gHole = bb.rail("bottom", "-", 2);
  wires.push(go(src.gnd, C.black, { hole: gHole, via: [...lane(src.gnd, bot + 24, 28), { x: 28, y: bbBottom + 4 }, { x: gHole.x, y: bbBottom + 4 }] }));
  // 오른쪽 무리
  wires.push(ff(src.sda, o.pins.SDA, C.blue, [...lane(src.sda, bot + 24, 596), { x: 596, y: pinY + 10 }, { x: o.pins.SDA.x, y: pinY + 10 }]));
  wires.push(ff(src.scl, o.pins.SCL, C.purple, [...lane(src.scl, bot + 16, 606), { x: 606, y: pinY + 18 }, { x: o.pins.SCL.x, y: pinY + 18 }]));
  wires.push(go(src.ds, C.yellow, { hole: sr.holes.DS, via: [...lane(src.ds, bot + 8, 616), { x: 616, y: dep(2) }, { x: sr.holes.DS.x, y: dep(2) }] }));
  const vHole = bb.rail("bottom", "+", 28);
  const vY = vHole.y + 8;
  const vVia = src.v.fromTop ? src.v.pre : [...(src.v.pre ?? []), ...lane(src.v, bot + 4, 628)];
  wires.push(mfWire(src.v.pin, vHole, C.red, [...vVia, { x: 628, y: vY }, { x: vHole.x, y: vY }], "orth"));
  // OLED 전원: 위 + · − 줄 28번 열
  const tP = bb.rail("top", "+", 28), tM = bb.rail("top", "-", 28);
  const jy = tP.y - 8;
  wires.push(mfWire(o.pins.VCC, tP, C.red, [{ x: o.pins.VCC.x, y: jy - 4 }, { x: tP.x, y: jy - 4 }], "orth"));
  wires.push(mfWire(o.pins.GND, tM, C.black, [{ x: o.pins.GND.x, y: jy }, { x: tM.x - 8, y: jy }, { x: tM.x - 8, y: tM.y }], "orth"));
  return { parts: [o.svg, bb.svg, ...sr.svg], wires, sr, bottom: dep(2) };
}

const lowerRows = (sr, w) => [
  { colors: [C.blue, C.purple], part: `${w.SDA} · ${w.SCL}`, to: "OLED SDA · SCL (오른쪽 바깥 길, 핀 밑에서)" },
  { colors: [C.red, C.black], part: "OLED VCC · GND", to: "아래 판 위 + · − 줄 28번 열" },
  { color: C.yellow, part: `${w.DS} → 칩 DS`, to: `${sr.cols.DS}번 줄 (오른쪽 바깥 길, 판 밑에서)` },
  { color: C.green, part: `${w.SHCP} → 칩 SHCP`, to: `${sr.cols.SHCP}번 줄 (왼쪽 바깥 길, 판 밑에서)` },
  { color: C.blue, part: `${w.STCP} → 칩 STCP`, to: `${sr.cols.STCP}번 줄 (왼쪽 바깥 길, 판 밑에서)` },
  { color: C.red, part: `${w.V} → 아래 판 아래 + 줄`, to: "28번 열 (위 + 줄과는 오른쪽 점퍼)" },
  { color: C.black, part: `${w.G} → 아래 판 아래 − 줄`, to: "2번 열 (위 − 줄과는 왼쪽 점퍼)" },
  { color: C.orange, part: "칩 Q0~Q7 → LED 8개", to: "LED 마다 220Ω, 짧은 다리 쪽 − 줄" },
];

/* ───── 기본 보드(DevKit 38핀) ───── */
function devkit() {
  const bb = breadboard({ x: 72, y: 30 });
  const b = makeDevkit({ x: 60, y: bb.y + bb.h + 30 });
  const c = topCircuits(bb, { k1: 5, k2: 9, k3: 13, k4: 17, buz: 21 });
  const p = { k1: b.gpio(13), k2: b.gpio(14), k3: b.gpio(27), k4: b.gpio(26), buz: b.gpio(25), gnd: b.power("GND", 0) };
  const top = p.k1.y;
  const wires = [
    mfWire(p.k1, c.k1.signalHole, K.k1, [{ x: p.k1.x, y: top - 14 }, { x: c.k1.signalHole.x, y: top - 14 }], "orth"),
    mfWire(p.k2, c.k2.signalHole, K.k2),
    up(p.k3, c.k3.signalHole, K.k3, top - 26),
    up(p.k4, c.k4.signalHole, K.k4, top - 18),
    up(p.buz, c.bz.signalHole, K.buz, top - 10),
    mfWire(p.gnd, bb.rail("bottom", "-", railCol(bb.nearestCol(p.gnd.x, true))), C.black),
    ...c.jumpers,
  ];
  const used = [p.k1, p.k2, p.k3, p.k4, p.buz, p.gnd];
  const parts = [bb.svg, ...c.svg];
  const bot = b.bounds.y + b.bounds.h;
  const v33 = b.power("3V3"), g = b.power("GND", 1);
  const L = lowerHalf(bot, {
    stcp: { pin: b.gpio(2) }, shcp: { pin: b.gpio(5) }, gnd: { pin: g },
    sda: { pin: b.gpio(21) }, scl: { pin: b.gpio(22) }, ds: { pin: b.gpio(23) },
    v: { pin: v33, fromTop: true, pre: [{ x: v33.x, y: top - 6 }, { x: 628, y: top - 6 }] },
  });
  parts.push(...L.parts);
  wires.push(...L.wires);
  used.push(b.gpio(2), b.gpio(5), g, b.gpio(21), b.gpio(22), b.gpio(23), v33);
  const rows = [
    ...topRows(p, c, `${p.gnd.label}(위 줄) → 위 판 아래 − 줄`),
    ...lowerRows(L.sr, { SDA: "D21", SCL: "D22", DS: "D23", SHCP: "D5", STCP: "D2", V: "3V3(위 줄 끝)", G: "GND (아래 줄)" }),
  ];
  const table = connectionTable(L.bottom + 30, TITLE, rows, "devkit");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit), 점퍼 3.3V ───── */
function expansion() {
  const bb = breadboard({ x: 92, y: 30 });
  const b = makeExpansion({ x: 22, y: bb.y + bb.h + 56, jumper: "3V3" });
  const c = topCircuits(bb, { k1: 10, k2: 14, k3: 18, k4: 22, buz: 26 });
  const p = { k1: b.gpio(13), k2: b.gpio(14), k3: b.gpio(27), k4: b.gpio(26), buz: b.gpio(25) };
  const top = p.k1.y;
  const g12 = { ...b.triple(12).G };
  const wires = [
    up(p.k1, c.k1.signalHole, K.k1, b.bounds.y - 12),
    up(p.k2, c.k2.signalHole, K.k2, b.bounds.y - 12),
    up(p.k3, c.k3.signalHole, K.k3, b.bounds.y - 36),
    up(p.k4, c.k4.signalHole, K.k4, b.bounds.y - 28),
    up(p.buz, c.bz.signalHole, K.buz, b.bounds.y - 20),
    // 위 판 GND: P12 칸 G 핀 → 왼쪽 틈(P13 · P12 사이)으로 올라가 위 판 아래 − 줄 (P13 선은 왼쪽, P14 선은 틈 오른쪽에서 꺾여 엇갈리지 않는다)
    mfWire(g12, bb.rail("bottom", "-", railCol(bb.nearestCol(g12.x - 9.9, true))), C.black, [{ x: g12.x - 9.9, y: g12.y }, { x: g12.x - 9.9, y: bb.y + bb.h - 4 }, { x: bb.rail("bottom", "-", railCol(bb.nearestCol(g12.x - 9.9, true))).x, y: bb.y + bb.h - 4 }], "orth"),
    ...c.jumpers,
  ];
  const used = [p.k1, p.k2, p.k3, p.k4, p.buz, g12];
  const parts = [bb.svg, ...c.svg];
  const bot = b.bounds.y + 314;
  const s2 = b.triple(2), s5 = b.triple(5), s21 = b.triple(21), s22 = b.triple(22), s23 = b.triple(23), s19 = b.triple(19);
  const L = lowerHalf(bot, {
    stcp: { pin: s2.S }, shcp: { pin: s5.S },
    gnd: { pin: s19.G, pre: [{ x: s19.G.x + 9.9, y: s19.G.y }] },
    sda: { pin: s21.S }, scl: { pin: s22.S }, ds: { pin: s23.S },
    v: { pin: s23.V, pre: [{ x: s23.V.x + 9.9, y: s23.V.y }] },
  });
  parts.push(...L.parts);
  wires.push(...L.wires);
  used.push(s2.S, s5.S, s19.G, s21.S, s22.S, s23.S, s23.V);
  const rows = [
    ...topRows({ k1: { label: "P13 칸 S" }, k2: { label: "P14 칸 S" }, k3: { label: "P27 칸 S" }, k4: { label: "P26 칸 S" }, buz: { label: "P25 칸 S" } }, c, "P12 칸 G → 위 판 아래 − 줄"),
    ...lowerRows(L.sr, { SDA: "P21 칸 S", SCL: "P22 칸 S", DS: "P23 칸 S", SHCP: "P5 칸 S", STCP: "P2 칸 S", V: "P23 칸 V (점퍼 3.3V)", G: "P19 칸 G" }),
  ];
  const table = connectionTable(L.bottom + 30, TITLE, rows, b.legend);
  return { body: compose(b.draw(used, { note: false }), parts, wires, [table.svg]), height: table.bottom };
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
