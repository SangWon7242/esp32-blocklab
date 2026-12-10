// 융합 F14 "바이러스 폭탄 피하기" — OLED(I2C SCL 22 · SDA 21), 풀업 버튼 a(14) · b(27), (선택) 수동 부저 + → 25번
// (ESP32 Plus 에 io15 가 없어 부저를 15번에서 25번으로 옮김).
// 두 보드 모두 브레드보드를 보드 위에 두고 버튼 · 부저를 꽂는다(11장 · 12장과 같은 꼴, 버튼은 대각선 다리 → 위 − 줄).
// Plus: OLED 는 F-F 로 I2C 묶음 첫 줄에 바로 — 선은 위 G 줄과 ESP32 사이 빈 띠로(10장 자동문과 같은 길).
// DevKit: OLED 는 보드 아래에서 F-F 로 3V3 · GND(아래 줄) · D21 · D22 에 바로(10장 자동문과 같음).
// 확장 보드: 브레드보드는 보드 위, + − 줄 없이 버튼 대각선 다리 · 부저 − 를 가까운 G 핀에 바로(검정 G 는 모두 GND),
//   OLED 는 보드 왼쪽 아래에서 I2C 헤더(GND · VCC · D21 · D22)로 — 선은 UART 핀 사이 틈으로(10장 본보기와 같은 길).
//   맨 부품과 OLED 뿐이라 점퍼는 평소 자리(3.3V).
import { COLORS as C, compose, connectionTable, ffWire, mfWire, mmWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, button, buzzer, oled } from "../parts.mjs";
import { railCol, railLink } from "./11-button-touch.mjs";

/** 풀업 버튼(11장 buttonPullup 과 같고 이름표만 더함): 다리 (col,e)(col+2,e)(col,f)(col+2,f), 신호 (col, j), 대각선 (col+2, a) → 위 − 줄 */
function namedButton(bb, col, label) {
  const btn = button(bb, col);
  const at = bb.hole(col + 1, "i");
  const tag = `<text x="${at.x}" y="${at.y}" text-anchor="middle" dominant-baseline="central" font-size="15" font-weight="700" fill="#343a40" stroke="#f1f3f5" stroke-width="4" paint-order="stroke">${label}</text>`;
  bb.tint(col, "bottom");
  bb.tint(col + 2, "top");
  const jumper = mmWire(bb.hole(col + 2, "a"), bb.rail("top", "-", railCol(col + 2)), C.black);
  return { svg: [btn.svg, tag], jumper, signalHole: bb.hole(col, "j"), cols: { sig: col, gnd: col + 2 } };
}

/** 수동 부저: + 다리 (p, f), − 다리 (p+3, f). 신호는 (p, j), − 쪽 (p+3, j) → 아래 − 줄 (12장과 같은 꼴) */
function buzzerCircuit(bb, p) {
  [p, p + 3].forEach((c) => bb.tint(c, "bottom"));
  const svg = buzzer(bb.hole(p, "f"), bb.hole(p + 3, "f")).svg;
  const at = { x: (bb.hole(p, "c").x + bb.hole(p + 3, "c").x) / 2, y: bb.hole(p, "c").y };
  const tag = `<text x="${at.x}" y="${at.y}" text-anchor="middle" dominant-baseline="central" font-size="13" font-weight="700" fill="#343a40" stroke="#f1f3f5" stroke-width="4" paint-order="stroke">(선택) 수동 부저</text>`;
  const jumper = mmWire(bb.hole(p + 3, "j"), bb.rail("bottom", "-", railCol(p + 3)), C.black);
  return { svg: [svg, tag], jumper, signalHole: bb.hole(p, "j"), cols: { plus: p, minus: p + 3 } };
}

/** 브레드보드 위 회로(두 보드 같은 꼴, 열 번호만 다름) */
function circuits(bb, { a, b: bc, buz }) {
  const btnA = namedButton(bb, a, "a"), btnB = namedButton(bb, bc, "b"), bz = buzzerCircuit(bb, buz);
  return { btnA, btnB, bz, svg: [...btnA.svg, ...btnB.svg, ...bz.svg], jumpers: [btnA.jumper, btnB.jumper, bz.jumper, railLink(bb)] };
}

function rowsFor(p, c, { a, b, buz }) {
  return [
    { color: C.green, part: `${a.label} 핀`, to: `${c.btnA.cols.sig}번 줄 (버튼 a 한쪽 다리)` },
    { color: C.yellow, part: `${b.label} 핀`, to: `${c.btnB.cols.sig}번 줄 (버튼 b 한쪽 다리)` },
    { color: C.black, part: `버튼 대각선 다리 ${c.btnA.cols.gnd} · ${c.btnB.cols.gnd}번 줄`, to: "위 − 줄" },
    { color: C.orange, part: `(선택) ${buz.label} 핀`, to: `${c.bz.cols.plus}번 줄 수동 부저 + 다리 (− 다리 ${c.bz.cols.minus}번 줄 → 아래 − 줄)` },
    { color: C.black, part: `${p.gnd.label} 핀`, to: "아래 − 줄, 위 − 줄 ↔ 아래 − 줄 점퍼" },
  ];
}

/* ───── ESP32 Plus ───── */
function plus() {
  const bb = breadboard({ x: 72, y: 30, cols: 26, rails: { top: true, bottom: true } });
  const b = makePlus({ x: 60, y: bb.y + bb.h + 24 });
  const c = circuits(bb, { a: 13, b: 17, buz: 22 });
  const p = { a: b.gpio(14), b: b.gpio(27), buz: b.gpio(25), gnd: b.power("GND") };
  const wires = [
    mfWire(p.a, c.btnA.signalHole, C.green), mfWire(p.b, c.btnB.signalHole, C.yellow), mfWire(p.buz, c.bz.signalHole, C.orange),
    mfWire(p.gnd, bb.rail("bottom", "-", railCol(bb.nearestCol(p.gnd.x, true))), C.black),
    ...c.jumpers,
  ];
  const used = [p.a, p.b, p.buz, p.gnd];

  // OLED: 보드 오른쪽 아래, 핀이 위로. 선은 빈 띠를 지나 I2C 묶음 첫 줄로 (10장과 같은 길)
  const o = oled(514, b.bounds.y + 162, { titleAt: { x: 568, y: b.bounds.y + 290 } });
  const bus = b.i2c(0);
  const lane = { GND: b.lane.top + 3, VCC: b.lane.top + 8, SDA: b.lane.top + 13, SCL: b.lane.top + 18 };
  const via = (k) => [{ x: o.pins[k].x, y: lane[k] }, { x: bus[k].x, y: lane[k] }];
  wires.push(ffWire(o.pins.GND, bus.GND, C.black, via("GND"), "orth"), ffWire(o.pins.VCC, bus.VCC, C.red, via("VCC"), "orth"), ffWire(o.pins.SDA, bus.SDA, C.blue, via("SDA"), "orth"), ffWire(o.pins.SCL, bus.SCL, C.purple, via("SCL"), "orth"));
  used.push(bus.GND, bus.VCC, bus.SDA, bus.SCL);

  const rows = [
    { colors: [C.black, C.red], part: "OLED GND · VCC", to: "I2C GND · 5V (보드에 바로)" },
    { colors: [C.blue, C.purple], part: "OLED SDA · SCL", to: "I2C SDA · SCL (보드에 바로)" },
    ...rowsFor(p, c, p),
  ];
  const table = connectionTable(b.bounds.y + b.bounds.h + 20, "이렇게 꽂아요 — OLED 는 보드에 바로, 버튼 · 부저는 브레드보드에", rows, "plus");
  return { body: compose(b.draw(used), [bb.svg, ...c.svg, o.svg], wires, [table.svg]), height: table.bottom };
}

/* ───── 기본 보드(DevKit 38핀) ───── */
function devkit() {
  const bb = breadboard({ x: 72, y: 30, cols: 26, rails: { top: true, bottom: true } });
  const b = makeDevkit({ x: 95, y: bb.y + bb.h + 24 });
  const c = circuits(bb, { a: 7, b: 11, buz: 16 });
  const p = { a: b.gpio(14), b: b.gpio(27), buz: b.gpio(25), gnd: b.power("GND", 0) };
  const wires = [
    mfWire(p.a, c.btnA.signalHole, C.green), mfWire(p.b, c.btnB.signalHole, C.yellow), mfWire(p.buz, c.bz.signalHole, C.orange),
    mfWire(p.gnd, bb.rail("bottom", "-", railCol(bb.nearestCol(p.gnd.x, true))), C.black),
    ...c.jumpers,
  ];
  const used = [p.a, p.b, p.buz, p.gnd];

  // OLED: 보드 아래, 핀이 위로. VCC → 3V3, GND → 아래 줄 GND, SDA → D21, SCL → D22 (10장 자동문과 같음)
  const bot = b.bounds.y + b.bounds.h;
  const o = oled(10, bot + 74, { titleAt: { x: 64, y: bot + 202 } });
  const v33 = b.power("3V3"), gndBot = b.power("GND", 1), sda = b.gpio(21), scl = b.gpio(22);
  wires.push(ffWire(o.pins.VCC, v33, C.red, [{ x: o.pins.VCC.x, y: bot + 22 }, { x: v33.x, y: bot + 22 }], "orth"));
  wires.push(ffWire(o.pins.GND, gndBot, C.black, [{ x: o.pins.GND.x, y: bot + 14 }, { x: gndBot.x, y: bot + 14 }], "orth"));
  wires.push(ffWire(o.pins.SDA, sda, C.blue, [{ x: o.pins.SDA.x, y: bot + 46 }, { x: sda.x, y: bot + 46 }], "orth"));
  wires.push(ffWire(o.pins.SCL, scl, C.purple, [{ x: o.pins.SCL.x, y: bot + 54 }, { x: scl.x, y: bot + 54 }], "orth"));
  used.push(v33, gndBot, sda, scl);

  const rows = [
    { colors: [C.red, C.black], part: "OLED VCC · GND", to: "3V3 · GND (아래 줄에 바로)" },
    { colors: [C.blue, C.purple], part: "OLED SDA · SCL", to: "D21 · D22 (보드에 바로)" },
    ...rowsFor(p, c, p),
  ];
  const table = connectionTable(bot + 230, "이렇게 꽂아요 — OLED 는 보드에 바로, 버튼 · 부저는 브레드보드에", rows, "devkit");
  return { body: compose(b.draw(used), [bb.svg, ...c.svg, o.svg], wires, [table.svg]), height: table.bottom };
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit), 점퍼 3.3V ─────
 * 검정 G 핀이 모두 GND 라 − 줄 없이 GND 선을 가까운 G 핀에 바로 (11장과 같은 길).
 * 버튼은 대각선 다리 그대로: 신호는 아래 칸 j, GND 는 대각선 반대쪽 위 칸 a → 버튼 옆 열 사이 길로 내려와 G 핀.
 * 보드 칸 순서(P13 G · P14 · P27 · P26 G · P25 · P32 G)대로 놓아 선이 엇갈리지 않게 —
 * 버튼 a 는 GND 다리가 왼쪽 위(길도 왼쪽), 버튼 b 는 GND 다리가 오른쪽 위(길도 오른쪽).
 */
function expansion() {
  const bb = breadboard({ x: 92, y: 30, cols: 26, rails: { top: false, bottom: false } });
  const b = makeExpansion({ x: 22, y: bb.y + bb.h + 56, jumper: "3V3" });
  const top = b.bounds.y;
  const lane = (k) => top - 12 - k * 9;
  const X = (c) => bb.hole(c, "a").x;
  const tag = (col, label, size = 15) => {
    const at = bb.hole(col, "i");
    return `<text x="${at.x}" y="${at.y}" text-anchor="middle" dominant-baseline="central" font-size="${size}" font-weight="700" fill="#343a40" stroke="#f1f3f5" stroke-width="4" paint-order="stroke">${label}</text>`;
  };
  const parts = [];
  // 버튼 a: 다리 (10,e)(12,e)(10,f)(12,f). 신호 (12, j) ← P14, 대각선 (10, a) → 왼쪽 길(8 · 9번 열 사이)
  const A = { g: 10, s: 12 }, B = { s: 14, g: 16 }, Z = { p: 19, m: 21 };
  parts.push(button(bb, A.g).svg, tag(A.g + 1, "a"));
  bb.tint(A.s, "bottom"); bb.tint(A.g, "top");
  // 버튼 b: 다리 (14,e)(16,e)(14,f)(16,f). 신호 (14, j) ← P27, 대각선 (16, a) → 오른쪽 길(17 · 18번 열 사이)
  parts.push(button(bb, B.s).svg, tag(B.s + 1, "b"));
  bb.tint(B.s, "bottom"); bb.tint(B.g, "top");
  // (선택) 수동 부저: + (19, f) ← P25, − (21, f) → G 핀
  [Z.p, Z.m].forEach((c) => bb.tint(c, "bottom"));
  parts.push(buzzer(bb.hole(Z.p, "f"), bb.hole(Z.m, "f")).svg);
  {
    // 버튼 b 의 GND 길(17 · 18번 열 사이)을 비켜 부저 + 다리 줄부터 오른쪽으로
    const at = { x: X(Z.p) - 6, y: bb.hole(Z.p, "c").y };
    parts.push(`<text x="${at.x}" y="${at.y}" text-anchor="start" dominant-baseline="central" font-size="13" font-weight="700" fill="#343a40" stroke="#f1f3f5" stroke-width="4" paint-order="stroke">(선택) 수동 부저</text>`);
  }

  parts.unshift(bb.svg); // 옅은 칠(tint)이 들어간 뒤에 그린다
  const p = { a: b.gpio(14), b: b.gpio(27), buz: b.gpio(25) };
  const used = [p.a, p.b, p.buz];
  const H = (c) => bb.hole(c, "j");
  const go = (pin, hole, color, k) => mfWire(pin, hole, color, [{ x: pin.x, y: lane(k) }, { x: hole.x, y: lane(k) }], "orth");
  // 대각선 위 다리 줄 (c, a) → a · b 칸 사이로 옆 열 사이 길 ax 까지 → 내려와 보드 위 길 k 에서 G 핀으로
  const viaAlley = (g, hole, ax, k) => mfWire(g, hole, C.black, [{ x: g.x, y: lane(k) }, { x: ax, y: lane(k) }, { x: ax, y: hole.y + 8 }, { x: hole.x, y: hole.y + 8 }], "orth");
  const aHole = bb.hole(A.g, "a"), aX = X(A.g) - 24;
  const bHole = bb.hole(B.g, "a"), bX = X(B.g) + 24;
  // 5V 칸 G 는 고르지 않는다 (S 핀이 5V 라 헷갈리지 않게)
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

  // OLED: 보드 왼쪽 아래, 핀이 위로. I2C 헤더 안쪽 줄로 — 선은 바깥 줄(UART) 핀 사이 틈으로 올라가 옆에서 꽂는다
  const bus = b.i2c(0);
  const bot = top + b.bounds.h;
  const o = oled(110, bot + 30, { titleAt: { x: 98, y: bot + 86, anchor: "end" } });
  const lanes = { GND: bot + 4, VCC: bot - 4, SDA: bot - 20, SCL: bot - 12 };
  const color = { GND: C.black, VCC: C.red, SDA: C.blue, SCL: C.purple };
  for (const k of ["GND", "VCC", "SDA", "SCL"]) {
    const q = bus[k], from = o.pins[k], seam = q.x - 9.9;
    wires.push(ffWire(from, q, color[k], [{ x: from.x, y: lanes[k] }, { x: seam, y: lanes[k] }, { x: seam, y: q.y }], "orth"));
    used.push(q);
  }

  const rows = [
    { colors: [C.black, C.red], part: "OLED GND · VCC", to: "I2C 헤더 GND · VCC (보드에 바로)" },
    { colors: [C.blue, C.purple], part: "OLED SDA · SCL", to: "I2C 헤더 D21 · D22 (보드에 바로)" },
    { color: C.green, part: `${p.a.label} 칸 S`, to: `${A.s}번 줄 (버튼 a 한쪽 다리)` },
    { color: C.black, part: `버튼 a 대각선 다리 ${A.g}번 줄`, to: `위 줄 ${gA.label} 핀 (검정 G 는 모두 GND)` },
    { color: C.yellow, part: `${p.b.label} 칸 S`, to: `${B.s}번 줄 (버튼 b 한쪽 다리)` },
    { color: C.black, part: `버튼 b 대각선 다리 ${B.g}번 줄`, to: `위 줄 ${gB.label} 핀` },
    { color: C.orange, part: `(선택) ${p.buz.label} 칸 S`, to: `${Z.p}번 줄 수동 부저 + 다리` },
    { color: C.black, part: `(선택) 부저 − 다리 ${Z.m}번 줄`, to: `위 줄 ${gZ.label} 핀` },
  ];
  const table = connectionTable(o.pins.GND.y + 112 + 24, "이렇게 꽂아요 — OLED 는 보드에 바로, 버튼 · 부저는 브레드보드에", rows, b.legend);
  return { body: compose(b.draw(used), [...parts, o.svg], wires, [table.svg]), height: table.bottom };
}

const T = {
  plus: "바이러스 폭탄 피하기 배선도(ESP32 Plus 확장 보드): OLED 화면 GND · VCC · SDA · SCL 은 보드 I2C 묶음 첫 줄의 GND · 5V · SDA · SCL 에 F-F 듀폰선으로 바로. 브레드보드는 보드 위: 버튼 a 는 가운데 홈에 걸쳐 13 · 15번 줄, 보드 위쪽 io14 → 13번 줄, 대각선 다리 15번 줄 → 위 − 줄. 버튼 b 는 17 · 19번 줄, io27 → 17번 줄, 대각선 다리 19번 줄 → 위 − 줄. (선택) 수동 부저 + 다리 22번 줄 ← io25, − 다리 25번 줄 → 아래 − 줄. 보드 GND → 아래 − 줄, 위 − 줄과 아래 − 줄은 점퍼로 이어요",
  devkit: "기본 보드(ESP32 DevKit 38핀) 바이러스 폭탄 피하기 배선도: OLED 화면 VCC → 3V3, GND → GND(아래 줄), SDA → D21, SCL → D22 에 F-F 듀폰선으로 바로. 브레드보드는 보드 위: 버튼 a 는 가운데 홈에 걸쳐 7 · 9번 줄, D14 → 7번 줄, 대각선 다리 9번 줄 → 위 − 줄. 버튼 b 는 11 · 13번 줄, D27 → 11번 줄, 대각선 다리 13번 줄 → 위 − 줄. (선택) 수동 부저 + 다리 16번 줄 ← D25, − 다리 19번 줄 → 아래 − 줄. 보드 GND → 아래 − 줄, 위 − 줄과 아래 − 줄은 점퍼로 이어요",
  expansion: "확장 보드(ESP32 38핀 확장 보드 + DevKit) 바이러스 폭탄 피하기 배선도: JUMP 점퍼는 평소 자리(3.3V 쪽). OLED 화면 GND · VCC · SDA · SCL 은 보드 왼쪽 아래 I2C 헤더의 GND · VCC · D21 · D22 에 F-F 듀폰선으로 바로. 브레드보드는 보드 위, + − 줄 없이 GND 선을 가까운 G 핀에 바로(검정 G 핀은 모두 GND). 버튼 a 는 가운데 홈에 걸쳐 10 · 12번 줄, 위 줄 P14 칸 S 핀 → 12번 줄, 대각선 다리 10번 줄(a 칸) → 버튼 왼쪽으로 내려와 위 줄 P13 칸 G 핀. 버튼 b 는 14 · 16번 줄, P27 칸 S 핀 → 14번 줄, 대각선 다리 16번 줄(a 칸) → 버튼 오른쪽으로 내려와 위 줄 P26 칸 G 핀. (선택) 수동 부저 + 다리 19번 줄 ← P25 칸 S 핀, − 다리 21번 줄 → 위 줄 P32 칸 G 핀",
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wbg", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wbgk", T.devkit, r.body, r.height); },
    expansion: () => { const r = expansion(); return svgDoc("wbgx", T.expansion, r.body, r.height); },
  },
};
