// 센서 S24 "LED 막대 그래프" — 74HC595(DS 23 · SHCP 5 · STCP 2) + LED 8개(각 220Ω) + 가변저항 가운데 다리 → 35번.
// 칩 · LED · 저항 한 벌은 shift595-kit.mjs 의 shift595Bar (kit-demo.mjs 본보기와 같은 길), 가변저항은 아래 칸 오른쪽(28 · 29 · 30번 줄 f).
// 가변저항 양 끝은 아래 + 줄(3V3) · − 줄(GND) — 칩과 같은 3.3V 를 나눠 쓴다 (35번에 3.3V 를 넘지 않게).
// Plus: 3V3 · io35 가 모두 아래 줄. io35 는 보드 오른쪽 바깥으로 돌아 올라오고, 3V3 은 왼쪽 바깥으로 돌아 + 줄 왼쪽 끝에 (두 선이 엇갈리지 않게).
// DevKit: D35 · 3V3 은 위 줄 → 가변저항 · + 줄로 곧게. D23 · D5 · D2 는 아래 줄 → 보드 왼쪽 바깥으로 (본보기 그대로).
// 확장 보드: P35 칸 S → 가변저항 가운데 다리, 전원은 SVN 칸 V(점퍼 3.3V) · SVP 칸 G. 점퍼는 평소 자리(3.3V).
import { COLORS as C, compose, connectionTable, mfWire, mmWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, potentiometer } from "../parts.mjs";
import { SR_TOP_SPAN, shift595Bar, shift595Rows } from "./shift595-kit.mjs";
import { seamVia, seamX } from "./03-traffic-light.mjs";

const SIG = [
  { key: "DS", gpio: 23, color: C.yellow },
  { key: "SHCP", gpio: 5, color: C.green },
  { key: "STCP", gpio: 2, color: C.blue },
];
const TITLE = "이렇게 꽂아요 — LED 마다 220Ω 저항을 하나씩";

/** 브레드보드(보드 위) + 74HC595 한 벌 + 가변저항(아래 칸 L · L+1 · L+2 번 줄 f, 몸통은 아래로) */
function bar(L = 28) {
  const bb = breadboard({ x: 20, y: SR_TOP_SPAN + 8 });
  const sr = shift595Bar(bb, 2);
  [L, L + 1, L + 2].forEach((c) => bb.tint(c, "bottom"));
  const pot = potentiometer(bb.hole(L, "f"), bb.hole(L + 1, "f"), bb.hole(L + 2, "f"), { up: false, lift: 30 });
  // 가변저항 양 끝: L → − 줄, L+2 → + 줄 (점퍼), 가운데 L+1 은 j 칸에서 보드 35번으로
  const potJumpers = [
    mmWire(bb.hole(L, "j"), sr.rails.gnd(L), C.black),
    mmWire(bb.hole(L + 2, "j"), sr.rails.plus(L + 2), C.red),
  ];
  return { bb, sr, pot, potJumpers, mid: bb.hole(L + 1, "j"), L, bottom: bb.y + bb.h };
}

const potRows = (from, L) => [
  { color: C.purple, part: from, to: `${L + 1}번 줄 가변저항 가운데 다리` },
  { colors: [C.red, C.black], part: `가변저항 ${L + 2} · ${L}번 줄`, to: "아래 + 줄 · − 줄" },
];

/* ───── ESP32 Plus ───── */
function plus() {
  const { bb, sr, pot, potJumpers, mid, L, bottom } = bar();
  const b = makePlus({ x: 110, y: bottom + 70 });
  const wires = [], used = [];
  const lane = (k) => bottom + 14 + 10 * k;
  const ds = b.gpio(23), shcp = b.gpio(5), stcp = b.gpio(2);
  wires.push(mfWire(shcp, sr.holes.SHCP, C.green, [{ x: shcp.x, y: lane(3) }, { x: sr.holes.SHCP.x, y: lane(3) }], "orth"));
  wires.push(mfWire(ds, sr.holes.DS, C.yellow, [{ x: ds.x, y: lane(1) }, { x: sr.holes.DS.x, y: lane(1) }], "orth"));
  const under = b.bounds.y + b.bounds.h + 12, left = b.bounds.x - 14, right = b.bounds.x + b.bounds.w + 14;
  wires.push(mfWire(stcp, sr.holes.STCP, C.blue, [{ x: stcp.x, y: under }, { x: left, y: under }, { x: left, y: lane(2) }, { x: sr.holes.STCP.x, y: lane(2) }], "orth"));
  // 위 줄 GND → 아래 − 줄
  const gnd = b.power("GND", 0), gRail = sr.rails.gnd(bb.nearestCol(gnd.x, true));
  wires.push(mfWire(gnd, gRail, C.black, [{ x: gnd.x, y: lane(0) }, { x: gRail.x, y: lane(0) }], "orth"));
  // 아래 줄 3V3 → 더 아래 길 → 왼쪽 바깥(STCP 길보다 바깥) → 아래 + 줄 왼쪽 끝 (아래에서)
  const v33 = b.power("3V3"), pRail = sr.rails.plus(2), far = left - 12;
  wires.push(mfWire(v33, pRail, C.red, [{ x: v33.x, y: under + 20 }, { x: far, y: under + 20 }, { x: far, y: bottom + 6 }, { x: pRail.x, y: bottom + 6 }], "orth"));
  // 아래 줄 io35 → 보드 오른쪽 바깥 → 브레드보드 아래 → 가변저항 가운데 줄 (아래에서)
  const a35 = b.gpio(35, { at: "bottom" });
  wires.push(mfWire(a35, mid, C.purple, [{ x: a35.x, y: under + 6 }, { x: right, y: under + 6 }, { x: right, y: bottom + 6 }, { x: mid.x, y: bottom + 6 }], "orth"));
  used.push(ds, shcp, stcp, gnd, v33, a35);
  const rows = [
    ...shift595Rows(b, sr, (p) => p.label, { power: "3V3(아래 줄, 보드 왼쪽 바깥으로)", gnd: "GND(위 줄)" }),
    ...potRows("io35(아래 줄, 보드 오른쪽 바깥으로)", L),
  ];
  const table = connectionTable(under + 36, TITLE, rows, b.legend);
  return { body: compose(b.draw(used), [bb.svg, ...sr.svg, pot.svg], [...wires, ...sr.jumpers, ...potJumpers], [table.svg]), height: table.bottom };
}

/* ───── 기본 보드 DevKit (D23 · D5 · D2 는 아래 줄 → 보드 왼쪽 바깥, D35 · 3V3 · GND 는 위 줄 → 곧게) ───── */
function devkit() {
  const b0 = makeDevkit({ x: 150, y: 0 });
  const L = Math.round((b0.gpio(35).x - (20 + 27.8)) / 16); // D35 바로 위가 가운데 다리 (L+1)
  const { bb, sr, pot, potJumpers, mid, bottom } = bar(L);
  const b = makeDevkit({ x: 150, y: bottom + 60 });
  const wires = [], used = [];
  const lane = (k) => bottom + 12 + 10 * k;
  const under = (k) => b.bounds.y + b.bounds.h + 12 + 10 * k;
  const left = (k) => b.bounds.x - 16 - 12 * k;
  const plan = [["DS", 0, 2], ["SHCP", 1, 1], ["STCP", 2, 0]];
  for (const [key, k, ln] of plan) {
    const s = SIG.find((x) => x.key === key), p = b.gpio(s.gpio), h = sr.holes[key];
    wires.push(mfWire(p, h, s.color, [{ x: p.x, y: under(k) }, { x: left(k), y: under(k) }, { x: left(k), y: lane(ln) }, { x: h.x, y: lane(ln) }], "orth"));
    used.push(p);
  }
  const gnd = b.power("GND", 0), gRail = sr.rails.gnd(bb.nearestCol(gnd.x, true));
  wires.push(mfWire(gnd, gRail, C.black, [{ x: gnd.x, y: lane(4) }, { x: gRail.x, y: lane(4) }], "orth"));
  const v33 = b.power("3V3"), pRail = sr.rails.plus(bb.nearestCol(v33.x, true));
  wires.push(mfWire(v33, pRail, C.red, [{ x: v33.x, y: lane(4) }, { x: pRail.x, y: lane(4) }], "orth"));
  const d35 = b.gpio(35);
  wires.push(mfWire(d35, mid, C.purple, [{ x: d35.x, y: lane(4) }, { x: mid.x, y: lane(4) }], "orth"));
  used.push(gnd, v33, d35);
  const rows = [...shift595Rows(b, sr, (p) => p.label), ...potRows(d35.label, L)];
  const table = connectionTable(under(3) + 18, TITLE, rows, b.legend);
  return { body: compose(b.draw(used), [bb.svg, ...sr.svg, pot.svg], [...wires, ...sr.jumpers, ...potJumpers], [table.svg]), height: table.bottom };
}

/* ───── 확장 보드 (P23 · P5 · P2 는 아래 줄 → 칸 사이 틈으로 건너 올라온다, P35 는 위 줄, 점퍼 3.3V) ───── */
function expansion() {
  const bx = 22;
  const b0 = makeExpansion({ x: bx, y: 0, jumper: "3V3" });
  const L = Math.round((b0.gpio(35).x - (20 + 27.8)) / 16);
  const { bb, sr, pot, potJumpers, mid, bottom } = bar(L);
  const b = makeExpansion({ x: bx, y: bottom + 64, jumper: "3V3" });
  const wires = [], used = [];
  const Ly = (k) => bottom + 64 - 12 * k;
  const U = (k) => b.bounds.y + 314 + 8 * k;
  const plan = [["SHCP", 1, 2, 1], ["STCP", 2, 1, 2], ["DS", 11, 1, 3]];
  for (const [key, seam, under, lane] of plan) {
    const s = SIG.find((x) => x.key === key), p = b.gpio(s.gpio), h = sr.holes[key];
    wires.push(mfWire(p, h, s.color, seamVia(p, h, seamX(bx, seam), Ly(lane), U(under)), "orth"));
    used.push(p);
  }
  const v33 = b.triple(39).V, gnd = b.triple(36).G;
  const pRail = sr.rails.plus(L + 4 > 30 ? 30 : L + 4), gRail = sr.rails.gnd(30);
  wires.push(mfWire(v33, pRail, C.red, [{ x: v33.x, y: Ly(4) }, { x: pRail.x, y: Ly(4) }], "orth"));
  wires.push(mfWire(gnd, gRail, C.black, [{ x: gnd.x, y: Ly(5) }, { x: gRail.x, y: Ly(5) }], "orth"));
  const s35 = b.gpio(35);
  wires.push(mfWire(s35, mid, C.purple, [{ x: s35.x, y: Ly(3) }, { x: mid.x, y: Ly(3) }], "orth"));
  used.push(v33, gnd, s35);
  const rows = [
    ...shift595Rows(b, sr, (p) => `${p.label} 칸 S 핀`, { power: `${v33.label} 핀(3.3V)`, gnd: `${gnd.label} 핀` }),
    ...potRows(`${s35.label} 칸 S 핀`, L),
  ];
  const table = connectionTable(U(3) + 18, TITLE, rows, b.legend);
  return { body: compose(b.draw(used), [bb.svg, ...sr.svg, pot.svg], [...wires, ...sr.jumpers, ...potJumpers], [table.svg]), height: table.bottom };
}

const T = {
  plus: "LED 막대 그래프 배선도(ESP32 Plus 확장 보드): 브레드보드는 보드 위. 74HC595 칩 DS ← 위 줄 io23, SHCP ← 위 줄 io5, STCP ← ANALOG 묶음 io2 (보드 왼쪽 바깥으로). 칩 VCC · MR → 아래 + 줄, OE · GND → − 줄. 칩 Q0~Q7 → LED 8개, LED 마다 220Ω 저항. 가변저항 28 · 29 · 30번 줄: 가운데 29번 ← 아래 줄 io35 (보드 오른쪽 바깥으로), 28번 → − 줄, 30번 → + 줄. 아래 줄 3V3 → 보드 왼쪽 바깥으로 + 줄, 위 줄 GND → − 줄",
  devkit: "기본 보드(ESP32 DevKit 38핀) LED 막대 그래프 배선도: 브레드보드는 보드 위. 74HC595 칩 DS ← D23, SHCP ← D5, STCP ← D2 (아래 줄, 보드 왼쪽 바깥으로). 칩 VCC · MR → 아래 + 줄, OE · GND → − 줄. 칩 Q0~Q7 → LED 8개, LED 마다 220Ω 저항. 가변저항 가운데 다리 ← D35, 양 끝 → + 줄 · − 줄. 3V3 → + 줄, GND → − 줄",
  expansion: "확장 보드(ESP32 38핀 확장 보드 + DevKit) LED 막대 그래프 배선도: 브레드보드는 보드 위. 74HC595 칩 DS ← P23 칸 S, SHCP ← P5 칸 S, STCP ← P2 칸 S (아래 줄, 칸 사이 틈으로). 칩 VCC · MR → 아래 + 줄, OE · GND → − 줄. 칩 Q0~Q7 → LED 8개, LED 마다 220Ω 저항. 가변저항 가운데 다리 ← P35 칸 S, 양 끝 → + 줄 · − 줄. SVN 칸 V 핀(점퍼 3.3V) → + 줄, SVP 칸 G 핀 → − 줄. JUMP 점퍼는 3.3V 쪽",
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wlb", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wlbk", T.devkit, r.body, r.height); },
    expansion: () => { const r = expansion(); return svgDoc("wlbx", T.expansion, r.body, r.height); },
  },
};
