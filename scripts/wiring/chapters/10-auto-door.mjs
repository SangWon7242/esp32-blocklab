// 융합 F3 "다가가면 열리는 자동문" — 초음파(Trig 13 · Echo 12), OLED(I2C 21 · 22), 서보(4)
// Echo 는 5V 신호라 브레드보드의 전압 나누기(10kΩ 세 개, echo-divider.mjs)를 거쳐 12번으로.
// 확장 보드 판: 서보가 P4 칸 V 줄(점퍼로 정하는 전압)을 쓰므로 이 수업은 점퍼를 5V 쪽으로 (두 그림 모두).
import { COLORS as C, compose, connectionTable, ffWire, mfWire, mmWire, note, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { columnServo, makeExpansion } from "../boards/expansion.mjs";
import { breadboard, oled, servo, servoWithPlug, ultrasonic } from "../parts.mjs";
import { echoDivider, echoRows } from "../echo-divider.mjs";

/*
 * 배치 (400칸 브레드보드, 526.6 × 350.2): 초음파 센서는 맨 위 왼쪽(핀이 아래로), 그 아래 브레드보드, 맨 아래 보드.
 *   전압 나누기는 브레드보드 아래 칸(f~j): 센서 Echo · GND 는 위에서 내려와 f 칸에, 보드 핀 선은 아래에서 j 칸에.
 *   센서 VCC · Trig 는 브레드보드 왼쪽 바깥 길로 돌아 보드에 바로 (브레드보드 위를 지나지 않게).
 *   위에서 내려오는 선은 그 열 x 로 위 + − 줄 구멍 사이를 지나고, a 칸 위에서 열 사이 틈으로 비켜 구멍 위를 지나지 않는다.
 */
const HOLE = 16;
const SENSOR = { x: 40, y: 20 };
const BB_Y = 166;

/** 초음파 센서: 맨 위 왼쪽, 이름은 오른쪽에 */
const sensor = () => ultrasonic(SENSOR.x, SENSOR.y, { titleAt: { x: SENSOR.x + 164, y: SENSOR.y + 34, anchor: "start" } });

/** 센서 핀 → 브레드보드 f 칸 (위에서): laneY 로 그 열까지 → 위 + − 줄 구멍 사이 → a 칸 위에서 옆 틈(side −1 왼쪽 · +1 오른쪽)으로 → f 높이에서 옆으로 꽂기 */
function aboveToF(from, bb, col, color, laneY, side) {
  const h = bb.hole(col, "f"), ax = h.x + (side * HOLE) / 2, jy = bb.y + 60;
  return mfWire(from, h, color, [{ x: from.x, y: laneY }, { x: h.x, y: laneY }, { x: h.x, y: jy }, { x: ax, y: jy }, { x: ax, y: h.y }], "orth");
}
/** 보드 핀 → 브레드보드 j 칸 (아래에서): 열이 핀 바로 위가 아니면 브레드보드 아래 laneY 에서 옮겨 간다 */
function belowToJ(pin, bb, col, color, laneY) {
  const h = bb.hole(col, "j");
  return Math.abs(pin.x - h.x) < 4 ? mfWire(pin, h, color) : mfWire(pin, h, color, [{ x: pin.x, y: laneY }, { x: h.x, y: laneY }], "orth");
}
/** 센서 핀 → 보드 핀 (F-F): 센서 아래 y1 에서 왼쪽 바깥 길 mx 로, 내려와 보드 위 y2 에서 핀 위로 */
const around = (from, to, color, mx, y1, y2) => ffWire(from, to, color, [{ x: from.x, y: y1 }, { x: mx, y: y1 }, { x: mx, y: y2 }, { x: to.x, y: y2 }], "orth");
/** "브레드보드" 글자: 브레드보드 위 오른쪽 끝 */
const bbNote = (bb) => note(bb.x + bb.w - 8, bb.y - 10, "브레드보드", "end", 13);
/** 전압 나누기 설명 (그림 제목용) */
const divText = (d, pin, gnd) => `Echo → 브레드보드 ${d.echo}번 줄 → 10kΩ 저항 두 개(나란히) → ${d.mid}번 줄 → ${pin}, ${d.mid}번 줄 → 10kΩ 저항 하나 → ${d.gnd}번 줄 ← 초음파 GND · ${gnd}`;

/** 센서 아래 · 보드 위의 공통 선 넷: VCC · Trig 는 왼쪽 바깥 길로 보드에, Echo · GND 는 f 칸으로 */
function sensorWires(u, bb, div, t, boardTop, { echoSide, gndSide, gnd = true }) {
  const y0 = u.pins.VCC.y;
  const w = [
    around(u.pins.VCC, t.VCC, C.red, 22, y0 + 10, boardTop - 8),
    around(u.pins.Trig, t.Trig, C.yellow, 36, y0 + 18, boardTop - 16),
    aboveToF(u.pins.Echo, bb, div.cols.echo, C.green, y0 + 18, echoSide),
  ];
  if (gnd) w.push(aboveToF(u.pins.GND, bb, div.cols.gnd, C.black, y0 + 10, gndSide));
  return w;
}

/* ───── ESP32 Plus: 모듈은 보드에 바로, Echo 만 브레드보드(저항 셋)를 거친다 ───── */
function plus(which) {
  const u = sensor();
  const bb = breadboard({ x: 109, y: BB_Y });
  // GND 줄(8번)은 보드 GND 바로 위, 가운데 줄(11번) · Echo 줄(14번)은 그 오른쪽
  const div = echoDivider(bb, 8, { order: "gnd-first", sensorFrom: "above" });
  const b = makePlus({ x: 96, y: bb.y + bb.h + 44 });
  const BY = b.bounds.y;
  const parts = [], wires = [], used = [];
  parts.push(bb.svg, ...div.svg, u.svg, bbNote(bb));
  const t = { VCC: b.power("5V"), GND: b.power("GND"), Trig: b.gpio(13), Echo: b.gpio(12) };
  wires.push(...sensorWires(u, bb, div, t, BY, { echoSide: 1, gndSide: -1 }));
  wires.push(belowToJ(t.Echo, bb, div.cols.mid, C.purple, bb.y + bb.h + 10), belowToJ(t.GND, bb, div.cols.gnd, C.black, bb.y + bb.h + 10));
  used.push(t.VCC, t.GND, t.Trig, t.Echo);
  const rows = [
    { color: C.red, part: "초음파 VCC", to: "5V" }, { color: C.yellow, part: "초음파 Trig", to: t.Trig.label },
    ...echoRows(div, { echoColor: C.green, pinColor: C.purple, gndColor: C.black, pinLabel: t.Echo.label, gndLabel: "보드 GND" }),
  ];
  if (which === "door") {
    const o = oled(528, BY + 162);
    const bus = b.i2c(0);
    const lane = { GND: b.lane.top + 3, VCC: b.lane.top + 8, SDA: b.lane.top + 13, SCL: b.lane.top + 18 };
    const via = (k) => [{ x: o.pins[k].x, y: lane[k] }, { x: bus[k].x, y: lane[k] }];
    wires.push(ffWire(o.pins.GND, bus.GND, C.black, via("GND"), "orth"), ffWire(o.pins.VCC, bus.VCC, C.red, via("VCC"), "orth"), ffWire(o.pins.SDA, bus.SDA, C.blue, via("SDA"), "orth"), ffWire(o.pins.SCL, bus.SCL, C.purple, via("SCL"), "orth"));
    used.push(bus.GND, bus.VCC, bus.SDA, bus.SCL);
    const sv = b.triple(4);
    parts.push(o.svg, servo(14, BY + 234, [sv.G, sv.V, sv.S]).svg);
    used.push(sv.G, sv.V, sv.S);
    rows.push({ colors: [C.black, C.red], part: "OLED GND · VCC", to: "I2C GND · 5V" }, { colors: [C.blue, C.purple], part: "OLED SDA · SCL", to: "I2C SDA · SCL" }, { colors: [C.brown, C.red, C.orange], part: "서보 플러그", to: "io4 줄 G·V·S" });
  }
  const table = connectionTable(BY + 312, "이렇게 꽂아요 — Echo 는 저항 셋을 거쳐 보드로", rows, "plus");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom, cols: div.cols };
}

/* ───── 기본 보드(DevKit 38핀): 초음파 센서만 — 모듈은 F-F 로 바로 ───── */
function devkit() {
  const u = sensor();
  const bb = breadboard({ x: 95, y: BB_Y });
  // GND 줄(7번)은 보드 GND 바로 위, 가운데 줄(10번) · Echo 줄(13번)은 그 오른쪽
  const div = echoDivider(bb, 7, { order: "gnd-first", sensorFrom: "above" });
  const b = makeDevkit({ x: 95, y: bb.y + bb.h + 44 });
  const parts = [], wires = [], used = [];
  parts.push(bb.svg, ...div.svg, u.svg, bbNote(bb));
  const t = { VCC: b.power("5V"), GND: b.power("GND", 0), Trig: b.gpio(13), Echo: b.gpio(12) };
  wires.push(...sensorWires(u, bb, div, t, b.bounds.y, { echoSide: 1, gndSide: -1 }));
  wires.push(belowToJ(t.Echo, bb, div.cols.mid, C.purple, bb.y + bb.h + 10), belowToJ(t.GND, bb, div.cols.gnd, C.black, bb.y + bb.h + 10));
  used.push(t.VCC, t.GND, t.Trig, t.Echo);
  const rows = [
    { color: C.red, part: "초음파 VCC", to: t.VCC.label }, { color: C.yellow, part: "초음파 Trig", to: t.Trig.label },
    ...echoRows(div, { echoColor: C.green, pinColor: C.purple, gndColor: C.black, pinLabel: t.Echo.label, gndLabel: "보드 GND" }),
  ];
  const table = connectionTable(b.bounds.y + b.bounds.h + 40, "이렇게 꽂아요 — Echo 는 저항 셋을 거쳐 보드로", rows, "devkit");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom, cols: div.cols };
}

/**
 * 자동문(기본 보드): VIN(5V) 하나를 초음파 · 서보가 나눠 쓴다 → 보드 바로 위에 + − 줄 띠.
 * 위에서부터 초음파 센서 → 전압 나누기 브레드보드 → (오른쪽에 서보) → + − 줄 띠 → 보드 → OLED.
 * 띠의 + 는 위 줄, − 는 아래 줄: 위에서 − 로(아래에서 + 로) 가는 선은 다른 줄 구멍 사이(열 x)로 지나 그 높이에서 옆으로 꽂는다.
 */
function devkitDoor() {
  const u = sensor();
  const bb = breadboard({ x: 100, y: BB_Y });
  // Echo 줄(6번) · 가운데 줄(9번, D12 바로 위) · GND 줄(12번)
  const div = echoDivider(bb, 6, { order: "echo-first", sensorFrom: "above" });
  const bbBottom = bb.y + bb.h;
  const sy = bbBottom + 14; // 서보
  const strip = breadboard({ x: 100, y: sy + 92, railsOnly: true });
  const SY = strip.y, SB = strip.y + strip.h;
  const b = makeDevkit({ x: 110, y: SB + 36 });
  const BY = b.bounds.y;
  const parts = [], wires = [], used = [];
  parts.push(strip.svg, bb.svg, ...div.svg, u.svg, bbNote(bb));
  const r = (sign, c) => strip.rail("top", sign, c);
  const colX = (c) => bb.hole(c, "a").x;
  /** 위에서 − 줄로: 열 c 의 x 로 + 줄 구멍 사이를 지나 − 줄 높이에서 옆 구멍(c 열의 − 구멍)으로 */
  const downToMinus = (pts, c) => { const h = r("-", c); return [...pts, { x: colX(c), y: pts.at(-1).y }, { x: colX(c), y: h.y }]; };
  const vin = b.power("5V"), gndTop = b.power("GND", 0), trig = b.gpio(13), echo = b.gpio(12);
  // 보드 VIN → + 줄 1번 구멍 (− 줄 구멍 왼쪽 바깥으로 올라와 옆으로), GND → − 줄, D12 → 가운데 줄 j 칸 (띠의 구멍 사이로 곧게)
  const pVin = r("+", 1);
  wires.push(mfWire(vin, pVin, C.red, [{ x: vin.x, y: pVin.y }], "orth"));
  wires.push(mfWire(gndTop, r("-", bb.nearestCol(gndTop.x, true)), C.black));
  wires.push(belowToJ(echo, bb, div.cols.mid, C.purple, SB + 12));
  // 초음파: VCC · GND 는 왼쪽 바깥 길로 내려와 + − 줄에, Trig 는 같은 길로 내려와 띠의 구멍 사이로 D13 에, Echo 는 f 칸
  const y0 = u.pins.VCC.y;
  wires.push(mfWire(u.pins.VCC, r("+", 2), C.red, [{ x: u.pins.VCC.x, y: y0 + 10 }, { x: 18, y: y0 + 10 }, { x: 18, y: SY - 14 }, { x: r("+", 2).x, y: SY - 14 }], "orth"));
  const tx = colX(bb.nearestCol(trig.x));
  wires.push(ffWire(u.pins.Trig, trig, C.yellow, [{ x: u.pins.Trig.x, y: y0 + 18 }, { x: 32, y: y0 + 18 }, { x: 32, y: SY - 22 }, { x: tx, y: SY - 22 }, { x: tx, y: SB + 12 }, { x: trig.x, y: SB + 12 }], "orth"));
  const gS = bb.nearestCol(gndTop.x, true) + 1;
  wires.push(mfWire(u.pins.GND, r("-", gS), C.black, downToMinus([{ x: u.pins.GND.x, y: y0 + 26 }, { x: 46, y: y0 + 26 }, { x: 46, y: SY - 30 }], gS), "orth"));
  wires.push(aboveToF(u.pins.Echo, bb, div.cols.echo, C.green, y0 + 10, -1));
  // 전압 나누기의 GND 줄 → 바로 아래 − 줄
  const gc = div.cols.gnd;
  wires.push(mmWire(div.holes.gndBoard, r("-", gc), C.black, [{ x: colX(gc), y: r("-", gc).y }], "orth"));
  used.push(vin, gndTop, trig, echo);
  // 서보: 브레드보드와 띠 사이 오른쪽. 플러그(왼쪽, 위에서 G · V · S)의 갈색 G · 빨강 V 는 왼쪽으로 나와 띠의 − + 줄,
  //   주황 S 는 아래로 나와 서보 밑을 지나 오른쪽 바깥 길로 D4
  const s = servoWithPlug(512, sy, { plugSide: "left", titleAt: { x: 545, y: sy + 62 } });
  parts.push(s.svg);
  const pS = r("+", 21);
  wires.push(mmWire(s.pins.V, pS, C.red, [{ x: pS.x, y: s.pins.V.y }], "orth"));
  wires.push(mmWire(s.pins.G, r("-", 20), C.black, downToMinus([{ x: s.pins.G.x, y: s.pins.G.y }], 20), "orth"));
  const d4 = b.gpio(4);
  wires.push(mfWire(d4, s.pins.S, C.orange, [{ x: d4.x, y: BY + 170 }, { x: 633, y: BY + 170 }, { x: 633, y: sy + 76 }, { x: s.pins.S.x, y: sy + 76 }], "orth"));
  used.push(d4);
  // OLED: 보드 아래, 3V3 · 아래 GND 에 바로, SDA·SCL → D21·D22
  const o = oled(20, BY + 208, { titleAt: { x: 74, y: BY + 336 } });
  parts.push(o.svg);
  const v33 = b.power("3V3"), gndBot = b.power("GND", 1), sda = b.gpio(21), scl = b.gpio(22);
  wires.push(ffWire(o.pins.VCC, v33, C.red, [{ x: o.pins.VCC.x, y: BY + 156 }, { x: v33.x, y: BY + 156 }], "orth"));
  wires.push(ffWire(o.pins.GND, gndBot, C.black, [{ x: o.pins.GND.x, y: BY + 148 }, { x: gndBot.x, y: BY + 148 }], "orth"));
  wires.push(ffWire(o.pins.SDA, sda, C.blue, [{ x: o.pins.SDA.x, y: BY + 180 }, { x: sda.x, y: BY + 180 }], "orth"));
  wires.push(ffWire(o.pins.SCL, scl, C.purple, [{ x: o.pins.SCL.x, y: BY + 188 }, { x: scl.x, y: BY + 188 }], "orth"));
  used.push(v33, gndBot, sda, scl);
  const rows = [
    { color: C.red, part: "VIN · 초음파 VCC · 서보 빨강", to: "+ 줄" },
    { color: C.black, part: "GND · 초음파 GND · 서보 갈색", to: "− 줄" },
    { color: C.yellow, part: "초음파 Trig", to: trig.label },
    { color: C.green, part: "초음파 Echo", to: `브레드보드 ${div.cols.echo}번 줄 → 10kΩ 두 개(나란히) → ${div.cols.mid}번 줄` },
    { color: C.purple, part: echo.label, to: `${div.cols.mid}번 줄 (나란한 10kΩ 둘과 10kΩ 하나 사이)` },
    { color: C.black, part: `${div.cols.mid}번 줄 → 10kΩ 하나 → ${div.cols.gnd}번 줄`, to: "− 줄" },
    { color: C.orange, part: "서보 주황(신호)", to: d4.label },
    { colors: [C.red, C.black], part: "OLED VCC · GND", to: "3V3 · GND" },
    { colors: [C.blue, C.purple], part: "OLED SDA · SCL", to: "D21 · D22" },
  ];
  const table = connectionTable(BY + 356, "이렇게 꽂아요 — 5V 는 브레드보드 + 줄로 나눠 써요", rows, "devkit");
  const stripNote = note(strip.x + strip.w - 8, SB + 14, "브레드보드 + − 줄", "end", 13);
  return { body: compose(b.draw(used), parts, wires, [table.svg, stripNote]), height: table.bottom, cols: div.cols };
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit): 모듈은 F-F 로 S 핀에 바로, 서보는 P4 기둥에 플러그째, 점퍼 5V ───── */
function expansion(which) {
  const u = sensor();
  const bb = breadboard({ x: 109, y: BB_Y });
  // Echo 줄(19번) · 가운데 줄(22번) · GND 줄(25번, 위 줄 SVP 칸 G 핀 바로 위)
  const div = echoDivider(bb, 19, { order: "echo-first", sensorFrom: "above" });
  const b = makeExpansion({ x: 22, y: bb.y + bb.h + 44, jumper: "5V" });
  const BY = b.bounds.y;
  const parts = [], wires = [], used = [];
  parts.push(bb.svg, ...div.svg, u.svg, bbNote(bb));
  const t = { VCC: b.power("5V"), Trig: b.gpio(13), Echo: b.gpio(12) };
  // 전압 나누기 GND 줄 → 가까운 G 핀 (검정 G 는 모두 GND). EN 칸은 S 핀(리셋)에 잘못 꽂으면 보드가 멈춰 있으니 건너뛴다
  t.GND = b.ground(div.holes.gndBoard, { side: "top", avoid: [t.VCC, t.Trig, t.Echo, "top:EN:S"] });
  wires.push(...sensorWires(u, bb, div, t, BY, { echoSide: -1, gndSide: 1 }));
  wires.push(belowToJ(t.Echo, bb, div.cols.mid, C.purple, bb.y + bb.h + 10), belowToJ(t.GND, bb, div.cols.gnd, C.black, bb.y + bb.h + 10));
  used.push(t.VCC, t.GND, t.Trig, t.Echo);
  const rows = [
    { color: C.red, part: "초음파 VCC", to: "위 줄 5V 칸 S" }, { color: C.yellow, part: "초음파 Trig", to: `${t.Trig.label} 칸 S` },
    ...echoRows(div, { echoColor: C.green, pinColor: C.purple, gndColor: C.black, pinLabel: `${t.Echo.label} 칸 S`, gndLabel: `위 줄 ${t.GND.label}` }),
  ];
  let bottom = b.bounds.y + b.bounds.h + 12;
  if (which === "door") {
    // OLED: I2C 헤더 안쪽 줄. 선은 바깥 줄(UART) 핀 사이 틈으로 올라가 옆에서 꽂는다 (UART 핀 위를 지나지 않게)
    const bus = b.i2c(0);
    const o = oled(110, BY + 388, { titleAt: { x: 98, y: BY + 444, anchor: "end" } });
    parts.push(o.svg);
    const lanes = { GND: BY + 362, VCC: BY + 354, SDA: BY + 338, SCL: BY + 346 };
    const color = { GND: C.black, VCC: C.red, SDA: C.blue, SCL: C.purple };
    for (const k of ["GND", "VCC", "SDA", "SCL"]) {
      const p = bus[k], from = o.pins[k], seam = p.x - 9.9;
      wires.push(ffWire(from, p, color[k], [{ x: from.x, y: lanes[k] }, { x: seam, y: lanes[k] }, { x: seam, y: p.y }], "orth"));
      used.push(p);
    }
    // 서보: 4번 칸(아래 줄)의 G · V · S 에 플러그 그대로
    const sv = b.triple(4);
    parts.push(columnServo(sv, { gap: 84 }).svg);
    used.push(sv.G, sv.V, sv.S);
    rows.push(
      { colors: [C.black, C.red], part: "OLED GND · VCC", to: "I2C 헤더 GND · VCC" }, { colors: [C.blue, C.purple], part: "OLED SDA · SCL", to: "I2C 헤더 D21 · D22" },
      { colors: [C.brown, C.red, C.orange], part: "서보 플러그", to: "P4 칸 G · V · S (V 는 점퍼 5V)" },
    );
    bottom = BY + 526;
  }
  const table = connectionTable(bottom, "이렇게 꽂아요 — Echo 는 저항 셋을 거쳐 보드로", rows, b.legend);
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom, cols: div.cols, gndLabel: t.GND.label };
}

const T = {
  doorPlus: (d) => `자동문 배선도(ESP32 Plus 확장 보드): 초음파 센서 VCC 는 보드 위쪽 5V, Trig 는 io13 에 F-F 듀폰선으로 바로(브레드보드 왼쪽 바깥으로 돌아서). ${divText(d, "12번 핀", "보드 GND")}. OLED 화면 GND·VCC·SDA·SCL 은 보드 I2C 묶음의 GND·5V·SDA·SCL 에. 서보 모터 플러그는 ANALOG 묶음 io4 줄에 갈색 G, 빨강 V, 주황 S 가 맞도록 그대로 꽂기`,
  doorDevkit: (d) => `기본 보드(ESP32 DevKit 38핀) 자동문 배선도: 보드 VIN(5V)과 GND 를 보드 바로 위 브레드보드 + − 줄에 잇고, 초음파 센서 VCC 와 서보 빨강은 + 줄, 초음파 GND 와 서보 갈색은 − 줄. 초음파 Trig 는 D13. Echo 는 브레드보드 ${d.echo}번 줄 → 10kΩ 저항 두 개(나란히) → ${d.mid}번 줄 → D12, ${d.mid}번 줄 → 10kΩ 저항 하나 → ${d.gnd}번 줄 → − 줄. 서보 주황은 D4. OLED VCC 는 3V3, GND 는 GND, SDA 는 D21, SCL 은 D22`,
  ultraPlus: (d) => `초음파 센서 배선도(ESP32 Plus 확장 보드): VCC 는 보드 위쪽 5V, Trig 는 io13 에 F-F 듀폰선으로 바로(브레드보드 왼쪽 바깥으로 돌아서). ${divText(d, "12번 핀", "보드 GND")}`,
  doorExpansion: (d, g) => `확장 보드(ESP32 38핀 확장 보드 + DevKit) 자동문 배선도: 이번 수업은 JUMP 점퍼를 5V 쪽으로. 초음파 센서 VCC 는 위 줄 5V 칸 S 핀, Trig 는 P13 칸 S 핀에 F-F 듀폰선으로 바로(브레드보드 왼쪽 바깥으로 돌아서). ${divText(d, "P12 칸 S 핀", `위 줄 ${g} 핀(검정 G 핀은 모두 GND)`)}. OLED 화면 GND · VCC · SDA · SCL 은 I2C 헤더의 GND · VCC · D21 · D22 에. 서보 모터 플러그는 아래 줄 P4 칸에 갈색 G, 빨강 V, 주황 S 가 맞도록 그대로 꽂기`,
  ultraExpansion: (d, g) => `확장 보드(ESP32 38핀 확장 보드 + DevKit) 초음파 센서 배선도: 이번 수업은 JUMP 점퍼를 5V 쪽으로. VCC 는 위 줄 5V 칸 S 핀, Trig 는 P13 칸 S 핀에 F-F 듀폰선으로 바로(브레드보드 왼쪽 바깥으로 돌아서). ${divText(d, "P12 칸 S 핀", `위 줄 ${g} 핀(검정 G 핀은 모두 GND)`)}`,
  ultraDevkit: (d) => `기본 보드(ESP32 DevKit 38핀) 초음파 센서 배선도: VCC 는 VIN(5V), Trig 는 D13 에 F-F 듀폰선으로 바로(브레드보드 왼쪽 바깥으로 돌아서). ${divText(d, "D12", "보드 GND")}`,
};

export default {
  "wiring-door.svg": {
    plus: () => { const r = plus("door"); return svgDoc("wd", T.doorPlus(r.cols), r.body, r.height); },
    devkit: () => { const r = devkitDoor(); return svgDoc("wdk", T.doorDevkit(r.cols), r.body, r.height); },
    expansion: () => { const r = expansion("door"); return svgDoc("wdx", T.doorExpansion(r.cols, r.gndLabel), r.body, r.height); },
  },
  "wiring-ultrasonic.svg": {
    plus: () => { const r = plus("ultra"); return svgDoc("wu", T.ultraPlus(r.cols), r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wuk", T.ultraDevkit(r.cols), r.body, r.height); },
    expansion: () => { const r = expansion("ultra"); return svgDoc("wux", T.ultraExpansion(r.cols, r.gndLabel), r.body, r.height); },
  },
};
