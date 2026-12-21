// 융합 F18 "비밀 금고" — RFID(I2C SCL 18 · SDA 19, OLED 와 따로), OLED(SCL 22 · SDA 21), 서보 4(잠금쇠),
// 풀업 버튼 1 · 2 · 3(14 · 27 · 26), 수동 부저 + → 25번.
// 버튼 · 부저는 41장(폭탄 피하기)처럼 보드 위 브레드보드에 꽂는다(버튼 대각선 다리 → 위 − 줄, 부저 − → 아래 − 줄).
// RFID 는 21 · 22 를 OLED 와 함께 쓰면 OLED 가 안 잡혀서(선생님 실물 확인) 18(SCL) · 19(SDA) 로 따로 뺀다.
// Plus: RFID 네 선은 위 한 줄 5V · GND · io18 · io19(나란한 네 칸)에 — 보드 왼쪽 바깥 길로 올라간다. OLED 는 I2C 묶음 첫 줄(41장 길),
//   서보 플러그는 ANALOG io4 줄(9장 자리), 브레드보드 − 줄은 DIGITAL 묶음 io17 칸 G 핀에서(6장과 같음).
// DevKit: 보드 아래 + − 줄 띠(3V3 · GND)를 OLED 와 RFID 가 나눠 쓰고, SDA · SCL 은 아래 줄 D21 · D22 · D19 · D18 에 바로.
//   서보 빨강은 VIN(보드 왼쪽 바깥 길), 갈색은 띠 − 줄, 주황은 D4.
// 확장 보드(서보가 V 줄 5V 를 쓰니 점퍼 5V): OLED 는 I2C 헤더, 서보 플러그는 아래 줄 P4 칸, RFID 는 아래 줄 P18 칸 G · S(GND · SCL) ·
//   P19 칸 V · S(VCC · SDA). 버튼 · 부저 GND 는 위 줄 가까운 G 핀.
import { COLORS as C, compose, connectionTable, ffWire, mfWire, mmWire, svgDoc, wire } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { columnServo, makeExpansion } from "../boards/expansion.mjs";
import { breadboard, button, buzzer, oled, rfid, servo, servoWithPlug } from "../parts.mjs";
import { railCol, railLink } from "./11-button-touch.mjs";
import { columnRun } from "./15-temp-humidity.mjs";

const TITLE = "이렇게 꽂아요 — 모듈은 보드에 바로, 버튼 · 부저는 브레드보드에";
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

function circuits(bb, { b1, b2, b3, buz }) {
  const k1 = namedButton(bb, b1, "1"), k2 = namedButton(bb, b2, "2"), k3 = namedButton(bb, b3, "3"), bz = buzzerCircuit(bb, buz);
  return { k1, k2, k3, bz, svg: [...k1.svg, ...k2.svg, ...k3.svg, ...bz.svg], jumpers: [k1.jumper, k2.jumper, k3.jumper, bz.jumper, railLink(bb)] };
}

function bbRows(p, c, gndPart) {
  return [
    { color: C.green, part: `${p.k1.label} 핀`, to: `${c.k1.cols.sig}번 줄 (1번 버튼 한쪽 다리)` },
    { color: C.yellow, part: `${p.k2.label} 핀`, to: `${c.k2.cols.sig}번 줄 (2번 버튼 한쪽 다리)` },
    { color: C.teal ?? C.blue, part: `${p.k3.label} 핀`, to: `${c.k3.cols.sig}번 줄 (3번 버튼 한쪽 다리)` },
    { color: C.black, part: `버튼 대각선 다리 ${c.k1.cols.gnd} · ${c.k2.cols.gnd} · ${c.k3.cols.gnd}번 줄`, to: "위 − 줄" },
    { color: C.orange, part: `${p.buz.label} 핀`, to: `${c.bz.cols.plus}번 줄 수동 부저 + 다리 (− 다리 ${c.bz.cols.minus}번 줄 → 아래 − 줄)` },
    { color: C.black, part: gndPart, to: "아래 − 줄, 위 − 줄 ↔ 아래 − 줄 점퍼" },
  ];
}

/** 버튼 · 부저 신호선: 왼쪽으로 가는 선은 왼쪽 핀일수록 보드에 가까운 길(엇갈리지 않게) */
function signalWire(pin, hole, color, laneY) {
  return mfWire(pin, hole, color, [{ x: pin.x, y: laneY }, { x: hole.x, y: laneY }], "orth");
}

const K3 = C.teal ?? "#0c8599";

/* ───── ESP32 Plus ───── */
function plus() {
  const bb = breadboard({ x: 72, y: 30, cols: 26, rails: { top: true, bottom: true } });
  const bbBottom = bb.y + bb.h;
  const b = makePlus({ x: 100, y: bbBottom + 24 });
  const c = circuits(bb, { b1: 13, b2: 17, b3: 26, buz: 21 });
  const p = { k1: b.gpio(14), k2: b.gpio(27), k3: b.gpio(26), buz: b.gpio(25), gnd: { ...b.pin("io17:G"), label: "io17 칸 G" } };
  const top = p.k1.y; // 위 한 줄 핀 높이
  const wires = [
    signalWire(p.k1, c.k1.signalHole, C.green, top - 12),
    signalWire(p.k2, c.k2.signalHole, C.yellow, top - 20),
    signalWire(p.buz, c.bz.signalHole, C.orange, top - 28),
    signalWire(p.k3, c.k3.signalHole, K3, top - 28),
    mfWire(p.gnd, bb.rail("bottom", "-", railCol(bb.nearestCol(p.gnd.x, true))), C.black),
    ...c.jumpers,
  ];
  const used = [p.k1, p.k2, p.k3, p.buz, p.gnd];
  const parts = [bb.svg, ...c.svg];

  // OLED: 보드 오른쪽 아래, 핀이 위로. 선은 빈 띠를 지나 I2C 묶음 첫 줄로 (41장과 같은 길)
  const o = oled(530, b.bounds.y + 162, { titleAt: { x: 584, y: b.bounds.y + 290 } });
  parts.push(o.svg);
  const bus = b.i2c(0);
  const lane = { GND: b.lane.top + 3, VCC: b.lane.top + 8, SDA: b.lane.top + 13, SCL: b.lane.top + 18 };
  const via = (k) => [{ x: o.pins[k].x, y: lane[k] }, { x: bus[k].x, y: lane[k] }];
  wires.push(ffWire(o.pins.GND, bus.GND, C.black, via("GND"), "orth"), ffWire(o.pins.VCC, bus.VCC, C.red, via("VCC"), "orth"), ffWire(o.pins.SDA, bus.SDA, C.blue, via("SDA"), "orth"), ffWire(o.pins.SCL, bus.SCL, C.purple, via("SCL"), "orth"));
  used.push(bus.GND, bus.VCC, bus.SDA, bus.SCL);

  // 서보: 플러그를 ANALOG io4 줄에 그대로 (9장과 같은 자리)
  const sv = b.triple(4);
  parts.push(servo(28, sv.S.y - 22, [sv.G, sv.V, sv.S], { titleAt: { x: 60, y: sv.S.y + 42 } }).svg);
  used.push(sv.G, sv.V, sv.S);

  // RFID: 보드 아래 왼쪽, 핀이 아래로. 네 선은 아래로 나와 왼쪽 바깥 길(x 4~19)로 올라가
  // 브레드보드와 보드 사이 길에서 위 한 줄 5V · GND · io18 · io19 로 내려온다
  const r = rfid(34, b.bounds.y + b.bounds.h + 4, { side: "bottom", titleAt: { x: 178, y: b.bounds.y + b.bounds.h + 60, anchor: "start" } });
  parts.push(r.svg);
  const T = { VCC: b.pin("top:5V"), GND: b.pin("top:GND"), SCL: b.gpio(18), SDA: b.gpio(19) };
  const P = r.pins;
  const outX = { SDA: 4, SCL: 9.5, GND: 15, VCC: 20.5 }; // 바깥 → 안
  const topY = { SDA: bbBottom + 6, SCL: bbBottom + 12, GND: bbBottom + 18, VCC: bbBottom + 24 };
  const bottomY = (k) => P.GND.y + 10 + { SCL: 0, SDA: 7, VCC: 14, GND: 21 }[k];
  const color = { GND: C.black, VCC: C.red, SDA: C.blue, SCL: C.purple };
  for (const k of ["GND", "VCC", "SDA", "SCL"]) {
    wires.push(ffWire(P[k], T[k], color[k], [{ x: P[k].x, y: bottomY(k) }, { x: outX[k], y: bottomY(k) }, { x: outX[k], y: topY[k] }, { x: T[k].x, y: topY[k] }], "orth"));
    used.push(T[k]);
  }

  const rows = [
    { colors: [C.black, C.red], part: "RFID GND · VCC", to: "위 한 줄 GND · 5V (보드 왼쪽 바깥 길로)" },
    { colors: [C.purple, C.blue], part: "RFID SCL · SDA", to: "위 한 줄 io18 · io19 (OLED 와 따로)" },
    { colors: [C.black, C.red], part: "OLED GND · VCC", to: "I2C GND · 5V" },
    { colors: [C.blue, C.purple], part: "OLED SDA · SCL", to: "I2C SDA · SCL (21 · 22번)" },
    { colors: [C.brown, C.red, C.orange], part: "서보 플러그", to: "ANALOG io4 줄 G · V · S" },
    ...bbRows(p, c, "io17 칸 G 핀 (DIGITAL 묶음 G 줄)"),
  ];
  const table = connectionTable(P.GND.y + 46, TITLE, rows, "plus");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 기본 보드(DevKit 38핀) ───── */
function devkit() {
  const bb = breadboard({ x: 72, y: 30, cols: 26, rails: { top: true, bottom: true } });
  const b = makeDevkit({ x: 95, y: bb.y + bb.h + 30 });
  const c = circuits(bb, { b1: 7, b2: 11, b3: 15, buz: 20 });
  const p = { k1: b.gpio(14), k2: b.gpio(27), k3: b.gpio(26), buz: b.gpio(25), gnd: b.power("GND", 0) };
  const top = p.k1.y;
  const wires = [
    signalWire(p.k1, c.k1.signalHole, C.green, top - 10),
    signalWire(p.k2, c.k2.signalHole, C.yellow, top - 18),
    signalWire(p.k3, c.k3.signalHole, K3, top - 18),
    signalWire(p.buz, c.bz.signalHole, C.orange, top - 10),
    mfWire(p.gnd, bb.rail("bottom", "-", railCol(bb.nearestCol(p.gnd.x, true))), C.black),
    ...c.jumpers,
  ];
  const used = [p.k1, p.k2, p.k3, p.buz, p.gnd];
  const parts = [bb.svg, ...c.svg];

  // 보드 아래 + − 줄 띠(3V3 · GND): OLED 와 RFID 가 나눠 쓴다
  const bot = b.bounds.y + b.bounds.h;
  const strip = breadboard({ x: 72, y: bot + 34, cols: 30, railsOnly: true });
  parts.push(strip.svg);
  const rail = (s, col) => strip.rail("top", s, col);
  const plusY = rail("+", 1).y, minusY = rail("-", 1).y, jogY = plusY - 12;
  const v33 = b.power("3V3"), gB = b.power("GND", 1), vin = b.power("5V");
  // 3V3(위 줄 오른쪽 끝) → 보드 오른쪽 바깥 길로 띠 + 줄 오른쪽 끝
  const pR = rail("+", 30);
  wires.push(mfWire(v33, pR, C.red, [{ x: v33.x, y: b.bounds.y - 10 }, { x: 628, y: b.bounds.y - 10 }, { x: 628, y: jogY }, { x: pR.x, y: jogY }], "orth"));
  // 아래 줄 GND → 띠 − 줄 (+ 줄 구멍 사이로 내려와 옆 구멍에)
  const mG = rail("-", bb.nearestCol(gB.x, true));
  wires.push(mfWire(gB, mG, C.black, [{ x: gB.x, y: jogY }, { x: mG.x - 8, y: jogY }, { x: mG.x - 8, y: minusY }], "orth"));
  used.push(v33, gB);

  // 모듈은 띠 아래, 핀이 위로. VCC · GND 는 띠로, SDA · SCL 은 띠를 지나 아래 줄 핀으로
  const modY = strip.y + strip.h + 44;
  const r = rfid(262, modY);
  const o = oled(452, modY);
  parts.push(r.svg, o.svg);
  const below = (pin) => pin.y - 10; // 모듈 핀 바로 위 꺾는 높이
  const fromBelowPlus = (pin, col, color) => { const h = rail("+", col); return mfWire(h, pin, color, [{ x: h.x, y: below(pin) }, { x: pin.x, y: below(pin) }], "orth"); };
  const fromBelowMinus = (pin, col, color) => { const h = rail("-", col); return mfWire(h, pin, color, [{ x: h.x, y: below(pin) - 6 }, { x: pin.x, y: below(pin) - 6 }], "orth"); };
  const rC = (x) => strip.nearestCol ? strip.nearestCol(x, true) : 1;
  wires.push(fromBelowMinus(r.pins.GND, rC(r.pins.GND.x - 24), C.black), fromBelowPlus(r.pins.VCC, rC(r.pins.VCC.x - 24), C.red));
  wires.push(fromBelowMinus(o.pins.GND, rC(o.pins.GND.x - 24), C.black), fromBelowPlus(o.pins.VCC, rC(o.pins.VCC.x - 24), C.red));
  // SDA · SCL: 띠의 구멍 없는 틈을 지나 위로
  const d18 = b.gpio(18), d19 = b.gpio(19), d21 = b.gpio(21), d22 = b.gpio(22);
  const up = (pin, dst, color, lane) => ffWire(pin, dst, color, [{ x: pin.x, y: lane }, { x: dst.x, y: lane }], "orth");
  wires.push(up(r.pins.SCL, d18, C.purple, bot + 12), up(r.pins.SDA, d19, C.blue, bot + 22));
  wires.push(up(o.pins.SDA, d21, C.blue, bot + 12), up(o.pins.SCL, d22, C.purple, bot + 22));
  used.push(d18, d19, d21, d22);

  // 서보: 왼쪽 아래. 주황 → D4, 갈색 → 띠 − 줄, 빨강 → 보드 왼쪽 바깥 길로 VIN
  const s = servoWithPlug(14, modY + 4, { titleAt: { x: 48, y: modY + 70 } });
  parts.push(s.svg);
  const d4 = b.gpio(4);
  wires.push(mfWire(d4, s.pins.S, C.yellow, [{ x: d4.x, y: s.pins.S.y }], "orth"));
  const mS = rail("-", 3);
  wires.push(mfWire(mS, s.pins.G, C.black, [{ x: mS.x, y: s.pins.G.y }], "orth"));
  const outer = 8;
  wires.push(mfWire(vin, s.pins.V, C.red, [{ x: vin.x, y: b.bounds.y - 10 }, { x: outer, y: b.bounds.y - 10 }, { x: outer, y: modY - 16 }, { x: s.pins.V.x + 20, y: modY - 16 }, { x: s.pins.V.x + 20, y: s.pins.V.y }], "orth"));
  used.push(d4, vin);

  const rows = [
    { colors: [C.red, C.black], part: "3V3 · 아래 줄 GND", to: "띠 + 줄 · − 줄" },
    { colors: [C.red, C.black], part: "RFID · OLED VCC · GND", to: "띠 + 줄 · − 줄" },
    { colors: [C.purple, C.blue], part: "RFID SCL · SDA", to: "D18 · D19 (OLED 와 따로)" },
    { colors: [C.blue, C.purple], part: "OLED SDA · SCL", to: "D21 · D22" },
    { color: C.yellow, part: "서보 주황(신호)", to: "D4" },
    { colors: [C.red, C.black], part: "서보 빨강 · 갈색", to: "VIN(보드 왼쪽 바깥 길) · 띠 − 줄" },
    ...bbRows(p, c, `${p.gnd.label} 핀 (위 줄)`),
  ];
  const table = connectionTable(modY + 140, TITLE, rows, "devkit");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit), 서보 때문에 점퍼 5V ───── */
function expansion() {
  const bb = breadboard({ x: 92, y: 30, cols: 26, rails: { top: false, bottom: false } });
  const b = makeExpansion({ x: 22, y: bb.y + bb.h + 56, jumper: "5V" });
  const top = b.bounds.y;
  const lane = (k) => top - 12 - k * 9;
  const X = (c) => bb.hole(c, "a").x;
  const parts = [];
  const A = { g: 10, s: 12 }, B = { s: 14, g: 16 }, D = { s: 19, g: 21 }, Z = { p: 24, m: 26 };
  parts.push(button(bb, A.g).svg, label(bb.hole(A.g + 1, "i"), "1"));
  bb.tint(A.s, "bottom"); bb.tint(A.g, "top");
  parts.push(button(bb, B.s).svg, label(bb.hole(B.s + 1, "i"), "2"));
  bb.tint(B.s, "bottom"); bb.tint(B.g, "top");
  parts.push(button(bb, D.s).svg, label(bb.hole(D.s + 1, "i"), "3"));
  bb.tint(D.s, "bottom"); bb.tint(D.g, "top");
  [Z.p, Z.m].forEach((c) => bb.tint(c, "bottom"));
  parts.push(buzzer(bb.hole(Z.p, "f"), bb.hole(Z.m, "f")).svg);
  parts.push(label({ x: X(Z.p) - 6, y: bb.hole(Z.p, "c").y }, "수동 부저", 13, "start"));
  parts.unshift(bb.svg);

  const p = { k1: b.gpio(14), k2: b.gpio(27), k3: b.gpio(26), buz: b.gpio(25) };
  const used = [p.k1, p.k2, p.k3, p.buz];
  const H = (c) => bb.hole(c, "j");
  const go = (pin, hole, color, k) => mfWire(pin, hole, color, [{ x: pin.x, y: lane(k) }, { x: hole.x, y: lane(k) }], "orth");
  const viaAlley = (g, hole, ax, k) => mfWire(g, hole, C.black, [{ x: g.x, y: lane(k) }, { x: ax, y: lane(k) }, { x: ax, y: hole.y + 8 }, { x: hole.x, y: hole.y + 8 }], "orth");
  const aHole = bb.hole(A.g, "a"), aX = X(A.g) - 24;
  const bHole = bb.hole(B.g, "a"), bX = X(B.g) + 24;
  const dHole = bb.hole(D.g, "a"), dX = X(D.g) + 24;
  const gA = b.ground({ x: aX, y: aHole.y }, { side: "top", avoid: [...used, "top:5V:S"] });
  used.push(gA);
  const gB = b.ground({ x: bX, y: bHole.y }, { side: "top", avoid: used });
  used.push(gB);
  const gD = b.ground({ x: dX, y: dHole.y }, { side: "top", avoid: used });
  used.push(gD);
  const gZ = b.ground(H(Z.m), { side: "top", avoid: used });
  used.push(gZ);
  const wires = [
    viaAlley(gA, aHole, aX, 1), go(p.k1, H(A.s), C.green, 2), go(p.k2, H(B.s), C.yellow, 3),
    viaAlley(gB, bHole, bX, 1), go(p.k3, H(D.s), K3, 2), viaAlley(gD, dHole, dX, 1),
    go(p.buz, H(Z.p), C.orange, 3), mfWire(gZ, H(Z.m), C.black),
  ];

  // OLED: I2C 헤더 (41장과 같은 자리 · 같은 길)
  const bus = b.i2c(0);
  const bot = top + b.bounds.h;
  const o = oled(110, bot + 30, { titleAt: { x: 98, y: bot + 86, anchor: "end" } });
  parts.push(o.svg);
  const lanes = { GND: bot + 4, VCC: bot - 4, SDA: bot - 20, SCL: bot - 12 };
  const color = { GND: C.black, VCC: C.red, SDA: C.blue, SCL: C.purple };
  for (const k of ["GND", "VCC", "SDA", "SCL"]) {
    const q = bus[k], from = o.pins[k], seam = q.x - 9.9;
    wires.push(ffWire(from, q, color[k], [{ x: from.x, y: lanes[k] }, { x: seam, y: lanes[k] }, { x: seam, y: q.y }], "orth"));
    used.push(q);
  }

  // 서보: 아래 줄 P4 칸 기둥에 플러그 그대로
  const sv = b.triple(4);
  parts.push(columnServo(sv, { gap: 40 }).svg);
  used.push(sv.G, sv.V, sv.S);

  // RFID: P18 · P19 칸 아래, 핀이 위로. GND → P18 G, SCL → P18 S, VCC → P19 V, SDA → P19 S (칸 옆 틈으로)
  const s18 = b.triple(18), s19 = b.triple(19);
  const r = rfid(s18.S.x - 30, bot + 64, { titleAt: { x: s18.S.x + 108, y: bot + 160, anchor: "start" } });
  parts.push(r.svg);
  const R = r.pins;
  wires.push(
    columnRun(R.GND, s18.G, C.black, { lane: bot + 46, x: s18.S.x - 6 }),
    columnRun(R.SCL, s18.S, C.purple, { lane: bot + 22, x: s18.S.x }),
    columnRun(R.VCC, s19.V, C.red, { lane: bot + 38, x: s19.S.x + 6 }),
    columnRun(R.SDA, s19.S, C.blue, { lane: bot + 30, x: s19.S.x }),
  );
  used.push(s18.G, s18.S, s19.V, s19.S);

  const rows = [
    { colors: [C.black, C.red], part: "OLED GND · VCC", to: "I2C 헤더 GND · VCC" },
    { colors: [C.blue, C.purple], part: "OLED SDA · SCL", to: "I2C 헤더 D21 · D22" },
    { colors: [C.black, C.purple], part: "RFID GND · SCL", to: "아래 줄 P18 칸 G · S" },
    { colors: [C.red, C.blue], part: "RFID VCC · SDA", to: "아래 줄 P19 칸 V · S (V 는 점퍼 5V)" },
    { colors: [C.brown, C.red, C.orange], part: "서보 플러그", to: "아래 줄 P4 칸 G · V · S" },
    { color: C.green, part: `${p.k1.label} 칸 S`, to: `${A.s}번 줄 (1번 버튼 한쪽 다리)` },
    { color: C.yellow, part: `${p.k2.label} 칸 S`, to: `${B.s}번 줄 (2번 버튼 한쪽 다리)` },
    { color: K3, part: `${p.k3.label} 칸 S`, to: `${D.s}번 줄 (3번 버튼 한쪽 다리)` },
    { color: C.black, part: `버튼 대각선 다리 ${A.g} · ${B.g} · ${D.g}번 줄`, to: `위 줄 ${gA.label} · ${gB.label} · ${gD.label} 핀` },
    { color: C.orange, part: `${p.buz.label} 칸 S`, to: `${Z.p}번 줄 수동 부저 + 다리` },
    { color: C.black, part: `부저 − 다리 ${Z.m}번 줄`, to: `위 줄 ${gZ.label} 핀` },
  ];
  parts.push(`<text x="22" y="${bot + 180}" dominant-baseline="central" font-size="12" fill="currentColor" stroke="none">JUMP 점퍼를 5V 쪽으로 (V 줄 = 5V, 끝나면 3.3V 로)</text>`);
  const table = connectionTable(bot + 200, TITLE, rows, b.legend);
  return { body: compose(b.draw(used, { note: false }), parts, wires, [table.svg]), height: table.bottom };
}

const T = {
  plus: "비밀 금고 배선도(ESP32 Plus 확장 보드): RFID 모듈은 보드 아래 왼쪽, 네 선이 보드 왼쪽 바깥 길로 올라가 위 한 줄에 — GND → GND, VCC → 5V, SCL → io18, SDA → io19 (OLED 와 따로). OLED 화면 GND · VCC · SDA · SCL 은 보드 I2C 묶음 첫 줄의 GND · 5V · SDA · SCL 에. 서보 모터 플러그는 ANALOG 묶음 io4 줄에 갈색 G, 빨강 V, 주황 S 가 맞도록. 브레드보드는 보드 위: 1번 버튼은 가운데 홈에 걸쳐 13 · 15번 줄, io14 → 13번 줄. 2번 버튼은 17 · 19번 줄, io27 → 17번 줄. 수동 부저 + 다리 21번 줄 ← io25, − 다리 24번 줄 → 아래 − 줄. 3번 버튼은 26 · 28번 줄, io26 → 26번 줄. 버튼 대각선 다리 15 · 19 · 28번 줄 → 위 − 줄. DIGITAL 묶음 io17 칸 G 핀 → 아래 − 줄, 위 − 줄과 아래 − 줄은 점퍼로 이어요",
  devkit: "기본 보드(ESP32 DevKit 38핀) 비밀 금고 배선도: 보드 아래 + − 줄 띠 — 3V3 → + 줄(보드 오른쪽 바깥 길), 아래 줄 GND → − 줄. RFID 와 OLED 의 VCC · GND → 띠 + · − 줄. RFID SCL → D18, SDA → D19 (OLED 와 따로), OLED SDA → D21, SCL → D22. 서보 주황 → D4, 갈색 → 띠 − 줄, 빨강 → VIN(보드 왼쪽 바깥 길). 브레드보드는 보드 위: 1번 버튼은 가운데 홈에 걸쳐 7 · 9번 줄, D14 → 7번 줄. 2번 버튼은 11 · 13번 줄, D27 → 11번 줄. 3번 버튼은 15 · 17번 줄, D26 → 15번 줄. 버튼 대각선 다리 9 · 13 · 17번 줄 → 위 − 줄. 수동 부저 + 다리 20번 줄 ← D25, − 다리 23번 줄 → 아래 − 줄. 보드 위 줄 GND → 아래 − 줄, 위 − 줄과 아래 − 줄은 점퍼로 이어요",
  expansion: "확장 보드(ESP32 38핀 확장 보드 + DevKit) 비밀 금고 배선도: 서보가 V 줄 5V 를 쓰니 JUMP 점퍼를 5V 쪽으로. OLED 화면은 보드 왼쪽 아래 I2C 헤더의 GND · VCC · D21 · D22 에. 서보 모터 플러그는 아래 줄 P4 칸 G · V · S 에 그대로. RFID 모듈은 보드 아래: GND → P18 칸 G, SCL → P18 칸 S, VCC → P19 칸 V, SDA → P19 칸 S (OLED 와 따로). 브레드보드는 보드 위, + − 줄 없이 GND 선을 가까운 G 핀에 바로(검정 G 핀은 모두 GND). 1번 버튼은 가운데 홈에 걸쳐 10 · 12번 줄, P14 칸 S → 12번 줄. 2번 버튼은 14 · 16번 줄, P27 칸 S → 14번 줄. 3번 버튼은 19 · 21번 줄, P26 칸 S → 19번 줄. 버튼 대각선 다리 10 · 16 · 21번 줄 → 위 줄 G 핀. 수동 부저 + 다리 24번 줄 ← P25 칸 S, − 다리 26번 줄 → 위 줄 G 핀",
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wsf", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wsfk", T.devkit, r.body, r.height); },
    expansion: () => { const r = expansion(); return svgDoc("wsfx", T.expansion, r.body, r.height); },
  },
};
