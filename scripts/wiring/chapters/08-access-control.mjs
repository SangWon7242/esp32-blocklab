// 융합 F1 "스마트 출입 통제 시스템" — RFID(I2C: SCL 22 · SDA 21), 서보(4), (미션) LED(26) + 220Ω 저항.
// ESP32 Plus: RFID 는 I2C 묶음 첫 줄, 서보 플러그는 ANALOG io4 줄에 바로. LED 만 보드 위 브레드보드(01 장과 같은 꼴).
// 기본 보드: 보드 위 브레드보드 + − 줄(VIN · GND)을 서보와 LED 가 나눠 쓰고, RFID 는 아래 줄 3V3 · GND · D21 · D22 에 바로.
// 확장 보드: RFID 는 I2C 헤더(GND · VCC · D21 · D22), 서보 플러그는 아래 줄 P4 칸 기둥에 그대로, (미션) LED 만 보드 위 브레드보드.
//   검정 G 핀은 모두 GND 라 LED 짧은 다리 줄은 − 줄 없이 가까운 G 핀으로 바로 (1장과 같은 꼴).
//   서보가 P4 칸 V 줄(점퍼로 정하는 전압)을 쓰므로 이 수업은 점퍼를 5V 쪽으로.
import { COLORS as C, compose, connectionTable, ffWire, mfWire, mmWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { columnServo, makeExpansion } from "../boards/expansion.mjs";
import { breadboard, led, resistor, rfid, servo, servoWithPlug } from "../parts.mjs";
import { ledToG } from "./03-traffic-light.mjs";

/** 01 장과 같은 LED 회로 (보드 위 브레드보드, + − 줄이 아래): 신호 (k, j) → 저항 (k, h)~(k-5, h) → LED 긴 다리 (k-5, f), 짧은 다리 (k-6, f) → (k-6, j) → − 줄 */
function ledCircuit(bb, k) {
  [k, k - 5, k - 6].forEach((c) => bb.tint(c, "bottom"));
  const svg = [resistor(bb.hole(k, "h"), bb.hole(k - 5, "h"), { label: "220Ω" }).svg, led(bb.hole(k - 5, "f"), bb.hole(k - 6, "f"), "#e03131").svg];
  // − 줄(바깥)로: 그 열 x 로 + 줄 구멍 사이를 지나 − 줄 높이에서 옆 구멍으로 (+ 구멍 위를 지나지 않게)
  const jh = bb.hole(k - 6, "j"), minus = bb.rail("bottom", "-", k - 6);
  const jumper = mmWire(jh, minus, C.black, [{ x: jh.x, y: minus.y }], "orth");
  return { svg, jumper, signalHole: bb.hole(k, "j"), cols: { sig: k, anode: k - 5, cathode: k - 6 } };
}

/* ───── ESP32 Plus ───── */
function plus() {
  const bb = breadboard({ x: 78, y: 8, cols: 26, rails: { top: false, bottom: true } });
  const b = makePlus({ x: 78, y: bb.y + bb.h + 24 });
  const parts = [], wires = [], used = [];
  // (미션) LED: io26 → 22번 줄
  const circ = ledCircuit(bb, 22);
  parts.push(bb.svg, ...circ.svg);
  const io26 = b.gpio(26), gTop = b.power("GND");
  wires.push(mfWire(io26, circ.signalHole, C.orange), mfWire(gTop, bb.rail("bottom", "-", bb.nearestCol(gTop.x, true)), C.black), circ.jumper);
  used.push(io26, gTop);
  // RFID: 보드 오른쪽 → I2C 묶음 첫 줄
  const r = rfid(508, b.lane.bottom + 18, { titleAt: { x: 573, y: b.lane.bottom + 146 } });
  parts.push(r.svg);
  const bus = b.i2c(0);
  const lane = { GND: b.lane.top + 3, VCC: b.lane.top + 8, SDA: b.lane.top + 13, SCL: b.lane.top + 18 };
  const via = (k) => [{ x: r.pins[k].x, y: lane[k] }, { x: bus[k].x, y: lane[k] }];
  wires.push(ffWire(r.pins.GND, bus.GND, C.black, via("GND"), "orth"), ffWire(r.pins.VCC, bus.VCC, C.red, via("VCC"), "orth"), ffWire(r.pins.SDA, bus.SDA, C.blue, via("SDA"), "orth"), ffWire(r.pins.SCL, bus.SCL, C.purple, via("SCL"), "orth"));
  used.push(bus.GND, bus.VCC, bus.SDA, bus.SCL);
  // 서보: 플러그를 ANALOG io4 줄에 그대로
  const sv = b.triple(4);
  parts.push(servo(8, sv.S.y - 22, [sv.G, sv.V, sv.S], { titleAt: { x: 40, y: sv.S.y + 42 } }).svg);
  used.push(sv.G, sv.V, sv.S);
  const rows = [
    { colors: [C.black, C.red], part: "RFID GND · VCC", to: "I2C GND · 5V" },
    { colors: [C.blue, C.purple], part: "RFID SDA · SCL", to: "I2C SDA · SCL" },
    { colors: [C.brown, C.red, C.orange], part: "서보 플러그", to: "io4 줄 G · V · S" },
    { color: C.orange, part: "(미션) io26", to: `${circ.cols.sig}번 줄 → 220Ω 저항 → ${circ.cols.anode}번 줄 LED 긴 다리(+)` },
    { color: C.black, part: `LED 짧은 다리(−) ${circ.cols.cathode}번 줄`, to: "− 줄 → GND" },
  ];
  const table = connectionTable(b.bounds.y + b.bounds.h + 34, "이렇게 꽂아요 — RFID · 서보는 보드에 바로, LED 만 브레드보드에", rows, "plus");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 기본 보드 ───── */
function devkit() {
  const bb = breadboard({ x: 96, y: 8, cols: 21, rails: { top: false, bottom: true } });
  // 서보는 브레드보드와 보드 사이 오른쪽 빈자리에 (플러그 오른쪽)
  const svY = bb.y + bb.h + 22;
  const b = makeDevkit({ x: 110, y: svY + 76 });
  const parts = [], wires = [], used = [];
  const r = (sign, c) => bb.rail("bottom", sign, c);
  // 보드 VIN · GND → + − 줄, (미션) LED: D26 → 11번 줄
  const vin = b.power("5V"), gTop = b.power("GND", 0), d26 = b.gpio(26);
  const circ = ledCircuit(bb, 11);
  parts.push(bb.svg, ...circ.svg);
  // VIN → + 줄(안쪽): − 줄 구멍 사이로 올라와 + 줄 높이에서 옆 구멍으로
  const pVin = r("+", bb.nearestCol(vin.x, true));
  wires.push(mfWire(vin, pVin, C.red, [{ x: vin.x, y: pVin.y }], "orth"), mfWire(gTop, r("-", bb.nearestCol(gTop.x, true)), C.black));
  wires.push(mfWire(d26, circ.signalHole, C.orange), circ.jumper);
  used.push(vin, gTop, d26);
  // 서보: 브레드보드 아래 오른쪽. 플러그(왼쪽, 위에서 G · V · S)의 갈색 G · 빨강 V 는 왼쪽으로 나와 위 − + 줄로,
  //   주황 S 는 아래로 나와 서보 밑을 지나 보드 오른쪽 바깥 길로 D4
  const s = servoWithPlug(520, svY, { plugSide: "left", titleAt: { x: 553, y: svY - 10 } });
  parts.push(s.svg);
  const sc = 21, colX = (c) => bb.hole(c, "a").x;
  const pR = r("+", sc), pG = r("-", sc);
  wires.push(mmWire(s.pins.G, pG, C.black, [{ x: pG.x, y: s.pins.G.y }], "orth"));
  wires.push(mmWire(s.pins.V, pR, C.red, [{ x: colX(sc), y: s.pins.V.y }, { x: colX(sc), y: pR.y }], "orth"));
  const d4 = b.gpio(4);
  const outY = b.bounds.y + b.bounds.h + 14;
  wires.push(mfWire(d4, s.pins.S, C.yellow, [{ x: d4.x, y: outY }, { x: 630, y: outY }, { x: 630, y: svY + 64 }, { x: s.pins.S.x, y: svY + 64 }], "orth"));
  used.push(d4);
  // RFID: 보드 아래, 3V3 · 아래 GND · D21 · D22 에 바로
  const rf = rfid(150, outY + 76, { titleAt: { x: 138, y: outY + 130, anchor: "end" } });
  parts.push(rf.svg);
  const v33 = b.power("3V3"), gBot = b.power("GND", 1), sda = b.gpio(21), scl = b.gpio(22);
  const ty = (k) => outY + { GND: 10, VCC: 20, SDA: 30, SCL: 40 }[k];
  wires.push(ffWire(rf.pins.VCC, v33, C.red, [{ x: rf.pins.VCC.x, y: ty("VCC") }, { x: v33.x, y: ty("VCC") }], "orth"));
  wires.push(ffWire(rf.pins.GND, gBot, C.black, [{ x: rf.pins.GND.x, y: ty("GND") }, { x: gBot.x, y: ty("GND") }], "orth"));
  wires.push(ffWire(rf.pins.SDA, sda, C.blue, [{ x: rf.pins.SDA.x, y: ty("SDA") }, { x: sda.x, y: ty("SDA") }], "orth"));
  wires.push(ffWire(rf.pins.SCL, scl, C.purple, [{ x: rf.pins.SCL.x, y: ty("SCL") }, { x: scl.x, y: ty("SCL") }], "orth"));
  used.push(v33, gBot, sda, scl);
  const rows = [
    { color: C.red, part: "VIN · 서보 빨강", to: "+ 줄" },
    { color: C.black, part: "GND · 서보 갈색 · LED 짧은 다리", to: "− 줄" },
    { color: C.yellow, part: "서보 주황(신호)", to: d4.label },
    { colors: [C.red, C.black], part: "RFID VCC · GND", to: "3V3 · GND" },
    { colors: [C.blue, C.purple], part: "RFID SDA · SCL", to: "D21 · D22" },
    { color: C.orange, part: "(미션) D26", to: `${circ.cols.sig}번 줄 → 220Ω 저항 → ${circ.cols.anode}번 줄 LED 긴 다리(+), 짧은 다리 ${circ.cols.cathode}번 줄` },
  ];
  const table = connectionTable(rf.pins.GND.y + 150, "이렇게 꽂아요 — 5V 는 브레드보드 + 줄로 나눠 써요", rows, "devkit");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit): RFID 는 I2C 헤더, 서보는 P4 기둥에 플러그째, 점퍼 5V ───── */
function expansion() {
  const bb = breadboard({ x: 100, y: 8, cols: 26, rails: { top: false, bottom: false } });
  const b = makeExpansion({ x: 22, y: bb.y + bb.h + 30, jumper: "5V" });
  const parts = [], wires = [], used = [];
  const Y = b.bounds.y;
  // (미션) LED: P26 칸 S 핀 → 바로 위 열, 짧은 다리 줄 → 가장 가까운 G 핀 (1장과 같은 꼴, 선 둘)
  const p26 = b.gpio(26);
  const circ = ledToG(bb, Math.round((p26.x - (bb.x + 28)) / 16) + 1);
  const gnd = b.ground(circ.cathodeHole, { side: "top", avoid: [p26] });
  parts.push(bb.svg, ...circ.svg);
  wires.push(mfWire(p26, circ.signalHole, C.orange), mfWire(gnd, circ.cathodeHole, C.black));
  used.push(p26, gnd);
  // RFID: 보드 아래, 핀이 위로 — 핀 자리가 I2C 헤더 네 핀과 같은 x. 선은 바깥 줄(UART) 핀 사이 틈으로 올라가 옆에서 꽂는다
  const bus = b.i2c(0);
  const r = rfid(bus.GND.x - 35, Y + 388, { titleAt: { x: bus.GND.x - 47, y: Y + 443, anchor: "end" } });
  parts.push(r.svg);
  const color = { GND: C.black, VCC: C.red, SDA: C.blue, SCL: C.purple };
  for (const k of ["GND", "VCC", "SDA", "SCL"]) {
    const p = bus[k], from = r.pins[k], seam = p.x - 9.9, lane = Y + 352;
    wires.push(ffWire(from, p, color[k], [{ x: from.x, y: lane }, { x: seam, y: lane }, { x: seam, y: p.y }], "orth"));
    used.push(p);
  }
  // 서보: 4번 칸(아래 줄)의 G · V · S 에 플러그 그대로
  const sv = b.triple(4);
  parts.push(columnServo(sv, { gap: 84, titleSide: "right" }).svg);
  used.push(sv.G, sv.V, sv.S);
  const c = circ.cols;
  const rows = [
    { colors: [C.black, C.red], part: "RFID GND · VCC", to: "I2C 헤더 GND · VCC" },
    { colors: [C.blue, C.purple], part: "RFID SDA · SCL", to: "I2C 헤더 D21 · D22" },
    { colors: [C.brown, C.red, C.orange], part: "서보 플러그", to: "아래 줄 P4 칸 G · V · S (V 는 점퍼 5V)" },
    { color: C.orange, part: "(미션) P26 칸 S 핀", to: `${c.sig}번 줄 → 220Ω 저항 → ${c.anode}번 줄 LED 긴 다리(+)` },
    { color: C.black, part: `LED 짧은 다리(−) ${c.cathode}번 줄`, to: `위 줄 ${gnd.label} 핀 (검정 G 는 모두 GND)` },
  ];
  const table = connectionTable(Y + 520, "이렇게 꽂아요 — RFID · 서보는 보드에 바로, LED 만 브레드보드에", rows, b.legend);
  const title = `확장 보드(ESP32 38핀 확장 보드 + DevKit) 출입 통제 배선도: 이번 수업은 JUMP 점퍼를 5V 쪽으로. RFID 모듈 GND · VCC · SDA · SCL 은 F-F 듀폰선으로 I2C 헤더의 GND · VCC · D21 · D22 에 바로. 서보 모터 플러그는 아래 줄 P4 칸에 갈색 G, 빨강 V, 주황 S 가 맞도록 그대로. 미션 LED 는 보드 위 브레드보드에: 위 줄 P26 칸 S 핀 → ${c.sig}번 줄 → 220Ω 저항 → ${c.anode}번 줄 LED 긴 다리(+), 짧은 다리(−) ${c.cathode}번 줄 → 위 줄 ${gnd.label} 핀(검정 G 핀은 모두 GND)`;
  return svgDoc("arx", title, compose(b.draw(used), parts, wires, [table.svg]), table.bottom);
}

const T = {
  plus: "출입 통제 배선도(ESP32 Plus 확장 보드): RFID 모듈 GND · VCC · SDA · SCL 은 F-F 듀폰선으로 보드 I2C 묶음 첫 줄의 GND · 5V · SDA(21) · SCL(22) 에 바로. 서보 모터 플러그는 ANALOG 묶음 io4 줄에 갈색 G, 빨강 V, 주황 S 가 맞도록 그대로. 미션 LED 는 보드 위 브레드보드에: io26 → 22번 줄 → 220Ω 저항 → 17번 줄 LED 긴 다리(+), 짧은 다리(−) 16번 줄 → 점퍼선 → − 줄 → 보드 GND",
  devkit: "기본 보드(ESP32 DevKit 38핀) 출입 통제 배선도: 보드 VIN(5V) · GND 를 보드 위 브레드보드 + − 줄에 잇고, 서보 빨강은 + 줄, 갈색은 − 줄, 주황(신호)은 D4. RFID VCC 는 3V3, GND 는 GND, SDA 는 D21, SCL 은 D22 에 F-F 듀폰선으로 바로. 미션 LED: D26 → 11번 줄 → 220Ω 저항 → 6번 줄 LED 긴 다리(+), 짧은 다리(−) 5번 줄 → 점퍼선 → − 줄",
};

export default {
  "wiring-rfid-servo.svg": {
    plus: () => { const r = plus(); return svgDoc("ar", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("ark", T.devkit, r.body, r.height); },
    expansion,
  },
};
