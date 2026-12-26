// 센서 S13 "기울기와 사람 감지" — 자이로 센서 모듈 GY-521(MPU6050, I2C: SCL 22 · SDA 21), PIR 모듈(G V S) S → 23번,
// 능동 부저 + → 25번 (ESP32 Plus 에 io15 가 없어 15번에서 옮김), LED(26번) + 220Ω.
// 자이로 모듈은 손에 들고 기울이는 부품이라 브레드보드에 꽂지 않고 선으로 보드에 바로 잇는다. 핀 여덟 개 중 넷(VCC · GND · SCL · SDA)만 쓴다.
// 전원은 세 보드 모두 3V3.
// Plus: 브레드보드는 보드 위, 자이로는 보드 아래. VCC · GND 는 아래 줄 3V3 · GND, SCL · SDA 는 보드 왼쪽 바깥을 돌아 위 줄 SCL · SDA (암 핀이라 M-F).
//   PIR 은 F-F 3가닥으로 io23 기둥 S · V · G 에 바로 — 세 선은 기둥 아래 빈 띠를 지나 보드 오른쪽 모듈로.
// DevKit: 3V3 하나를 자이로와 PIR 이 나눠 쓰므로 + 줄을 거친다. 자이로 GND · SDA · SCL 은 아래 줄에 바로, VCC 는 보드 오른쪽 바깥 길로 + 줄에.
//   PIR S → D23(아래 줄, 보드 오른쪽 바깥 길), V · G → + − 줄.
// 확장 보드: + − 줄 없이 — 부저 − · LED 짧은 다리 줄은 가까운 G 핀(검정 G 는 모두 GND)에 바로. 자이로는 I2C 헤더 네 핀(점퍼 3.3V).
//   PIR 은 F-F 3가닥으로 아래 줄 P23 칸 S · V · G 에 바로 (S 는 아래에서, V · G 는 보드 오른쪽 가장자리에서 옆으로).
import { COLORS as C, compose, connectionTable, ffWire, mfWire, mmWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, buzzer, gyro, led, resistor, sensor3 } from "../parts.mjs";
import { mark } from "../record.mjs";

/**
 * 브레드보드 아래쪽(f~j) 회로 둘. cols: 열 번호
 *   buz: { plus, minus } — 부저 + (plus,f), − (minus,f) → − 줄, plus ← 25번
 *   led: { sig, anode, cathode } — 220Ω (sig,h)~(anode,h), LED (anode,f)(cathode,f), cathode → − 줄, sig ← 26번
 */
function circuits(bb, { buz, led: L }) {
  const R = (s, c) => bb.rail("bottom", s, c);
  const svg = [], jumpers = [];
  [buz.plus, buz.minus, L.sig, L.anode, L.cathode].forEach((c) => bb.tint(c, "bottom"));
  svg.push(buzzer(bb.hole(buz.plus, "f"), bb.hole(buz.minus, "f"), { active: true }).svg);
  jumpers.push(mmWire(bb.hole(buz.minus, "j"), R("-", buz.minus), C.black));
  svg.push(resistor(bb.hole(L.sig, "h"), bb.hole(L.anode, "h"), { label: "220Ω" }).svg);
  svg.push(led(bb.hole(L.anode, "f"), bb.hole(L.cathode, "f"), "#e03131").svg);
  jumpers.push(mmWire(bb.hole(L.cathode, "j"), R("-", L.cathode), C.black));
  return { svg, jumpers, hole: (c) => bb.hole(c, "j"), R };
}

/* ───── ESP32 Plus ───── */
function plus() {
  const bb = breadboard({ x: 96, y: 8, cols: 26, rails: { top: false, bottom: true } });
  const b = makePlus({ x: 96, y: bb.y + bb.h + 24 });
  const spec = { buz: { plus: 21, minus: 19 }, led: { sig: 22, anode: 25, cathode: 26 } };
  const c = circuits(bb, spec);
  const parts = [bb.svg, ...c.svg], wires = [], used = [];
  const p25 = b.gpio(25), p26 = b.gpio(26), gnd = b.power("GND");
  wires.push(mfWire(p25, c.hole(21), C.orange), mfWire(p26, c.hole(22), C.yellow));
  wires.push(mfWire(gnd, c.R("-", bb.nearestCol(gnd.x, true)), C.black));
  wires.push(...c.jumpers);
  used.push(p25, p26, gnd);

  // 자이로: 보드 아래, 핀이 위로. VCC 는 3V3 바로 밑
  const v33 = b.power("3V3"), gnd2 = b.power("GND", 1), sda = b.gpio(21), scl = b.gpio(22);
  const bot = b.bounds.y + b.bounds.h, top = b.bounds.y + 25;
  const g = gyro(v33.x - 154, bot + 44, { titleAt: { x: v33.x + 26, y: bot + 112, anchor: "start" } });
  const around = (k, pin, out, low, high) => mfWire(g.pins[k], pin, k === "SDA" ? C.blue : C.purple, [
    { x: g.pins[k].x, y: low }, { x: out, y: low }, { x: out, y: high }, { x: pin.x, y: high },
  ], "orth");
  wires.push(mfWire(g.pins.VCC, v33, C.red));
  wires.push(mfWire(g.pins.GND, gnd2, C.black, [{ x: g.pins.GND.x, y: bot }, { x: gnd2.x, y: bot }], "orth"));
  wires.push(around("SCL", scl, 82, bot + 8, top - 8), around("SDA", sda, 72, bot + 18, top - 17));
  used.push(v33, gnd2, sda, scl);
  parts.push(g.svg);

  // PIR: 보드 오른쪽, 핀이 아래로 (왼→오 G V S). io23 기둥 S · V · G 에 F-F 로 바로
  const t = b.triple(23);
  const pir = sensor3(548, b.bounds.y + 22, "pir", { titleAt: { x: 586, y: b.bounds.y + 8 } });
  const lane = (k) => b.lane.top + 4 + k * 6;
  const run = (p, pin, color, dx, k) => ffWire(p, pin, color, [{ x: p.x, y: lane(k) }, { x: t.S.x + dx, y: lane(k) }, { x: t.S.x + dx, y: pin.y + 4 }], "orth");
  wires.push(run(pir.pins.S, t.S, C.blue, -4, 2), run(pir.pins.V, t.V, C.red, 0, 1), run(pir.pins.G, t.G, C.black, 4, 0));
  used.push(t.S, t.V, t.G);
  parts.push(pir.svg);

  const rows = [
    { colors: [C.black, C.red, C.blue], part: "PIR G · V · S", to: "io23 기둥 G · V · S" },
    { colors: [C.red, C.black], part: "자이로 VCC · GND", to: "아래 줄 3V3 · GND" },
    { colors: [C.purple, C.blue], part: "자이로 SCL · SDA", to: "위 줄 SCL · SDA (보드 바깥으로 돌아)" },
    { color: C.black, part: "GND(위 줄)", to: "− 줄" },
    { color: C.orange, part: "io25", to: "21번 줄 부저 + 다리 (− 다리 19번 줄 → − 줄)" },
    { color: C.yellow, part: "io26", to: "22번 줄 → 220Ω → 25번 줄 LED 긴 다리" },
    { color: C.black, part: "LED 짧은 다리 26번 줄", to: "− 줄" },
  ];
  const table = connectionTable(bot + 200, "이렇게 꽂아요 — 자이로와 PIR 은 보드에 바로, 나머지는 브레드보드에", rows, "plus");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 기본 보드(DevKit 38핀) ───── */
function devkit() {
  // 브레드보드(실물 30열)를 왼쪽에 붙이고, PIR 은 그 오른쪽 빈 자리에 (예전 작은 판 자리와 같은 x 가 되게 열 번호 +5)
  const bb = breadboard({ x: 16, y: 8 });
  const b = makeDevkit({ x: 110, y: bb.y + bb.h + 24 });
  const spec = { buz: { plus: 23, minus: 25 }, led: { sig: 16, anode: 20, cathode: 21 } };
  const c = circuits(bb, spec);
  const parts = [bb.svg, ...c.svg], wires = [], used = [];
  const d25 = b.gpio(25), d26 = b.gpio(26), gnd = b.power("GND", 0), v33 = b.power("3V3");
  const gap = b.bounds.y - 10;
  wires.push(mfWire(d26, c.hole(16), C.yellow));
  wires.push(mfWire(d25, c.hole(23), C.orange, [{ x: d25.x, y: gap }, { x: c.hole(23).x, y: gap }], "orth"));
  wires.push(mfWire(gnd, c.R("-", 8), C.black));
  wires.push(mfWire(v33, c.R("+", 6), C.red, [{ x: v33.x, y: v33.y + 22 }, { x: 8, y: v33.y + 22 }, { x: 8, y: c.R("+", 6).y }], "orth"));
  wires.push(...c.jumpers);
  used.push(d25, d26, gnd, v33);

  // PIR: 브레드보드 오른쪽, 핀이 아래로 (G V S). V · G → + − 줄 오른쪽 끝, S → 보드 오른쪽 바깥 길 → D23(아래 줄)
  const pir = sensor3(552, 200, "pir", { titleAt: { x: 590, y: 184 } });
  const d23 = b.gpio(23), plusEnd = c.R("+", 30), minusEnd = c.R("-", 30);
  wires.push(mfWire(pir.pins.G, minusEnd, C.black, [{ x: pir.pins.G.x, y: minusEnd.y }], "orth"));
  wires.push(mfWire(pir.pins.V, plusEnd, C.red, [{ x: pir.pins.V.x, y: plusEnd.y }], "orth"));
  const bot = b.bounds.y + b.bounds.h;
  wires.push(ffWire(pir.pins.S, d23, C.blue, [{ x: pir.pins.S.x, y: bot + 14 }, { x: d23.x, y: bot + 14 }], "orth"));
  used.push(d23);
  parts.push(pir.svg);

  // 자이로: 보드 아래 오른쪽, 핀이 위로. VCC 만 보드 오른쪽 바깥 길로 + 줄에
  const g = gyro(442, bot + 78, { titleAt: { x: 430, y: bot + 146, anchor: "end" } });
  const sda = b.gpio(21), scl = b.gpio(22), gnd2 = b.power("GND", 1), plus27 = c.R("+", 27);
  const up = (k, pin, color, y) => ffWire(g.pins[k], pin, color, [{ x: g.pins[k].x, y }, { x: pin.x, y }], "orth");
  wires.push(mfWire(g.pins.VCC, plus27, C.red, [{ x: g.pins.VCC.x, y: gap }, { x: plus27.x, y: gap }], "orth"));
  wires.push(up("GND", gnd2, C.black, bot + 52), up("SCL", scl, C.purple, bot + 30), up("SDA", sda, C.blue, bot + 41));
  used.push(sda, scl, gnd2);
  parts.push(g.svg);

  const rows = [
    { color: C.red, part: "3V3(위 줄 끝)", to: "+ 줄" }, { color: C.black, part: "GND", to: "− 줄" },
    { color: C.blue, part: "PIR S", to: "D23 (보드 바깥으로 돌아 아래 줄)" },
    { colors: [C.red, C.black], part: "PIR V · G", to: "+ 줄 · − 줄" },
    { colors: [C.red, C.black], part: "자이로 VCC · GND", to: "+ 줄 · 아래 줄 GND" },
    { colors: [C.purple, C.blue], part: "자이로 SCL · SDA", to: "D22 · D21" },
    { color: C.orange, part: "D25", to: "23번 줄 부저 + 다리 (− 다리 25번 줄 → − 줄)" },
    { color: C.yellow, part: "D26", to: "16번 줄 → 220Ω → 20번 줄 LED 긴 다리" },
    { color: C.black, part: "LED 짧은 다리 21번 줄", to: "− 줄" },
  ];
  const table = connectionTable(bot + 226, "이렇게 꽂아요 — 3V3 은 + 줄로 나눠 써요", rows, "devkit");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/**
 * 핀이 위로 오는 PIR 모듈. parts.sensor3 의 PIR 렌즈 그림은 핀이 아래인 모양에 맞춰져 있어(렌즈 중심 y+32),
 * 핀이 위면 렌즈가 핀 이름(S V G)을 가린다 — 렌즈만 10 아래로 옮긴다 (3D 기록은 그대로).
 */
function pirUp(x, y, opt) {
  const m = sensor3(x, y, "pir", { ...opt, side: "top" });
  const svg = mark(m.svg
    .replace(`cy="${y + 32}" r="24"`, `cy="${y + 42}" r="24"`)
    .replace(`M${x + 22} ${y + 32} q16 -16 32 0 M${x + 26} ${y + 40}`, `M${x + 22} ${y + 42} q16 -16 32 0 M${x + 26} ${y + 50}`));
  return { ...m, svg };
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit): 점퍼 3.3V ───── */
/**
 * 확장 보드는 검정 G 핀이 모두 GND 라 + − 줄 없이: 부저 − · LED 짧은 다리 줄은 가까운 G 핀에 바로.
 * 열 순서(왼→오)를 보드 핀 순서(P27 G · P26 · P25 · G)와 같게 두어 선이 엇갈리지 않는다.
 *   부저 + (plus,f), − (minus,f) / 220Ω (sig,h)~(anode,h), LED (anode,f)(cathode,f)
 */
function circuitsDirect(bb, { buz, led: L }) {
  const svg = [];
  [buz.plus, buz.minus, L.sig, L.anode, L.cathode].forEach((c) => bb.tint(c, "bottom"));
  svg.push(buzzer(bb.hole(buz.plus, "f"), bb.hole(buz.minus, "f"), { active: true }).svg);
  svg.push(resistor(bb.hole(L.sig, "h"), bb.hole(L.anode, "h"), { label: "220Ω" }).svg);
  svg.push(led(bb.hole(L.anode, "f"), bb.hole(L.cathode, "f"), "#e03131").svg);
  return { svg, hole: (c) => bb.hole(c, "j") };
}

function expansion() {
  const bb = breadboard({ x: 100, y: 8, cols: 26, rails: { top: false, bottom: false } });
  const b = makeExpansion({ x: 22, y: bb.y + bb.h + 30, jumper: "3V3" });
  const p25 = b.gpio(25), p26 = b.gpio(26);
  const col = (px) => Math.round((px - (bb.x + 28)) / 16) + 1;
  const n = col(b.gpio(14).x);
  const spec = { led: { cathode: n + 1, anode: n + 2, sig: n + 5 }, buz: { plus: n + 6, minus: n + 8 } };
  const c = circuitsDirect(bb, spec);
  const parts = [bb.svg, ...c.svg], wires = [], used = [];
  const { buz, led: L } = spec;
  wires.push(mfWire(p26, c.hole(L.sig), C.yellow), mfWire(p25, c.hole(buz.plus), C.orange));
  used.push(p25, p26);
  // GND: 각 줄에서 가장 가까운 G 핀 (검정 G 는 모두 GND)
  const taken = [p25, p26];
  const gnd = (hole) => { const g = b.ground(hole, { side: "top", avoid: taken }); taken.push(g); used.push(g); wires.push(mfWire(g, hole, C.black)); return g; };
  const gLed = gnd(c.hole(L.cathode)), gBuz = gnd(c.hole(buz.minus));
  // PIR: 보드 오른쪽 아래, 핀이 위로 (모듈을 돌려 왼→오 S V G). S 는 아래에서 곧게, V · G 는 보드 오른쪽 가장자리 길로 올라가 옆에서
  const t = b.triple(23);
  const bot = b.bounds.y + b.bounds.h;
  const pir = pirUp(t.S.x - 18, bot + 46, { pins: ["S", "V", "G"], titleAt: { x: t.S.x - 30, y: bot + 82, anchor: "end" } });
  const laneV = bot + 18, laneG = bot + 30;
  wires.push(ffWire(pir.pins.S, t.S, C.blue));
  wires.push(ffWire(pir.pins.V, t.V, C.red, [{ x: pir.pins.V.x, y: laneV }, { x: 612, y: laneV }, { x: 612, y: t.V.y }], "orth"));
  wires.push(ffWire(pir.pins.G, t.G, C.black, [{ x: pir.pins.G.x, y: laneG }, { x: 624, y: laneG }, { x: 624, y: t.G.y }], "orth"));
  used.push(t.S, t.V, t.G);
  parts.push(pir.svg);

  // 자이로: I2C 헤더 아래, 핀이 위로. 선은 바깥 줄(UART) 핀 사이 틈으로 올라가 옆에서 꽂는다 (21장과 같다)
  const bus = b.i2c(0);
  const g = gyro(40, bot + 78, { titleAt: { x: 124, y: bot + 224, anchor: "middle" } });
  const color = { GND: C.black, VCC: C.red, SDA: C.blue, SCL: C.purple };
  ["VCC", "GND", "SCL", "SDA"].forEach((k, m) => {
    const p = bus[k], from = g.pins[k], seam = p.x - 9.9, y = bot + 20 + m * 9;
    wires.push(ffWire(from, p, color[k], [{ x: from.x, y }, { x: seam, y }, { x: seam, y: p.y }], "orth"));
    used.push(p);
  });
  parts.push(g.svg);

  const rows = [
    { colors: [C.red, C.black], part: "자이로 VCC · GND", to: "I2C 헤더 VCC · GND (점퍼 3.3V)" },
    { colors: [C.purple, C.blue], part: "자이로 SCL · SDA", to: "I2C 헤더 D22 · D21" },
    { colors: [C.blue, C.red, C.black], part: "PIR S · V · G", to: "아래 줄 P23 칸 S · V · G" },
    { color: C.orange, part: "P25 칸 S", to: `${buz.plus}번 줄 부저 + 다리` },
    { color: C.black, part: `부저 − 다리 ${buz.minus}번 줄`, to: `위 줄 ${gBuz.label} 핀` },
    { color: C.yellow, part: "P26 칸 S", to: `${L.sig}번 줄 → 220Ω → ${L.anode}번 줄 LED 긴 다리` },
    { color: C.black, part: `LED 짧은 다리 ${L.cathode}번 줄`, to: `위 줄 ${gLed.label} 핀` },
  ];
  const table = connectionTable(bot + 244, "이렇게 꽂아요 — 자이로와 PIR 은 보드에 바로, 나머지는 브레드보드에", rows, b.legend);
  const title = `확장 보드(ESP32 38핀 확장 보드 + DevKit) 기울기와 사람 감지 배선도: JUMP 점퍼는 3.3V 쪽. 브레드보드는 보드 위, + − 줄 없이 꽂아요. 자이로 센서 모듈(GY-521)의 VCC · GND · SCL · SDA 네 핀을 F-F 듀폰선으로 왼쪽 아래 I2C 헤더 안쪽 줄의 VCC · GND · D22 · D21 에. 능동 부저 + 다리 ${buz.plus}번 줄 ← P25 칸 S 핀, − 다리 ${buz.minus}번 줄 → 위 줄 ${gBuz.label} 핀. LED: P26 칸 S 핀 → ${L.sig}번 줄 → 220Ω 저항 → ${L.anode}번 줄 긴 다리(+), 짧은 다리(−) ${L.cathode}번 줄 → 위 줄 ${gLed.label} 핀(검정 G 핀은 모두 GND). PIR 센서 모듈 S · V · G 는 아래 줄 P23 칸 S · V · G 에 F-F 듀폰선으로 바로`;
  return { title, body: compose(b.draw(used, { note: false }), parts, wires, [table.svg]), height: table.bottom };
}

const T = {
  plus: "기울기와 사람 감지 배선도(ESP32 Plus 확장 보드): 브레드보드는 보드 위. 자이로 센서 모듈(GY-521)의 VCC · GND 는 보드 아래 줄 3V3 · GND 에, SCL · SDA 는 보드 바깥으로 돌아 위 줄 SCL(22) · SDA(21) 에. 위쪽 GND → − 줄. 능동 부저 + 다리 21번 줄 ← io25, − 다리 19번 줄 → − 줄. LED: io26 → 22번 줄 → 220Ω 저항 → 25번 줄 긴 다리(+), 짧은 다리(−) 26번 줄 → − 줄. PIR 센서 모듈 G · V · S 는 io23 기둥 G · V · S 에 F-F 듀폰선으로 바로",
  devkit: "기본 보드(ESP32 DevKit 38핀) 기울기와 사람 감지 배선도: 브레드보드는 보드 위. 3V3 → 보드 바깥으로 돌아 + 줄, GND → − 줄. 자이로 센서 모듈(GY-521)의 VCC 는 보드 바깥으로 돌아 + 줄, GND 는 아래 줄 GND, SCL 은 D22, SDA 는 D21 에. 능동 부저 + 다리 23번 줄 ← D25, − 다리 25번 줄 → − 줄. LED: D26 → 16번 줄 → 220Ω 저항 → 20번 줄 긴 다리(+), 짧은 다리(−) 21번 줄 → − 줄. PIR 센서 모듈 V → + 줄, G → − 줄, S → 보드 바깥으로 돌아 D23",
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wtp", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wtpk", T.devkit, r.body, r.height); },
    expansion: () => { const r = expansion(); return svgDoc("wtpx", r.title, r.body, r.height); },
  },
};
