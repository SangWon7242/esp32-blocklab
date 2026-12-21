// 피지컬 AI "박수 · 휘파람 구별" — 74HC595 + LED 8개(각 220Ω, DS 23 · SHCP 5 · STCP 2, 칩 전원 3V3)와 수동 부저(+ → 25번, − → GND).
// 74HC595 한 벌은 kit-demo.mjs 의 srPlus · srDevkit · srExpansion 과 같은 자리 · 같은 길(shift595-kit.mjs 의 shift595Bar).
// 수동 부저는 같은 브레드보드 아래 칸(f~j)의 빈 오른쪽 줄에 — + 다리 줄 → 보드 25번 핀(M-F), − 다리 줄 → 점퍼 → 아래 − 줄(12장과 같은 꼴).
// 아래 − 줄은 칩 OE · GND 와 같은 줄이라 보드 GND 선 하나로 함께 GND 에 이어진다.
// 확장 보드: 맨 부품뿐이라 점퍼는 평소 자리(3.3V). 부저 + 는 위 줄 P25 칸 S 핀 바로 위 줄에.
import { COLORS as C, compose, connectionTable, mfWire, mmWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, buzzer } from "../parts.mjs";
import { SR_TOP_SPAN, shift595Bar, shift595Rows } from "./shift595-kit.mjs";
import { seamVia, seamX } from "./03-traffic-light.mjs";

const SIG = [
  { key: "DS", gpio: 23, color: C.yellow },
  { key: "SHCP", gpio: 5, color: C.green },
  { key: "STCP", gpio: 2, color: C.blue },
];
/** 부저 신호선 색 (595 신호선 노랑 · 초록 · 파랑, Q 점퍼 주황과 다르게) */
const BZ = C.purple;

/** 브레드보드(보드 위) + 74HC595 한 벌 */
function bar(bbX = 20) {
  const bb = breadboard({ x: bbX, y: SR_TOP_SPAN + 8 });
  const sr = shift595Bar(bb, 2);
  return { bb, sr, bottom: bb.y + bb.h };
}
const colAt = (bb, px) => Math.round((px - (bb.x + 27.8)) / 16) + 1;

/** 수동 부저: + 다리 (p, f), − 다리 (p+3, f). 신호는 (p, j), − 쪽은 (p+3, j) → 점퍼 → 아래 − 줄 */
function buzzerAt(bb, p) {
  [p, p + 3].forEach((c) => bb.tint(c, "bottom"));
  const bz = buzzer(bb.hole(p, "f"), bb.hole(p + 3, "f"), { active: false, up: false, lift: 24 }); // 몸통은 아래 칸 쪽으로 (위 칸 LED 와 겹치지 않게)
  const jumper = mmWire(bb.hole(p + 3, "j"), bb.rail("bottom", "-", p + 3), C.black);
  return { svg: bz.svg, jumper, sigHole: bb.hole(p, "j"), plus: p, minus: p + 3 };
}

const bzRows = (where, z) => [
  { color: BZ, part: where, to: `${z.plus}번 줄 → 수동 부저 + 다리` },
  { color: C.black, part: `부저 − 다리 ${z.minus}번 줄`, to: "점퍼 → 아래 − 줄 (GND)" },
];

/* ───── ESP32 Plus ───── */
function plus() {
  const { bb, sr, bottom } = bar();
  const b = makePlus({ x: 110, y: bottom + 70 });
  const wires = [], used = [];
  const lane = (k) => bottom + 14 + 10 * k;
  const ds = b.gpio(23), shcp = b.gpio(5), stcp = b.gpio(2);
  wires.push(mfWire(shcp, sr.holes.SHCP, C.green, [{ x: shcp.x, y: lane(3) }, { x: sr.holes.SHCP.x, y: lane(3) }], "orth"));
  wires.push(mfWire(ds, sr.holes.DS, C.yellow, [{ x: ds.x, y: lane(1) }, { x: sr.holes.DS.x, y: lane(1) }], "orth"));
  const under = b.bounds.y + b.bounds.h + 12, left = b.bounds.x - 14;
  wires.push(mfWire(stcp, sr.holes.STCP, C.blue, [{ x: stcp.x, y: under }, { x: left, y: under }, { x: left, y: lane(2) }, { x: sr.holes.STCP.x, y: lane(2) }], "orth"));
  const gnd = b.power("GND", 0), gRail = sr.rails.gnd(bb.nearestCol(gnd.x, true));
  wires.push(mfWire(gnd, gRail, C.black, [{ x: gnd.x, y: lane(0) }, { x: gRail.x, y: lane(0) }], "orth"));
  const v33 = b.power("3V3"), pRail = sr.rails.plus(30), right = b.bounds.x + b.bounds.w + 14;
  wires.push(mfWire(v33, pRail, C.red, [{ x: v33.x, y: under + 10 }, { x: right, y: under + 10 }, { x: right, y: pRail.y }], "orth"));
  used.push(ds, shcp, stcp, gnd, v33);
  // 수동 부저: io25 바로 위 줄
  const p25 = b.gpio(25), z = buzzerAt(bb, colAt(bb, p25.x));
  wires.push(mfWire(p25, z.sigHole, BZ), z.jumper);
  used.push(p25);
  const rows = [...shift595Rows(b, sr, (p) => p.label, { power: "3V3(아래 줄)", gnd: "GND(위 줄)" }), ...bzRows("io25", z)];
  const table = connectionTable(under + 30, "이렇게 꽂아요 — LED 마다 220Ω 저항을 하나씩, 부저는 수동 부저", rows, b.legend);
  return { body: compose(b.draw(used), [bb.svg, ...sr.svg, z.svg], [...wires, ...sr.jumpers], [table.svg]), height: table.bottom, z };
}

/* ───── 기본 보드 DevKit ───── */
function devkit() {
  const { bb, sr, bottom } = bar();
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
  used.push(gnd, v33);
  const p25 = b.gpio(25), z = buzzerAt(bb, colAt(bb, p25.x));
  wires.push(mfWire(p25, z.sigHole, BZ), z.jumper);
  used.push(p25);
  const rows = [...shift595Rows(b, sr, (p) => p.label), ...bzRows("D25", z)];
  const table = connectionTable(under(3) + 18, "이렇게 꽂아요 — LED 마다 220Ω 저항을 하나씩, 부저는 수동 부저", rows, b.legend);
  return { body: compose(b.draw(used), [bb.svg, ...sr.svg, z.svg], [...wires, ...sr.jumpers], [table.svg]), height: table.bottom, z };
}

/* ───── 확장 보드 (점퍼 3.3V) ───── */
function expansion() {
  const bx = 22;
  const { bb, sr, bottom } = bar();
  const b = makeExpansion({ x: bx, y: bottom + 64, jumper: "3V3" });
  const wires = [], used = [];
  const L = (k) => bottom + 64 - 12 * k;
  const U = (k) => b.bounds.y + 314 + 8 * k;
  const plan = [["SHCP", 1, 2, 1], ["STCP", 2, 1, 2], ["DS", 12, 1, 3]];
  for (const [key, seam, under, lane] of plan) {
    const s = SIG.find((x) => x.key === key), p = b.gpio(s.gpio), h = sr.holes[key];
    wires.push(mfWire(p, h, s.color, seamVia(p, h, seamX(bx, seam), L(lane), U(under)), "orth"));
    used.push(p);
  }
  const v33 = b.triple(39).V, gnd = b.triple(36).G;
  const pRail = sr.rails.plus(29), gRail = sr.rails.gnd(30);
  wires.push(mfWire(v33, pRail, C.red, [{ x: v33.x, y: L(4) }, { x: pRail.x, y: L(4) }], "orth"));
  wires.push(mfWire(gnd, gRail, C.black, [{ x: gnd.x, y: L(5) }, { x: gRail.x, y: L(5) }], "orth"));
  used.push(v33, gnd);
  const p25 = b.gpio(25), z = buzzerAt(bb, colAt(bb, p25.x));
  wires.push(mfWire(p25, z.sigHole, BZ), z.jumper);
  used.push(p25);
  const rows = [
    ...shift595Rows(b, sr, (p) => `${p.label} 칸 S 핀`, { power: `${v33.label} 핀(3.3V)`, gnd: `${gnd.label} 핀` }),
    ...bzRows("P25 칸 S 핀", z),
  ];
  const table = connectionTable(U(3) + 18, "이렇게 꽂아요 — LED 마다 220Ω 저항을 하나씩, 부저는 수동 부저", rows, b.legend);
  return { body: compose(b.draw(used), [bb.svg, ...sr.svg, z.svg], [...wires, ...sr.jumpers], [table.svg]), height: table.bottom, z, v33, gnd };
}

const SR = "74HC595 칩 DS ← 23번, SHCP ← 5번, STCP ← 2번. 칩 VCC · MR → 아래 + 줄(3.3V), OE · GND → − 줄. Q0~Q7 → LED 마다 220Ω 저항 → − 줄";
const T = {
  plus: (z) => `박수 · 휘파람 구별 배선도(ESP32 Plus 확장 보드): 브레드보드는 보드 위. ${SR}. 보드 3V3(아래 줄) → 아래 + 줄, 위 줄 GND → 아래 − 줄. 수동 부저 + 다리는 ${z.plus}번 줄 → 보드 위쪽 io25 핀, − 다리는 ${z.minus}번 줄 → 점퍼선 → 아래 − 줄`,
  devkit: (z) => `기본 보드(ESP32 DevKit 38핀) 박수 · 휘파람 구별 배선도: 브레드보드는 보드 위. ${SR}. 보드 3V3 → 아래 + 줄, 위 줄 GND → 아래 − 줄. 수동 부저 + 다리는 ${z.plus}번 줄 → D25 핀, − 다리는 ${z.minus}번 줄 → 점퍼선 → 아래 − 줄`,
  expansion: (r) => `확장 보드(ESP32 38핀 확장 보드 + DevKit) 박수 · 휘파람 구별 배선도: JUMP 점퍼는 3.3V 쪽(평소 자리). 브레드보드는 보드 위. ${SR}. 위 줄 ${r.v33.label} 핀(3.3V) → 아래 + 줄, ${r.gnd.label} 핀 → 아래 − 줄. 수동 부저 + 다리는 ${r.z.plus}번 줄 → 위 줄 P25 칸 S 핀, − 다리는 ${r.z.minus}번 줄 → 점퍼선 → 아래 − 줄`,
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wcw", T.plus(r.z), r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wcwk", T.devkit(r.z), r.body, r.height); },
    expansion: () => { const r = expansion(); return svgDoc("wcwx", T.expansion(r), r.body, r.height); },
  },
};
