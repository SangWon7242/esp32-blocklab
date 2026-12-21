// 키트 부품 본보기 (챕터가 아님): 74HC595 LED 8개(shift595-kit.mjs) · 적외선 장애물 감지 센서(parts.mjs irObstacle)를 세 보드에.
// 새 챕터가 이 두 부품을 쓸 때 그대로 가져다 쓰거나 고쳐 쓴다. 확인용이라 꼭 출력 폴더를 준다:
//   node scripts/wiring/build.mjs kit-demo /tmp/kit-demo        (content/chapters 에 쓰지 않게, 폴더를 안 주면 멈춘다)
// 핀: 74HC595 DS 23 · SHCP 5 · STCP 2 (칩 전원 3V3), 장애물 감지 센서 DO 17 (VCC 3V3 · GND).
//   Plus 는 io17 기둥 S · V · G 에 F-F 로 바로 (V 는 보드 V 줄), DevKit 은 DO → TX2(17) · VCC → 3V3 · GND → GND,
//   확장 보드는 아래 줄 P17 칸 S · V · G 에 바로 (JUMP 점퍼 3.3V 라 V = 3.3V).
import { COLORS as C, compose, connectionTable, ffWire, mfWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, irObstacle, IROBS } from "../parts.mjs";
import { SR_TOP_SPAN, shift595Bar, shift595Rows } from "./shift595-kit.mjs";
import { seamVia, seamX } from "./03-traffic-light.mjs";

/** build.mjs 로 그릴 때만: 출력 폴더가 없으면 content/chapters/kit-demo 를 만들지 않게 멈춘다 */
const guard = () => {
  if (process.argv[1]?.endsWith("build.mjs") && !process.argv[3]) throw new Error("kit-demo 는 본보기예요 — 출력 폴더를 주세요 (node scripts/wiring/build.mjs kit-demo <폴더>)");
};

const SIG = [
  { key: "DS", gpio: 23, color: C.yellow },
  { key: "SHCP", gpio: 5, color: C.green },
  { key: "STCP", gpio: 2, color: C.blue },
];

/** 브레드보드(보드 위) + 74HC595 한 벌 */
function bar(bbX = 20) {
  const bb = breadboard({ x: bbX, y: SR_TOP_SPAN + 8 });
  const sr = shift595Bar(bb, 2);
  return { bb, sr, bottom: bb.y + bb.h };
}

/* ───── 74HC595: ESP32 Plus ───── */
function srPlus() {
  const { bb, sr, bottom } = bar();
  const b = makePlus({ x: 110, y: bottom + 70 });
  const wires = [], used = [];
  // 위 한 줄 io23 · io5 는 보드 위 길로, io2(ANALOG S) 는 보드 아래로 나와 왼쪽 바깥으로 돌아 올라온다
  const lane = (k) => bottom + 14 + 10 * k;
  const ds = b.gpio(23), shcp = b.gpio(5), stcp = b.gpio(2);
  wires.push(mfWire(shcp, sr.holes.SHCP, C.green, [{ x: shcp.x, y: lane(3) }, { x: sr.holes.SHCP.x, y: lane(3) }], "orth"));
  wires.push(mfWire(ds, sr.holes.DS, C.yellow, [{ x: ds.x, y: lane(1) }, { x: sr.holes.DS.x, y: lane(1) }], "orth"));
  const under = b.bounds.y + b.bounds.h + 12, left = b.bounds.x - 14;
  wires.push(mfWire(stcp, sr.holes.STCP, C.blue, [{ x: stcp.x, y: under }, { x: left, y: under }, { x: left, y: lane(2) }, { x: sr.holes.STCP.x, y: lane(2) }], "orth"));
  // 전원: 위쪽 GND → 아래 − 줄, 아래 줄 3V3 → 보드 오른쪽 바깥으로 돌아 아래 + 줄
  const gnd = b.power("GND", 0), gRail = sr.rails.gnd(bb.nearestCol(gnd.x, true));
  wires.push(mfWire(gnd, gRail, C.black, [{ x: gnd.x, y: lane(0) }, { x: gRail.x, y: lane(0) }], "orth"));
  const v33 = b.power("3V3"), pRail = sr.rails.plus(30), right = b.bounds.x + b.bounds.w + 14;
  wires.push(mfWire(v33, pRail, C.red, [{ x: v33.x, y: under + 10 }, { x: right, y: under + 10 }, { x: right, y: pRail.y }], "orth"));
  used.push(ds, shcp, stcp, gnd, v33);
  const rows = shift595Rows(b, sr, (p) => p.label, { power: "3V3(아래 줄)", gnd: "GND(위 줄)" });
  const table = connectionTable(under + 30, "이렇게 꽂아요 — LED 마다 220Ω 저항을 하나씩", rows, b.legend);
  return { body: compose(b.draw(used), [bb.svg, ...sr.svg], [...wires, ...sr.jumpers], [table.svg]), height: table.bottom };
}

/* ───── 74HC595: 기본 보드 DevKit (D23 · D5 · D2 는 모두 아래 줄 → 보드 아래로 나와 왼쪽 바깥으로 돌아 올라온다) ───── */
function srDevkit() {
  const { bb, sr, bottom } = bar();
  const b = makeDevkit({ x: 150, y: bottom + 60 });
  const wires = [], used = [];
  const lane = (k) => bottom + 12 + 10 * k; // 보드 위 가로 길 (0 = 브레드보드 쪽)
  const under = (k) => b.bounds.y + b.bounds.h + 12 + 10 * k;
  const left = (k) => b.bounds.x - 16 - 12 * k;
  // 안쪽(보드에 가까운) 길부터: DS(D23) · SHCP(D5) · STCP(D2)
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
  const rows = shift595Rows(b, sr, (p) => p.label);
  const table = connectionTable(under(3) + 18, "이렇게 꽂아요 — LED 마다 220Ω 저항을 하나씩", rows, b.legend);
  return { body: compose(b.draw(used), [bb.svg, ...sr.svg], [...wires, ...sr.jumpers], [table.svg]), height: table.bottom };
}

/* ───── 74HC595: 확장 보드 (P23 · P5 · P2 는 아래 줄 → 안 쓰는 칸 사이 틈으로 보드를 건너 올라온다, 점퍼 3.3V) ───── */
function srExpansion() {
  const bx = 22;
  const { bb, sr, bottom } = bar();
  const b = makeExpansion({ x: bx, y: bottom + 64, jumper: "3V3" });
  const wires = [], used = [];
  const L = (k) => bottom + 64 - 12 * k; // 보드 위 가로 길 k 층 (1 = 보드 쪽)
  const U = (k) => b.bounds.y + 314 + 8 * k; // 보드 아래 가로 길 (1 = 보드 쪽)
  // 틈: SHCP(P5) 는 칸 1·2 사이, STCP(P2) 는 칸 2·3 사이, DS(P23) 는 칸 12·13 사이 — 틈 순서 = 구멍 순서라 엇갈리지 않는다
  const plan = [["SHCP", 1, 2, 1], ["STCP", 2, 1, 2], ["DS", 12, 1, 3]];
  for (const [key, seam, under, lane] of plan) {
    const s = SIG.find((x) => x.key === key), p = b.gpio(s.gpio), h = sr.holes[key];
    wires.push(mfWire(p, h, s.color, seamVia(p, h, seamX(bx, seam), L(lane), U(under)), "orth"));
    used.push(p);
  }
  // 전원: 오른쪽 위 기둥 SVN 칸 V(점퍼 3.3V) → 아래 + 줄, SVP 칸 G → 아래 − 줄 — DS 선보다 오른쪽이라 엇갈리지 않는다
  const v33 = b.triple(39).V, gnd = b.triple(36).G;
  const pRail = sr.rails.plus(29), gRail = sr.rails.gnd(30);
  wires.push(mfWire(v33, pRail, C.red, [{ x: v33.x, y: L(4) }, { x: pRail.x, y: L(4) }], "orth"));
  wires.push(mfWire(gnd, gRail, C.black, [{ x: gnd.x, y: L(5) }, { x: gRail.x, y: L(5) }], "orth"));
  used.push(v33, gnd);
  const rows = shift595Rows(b, sr, (p) => `${p.label} 칸 S 핀`, { power: `${v33.label} 핀(3.3V)`, gnd: `${gnd.label} 핀` });
  const table = connectionTable(U(3) + 18, "이렇게 꽂아요 — LED 마다 220Ω 저항을 하나씩", rows, b.legend);
  return { body: compose(b.draw(used), [bb.svg, ...sr.svg], [...wires, ...sr.jumpers], [table.svg]), height: table.bottom };
}

/* ───── 장애물 감지 센서 (F-F 로 바로) ───── */
const OBS_ROWS = (dst) => [
  { color: C.blue, part: "센서 DO", to: dst.DO },
  { color: C.red, part: "센서 VCC", to: dst.VCC },
  { color: C.black, part: "센서 GND", to: dst.GND },
];

function obsPlus() {
  const b = makePlus({ x: 40, y: 40 });
  const t = b.triple(17);
  // 모듈: 보드 오른쪽, 핀이 위로 (왼→오 VCC GND DO). 기둥 아래 빈 띠(b.lane)를 지나 io17 기둥 S · V · G 로 (16장 PIR 과 같은 길)
  const lane = (k) => b.lane.top + 4 + k * 6;
  const m = irObstacle(556, lane(2) + 26, { side: "top", titleAt: { x: 572, y: lane(2) + 26 + IROBS.h + 18 } });
  const run = (p, pin, color, dx, k) => ffWire(p, pin, color, [{ x: p.x, y: lane(k) }, { x: t.S.x + dx, y: lane(k) }, { x: t.S.x + dx, y: pin.y + 4 }], "orth");
  const wires = [run(m.pins.VCC, t.V, C.red, -6, 2), run(m.pins.GND, t.G, C.black, 0, 1), run(m.pins.DO, t.S, C.blue, 6, 0)];
  const table = connectionTable(Math.max(b.bounds.y + b.bounds.h, m.pins.DO.y + IROBS.h + 30) + 24, "이렇게 꽂아요 — 센서는 보드에 바로 (F-F 선 3가닥)", OBS_ROWS({ DO: "io17 기둥 S", VCC: "io17 기둥 V", GND: "io17 기둥 G" }), b.legend);
  return { body: compose(b.draw([t.S, t.V, t.G]), [m.svg], wires, [table.svg]), height: table.bottom };
}

function obsDevkit() {
  // 모듈은 보드 위, 핀이 아래로 (왼→오 DO GND VCC)
  const m = irObstacle(300, 40, { titleAt: { x: 290, y: 100, anchor: "end" } });
  const b = makeDevkit({ x: 110, y: 40 + IROBS.h + 60 });
  const tx2 = b.gpio(17), v33 = b.power("3V3"), gnd = b.power("GND", 0);
  const lane = (k) => b.bounds.y - 12 - 10 * k;
  const bot = b.bounds.y + b.bounds.h + 14, right = b.bounds.x + b.bounds.w + 16;
  const wires = [
    ffWire(m.pins.GND, gnd, C.black, [{ x: m.pins.GND.x, y: lane(2) }, { x: gnd.x, y: lane(2) }], "orth"),
    ffWire(m.pins.VCC, v33, C.red, [{ x: m.pins.VCC.x, y: lane(1) }, { x: v33.x, y: lane(1) }], "orth"),
    ffWire(m.pins.DO, tx2, C.blue, [{ x: m.pins.DO.x, y: lane(0) - 4 }, { x: right, y: lane(0) - 4 }, { x: right, y: bot }, { x: tx2.x, y: bot }], "orth"),
  ];
  const table = connectionTable(bot + 24, "이렇게 꽂아요 — 센서는 보드에 바로 (F-F 선 3가닥)", OBS_ROWS({ DO: `${tx2.label} (아래 줄, 보드 오른쪽 바깥으로 돌아)`, VCC: "3V3", GND: "GND" }), b.legend);
  return { body: compose(b.draw([tx2, v33, gnd]), [m.svg], wires, [table.svg]), height: table.bottom };
}

function obsExpansion() {
  const b = makeExpansion({ x: 22, y: 30, jumper: "3V3" });
  const t = b.triple(17);
  const edge = b.bounds.y + 314; // 보드 아래 끝 (bounds.h 에는 아래 메모 한 줄이 들어 있다)
  // 모듈: 보드 아래, 핀이 위로 (왼→오 VCC GND DO), DO 가 P17 칸 S 바로 아래. DO 는 S 로 곧게,
  // VCC 는 왼쪽 칸 사이 틈으로 올라가 옆에서 V, GND 는 오른쪽 칸 사이 틈으로 올라가 옆에서 G
  const m = irObstacle(t.S.x - 52, edge + 70, { side: "top", titleAt: { x: t.S.x - 64, y: edge + 140, anchor: "end" } });
  const half = 9.9;
  const wires = [
    ffWire(m.pins.DO, t.S, C.blue),
    ffWire(m.pins.VCC, t.V, C.red, [{ x: m.pins.VCC.x, y: edge + 22 }, { x: t.S.x - half, y: edge + 22 }, { x: t.S.x - half, y: t.V.y }], "orth"),
    ffWire(m.pins.GND, t.G, C.black, [{ x: m.pins.GND.x, y: edge + 36 }, { x: t.S.x + half, y: edge + 36 }, { x: t.S.x + half, y: t.G.y }], "orth"),
  ];
  const table = connectionTable(m.pins.DO.y + IROBS.h + 40, "이렇게 꽂아요 — 센서는 보드에 바로 (F-F 선 3가닥, 점퍼 3.3V)", OBS_ROWS({ DO: "P17 칸 S", VCC: "P17 칸 V", GND: "P17 칸 G" }), b.legend);
  return { body: compose(b.draw([t.S, t.V, t.G]), [m.svg], wires, [table.svg]), height: table.bottom };
}

const T = {
  sr: "74HC595 와 LED 8개 배선도 본보기: 칩 DS ← 23번, SHCP ← 5번, STCP ← 2번. 칩 VCC · MR → + 줄, OE · GND → − 줄. Q0~Q7 → LED 마다 220Ω 저항 → − 줄",
  obs: "적외선 장애물 감지 센서 배선도 본보기: DO → 17번, VCC → 3.3V, GND → GND. F-F 선으로 보드에 바로",
};

/** 그림 함수 (시험에서 장면만 뽑아 쓴다: src/track/sim/kitParts.test.ts) */
export const builders = { srPlus, srDevkit, srExpansion, obsPlus, obsDevkit, obsExpansion };

export default {
  "wiring-shift595.svg": {
    plus: () => { guard(); const r = srPlus(); return svgDoc("ksr", T.sr, r.body, r.height); },
    devkit: () => { guard(); const r = srDevkit(); return svgDoc("ksrk", T.sr, r.body, r.height); },
    expansion: () => { guard(); const r = srExpansion(); return svgDoc("ksrx", T.sr, r.body, r.height); },
  },
  "wiring-obstacle.svg": {
    plus: () => { guard(); const r = obsPlus(); return svgDoc("kob", T.obs, r.body, r.height); },
    devkit: () => { guard(); const r = obsDevkit(); return svgDoc("kobk", T.obs, r.body, r.height); },
    expansion: () => { guard(); const r = obsExpansion(); return svgDoc("kobx", T.obs, r.body, r.height); },
  },
};
