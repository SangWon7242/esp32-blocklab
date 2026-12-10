// 융합 F13 "보행자 신호등" — 초음파(Trig 13 · Echo 12, 5V), RGB LED 모듈(R G B −: 빨강 27 · 초록 25 · 파랑 26, 저항은 모듈 기판에, S5 와 같은 모듈),
// 수동 부저 + → 16번(ESP32 Plus 에 io15 가 없어 15번에서 옮김 — 25 · 27 · 26 은 RGB 가 써서 다음 빈 핀 16), 서보 신호 4(5V).
// RGB LED 모듈은 브레드보드 오른쪽에 핀이 아래(왼→오 − B G R)를 보게 두고, R · G · B 는 F-F 선으로 보드 핀에 바로,
// − 는 브레드보드와 모듈 사이 틈으로 내려가 아래 − 줄 오른쪽 끝(M-F). 그래서 브레드보드는 아래 + − 줄만 쓴다.
// 초음파 Echo 는 5V 신호라 보드 핀에 바로 잇지 않고 브레드보드 빈 세 줄의 전압 나누기(10kΩ 세 개, echo-divider.mjs)를 거친다:
//   Echo → Echo 줄 → 10kΩ 두 개(나란히) → 가운데 줄 → 12번 핀, 가운데 줄 → 10kΩ 하나 → GND 줄 → 아래 − 줄(점퍼).
// Plus: 브레드보드(14줄)는 보드 위, 초음파는 그 왼쪽. VCC · Trig 는 위 한 줄 5V · io13 에 바로, Echo 는 3번 줄 → 10kΩ 두 개 → 6번 줄 → io12,
//       6번 줄 → 10kΩ 하나 → 9번 줄 → 아래 − 줄. 초음파 GND 도 아래 − 줄. 서보 플러그는 ANALOG io4 줄에 그대로.
//       수동 부저 + 11번 줄 ← io16, − 13번 줄 → 아래 − 줄. 아래 − 줄 ← io14 기둥 G 핀(곧게 올라감).
// DevKit: 5V 핀이 VIN 하나라 초음파 VCC · 서보 빨강 · VIN 을 브레드보드 아래 + 줄(5V)에 모은다.
//       초음파는 브레드보드와 보드 사이: Trig 는 D13 에 F-F 로 바로, VCC · GND 는 + − 줄로,
//       Echo 는 18번 줄 → 10kΩ 두 개(나란히) → 15번 줄 → D12, 15번 줄 → 10kΩ 하나 → 12번 줄 → 아래 − 줄.
//       서보는 보드 아래 왼쪽: 주황 → D4, 빨강 · 갈색 → 보드 왼쪽 바깥 길로 + − 줄 왼쪽 끝.
//       수동 부저는 보드 아래 작은 브레드보드: + ← RX2(16), − ← 아래 줄 오른쪽 끝 GND.
// 확장 보드: 서보 · 초음파 수업이라 점퍼 5V (서보 플러그가 P4 칸 V 줄을 쓴다). 브레드보드는 보드 위 가운데, 초음파는 그 왼쪽.
//       초음파 VCC → 위 줄 5V 칸 S, Trig → P13 칸 S 에 F-F 로 바로. Echo → 3번 줄 → 10kΩ 두 개(나란히) → 6번 줄 → P12 칸 S, 6번 줄 → 10kΩ 하나 → 9번 줄 → 아래 − 줄.
//       초음파 GND → 아래 − 줄(1 · 2번 열 사이로), 위 줄 P14 칸 G(가장 가까운 빈 G 핀) → 아래 − 줄.
//       서보는 플러그째 아래 줄 P4 칸에, 수동 부저(16번 = 아래 줄 P16)는 보드 아래 작은 브레드보드에 (− 다리 → 아래 줄 G 핀).
import { COLORS as C, compose, connectionTable, ffWire, mfWire, mmWire, note, svgDoc, wire } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { columnServo, makeExpansion } from "../boards/expansion.mjs";
import { breadboard, buzzer, servo, servoWithPlug, ultrasonic } from "../parts.mjs";
import { railCol } from "./11-button-touch.mjs";
import { echoDivider, echoRows } from "../echo-divider.mjs";
import { RGB_LANE_STEP, placeBoardBelow, rgbLaneY, rgbModuleRows, rgbModuleSet } from "./rgb-module-kit.mjs";

const MOD_Y = 34;
const BB_RAILS = { top: false, bottom: true };

/** RGB LED 모듈 한 벌 (브레드보드 오른쪽). − 는 틈으로 내려가 아래 − 줄 오른쪽 끝 (M-F) */
function moduleRight(bb, t, laneY) {
  const mx = bb.x + bb.w + 16;
  const hole = bb.rail("bottom", "-", railCol(bb.nearestCol(bb.x + bb.w, true)));
  const gx = bb.x + bb.w + 8, py = MOD_Y + 180;
  return rgbModuleSet({ x: mx, y: MOD_Y, t, laneY, gnd: { hole }, gndVia: [{ x: mx + 43, y: py }, { x: gx, y: py }, { x: gx, y: hole.y }] });
}

/* ───── ESP32 Plus ───── */
function plus() {
  const bb = breadboard({ x: 188, y: 8, cols: 14, rails: BB_RAILS });
  const lY = rgbLaneY(MOD_Y, bb.y + bb.h);
  const b = placeBoardBelow((y) => makePlus({ x: 96, y }), bb.y + bb.h + 52, lY);
  const parts = [bb.svg], wires = [], used = [];
  const top = b.bounds.y, bot = b.bounds.y + b.bounds.h;
  // Echo 전압 나누기: Echo 3번 줄 → 10kΩ 두 개(나란히) → 6번 줄(→ io12) → 10kΩ 하나 → 9번 줄(→ 아래 − 줄)
  const div = echoDivider(bb, 3, { order: "echo-first" });
  // 수동 부저: + 11 · − 13번 줄 (h 칸)
  const bz = { p: 11, m: 13 };
  [bz.p, bz.m].forEach((k) => bb.tint(k, "bottom"));
  parts.push(...div.svg, buzzer(bb.hole(bz.p, "h"), bb.hole(bz.m, "h")).svg);
  wires.push(mmWire(bb.hole(bz.m, "j"), bb.rail("bottom", "-", railCol(bz.m)), C.black, [], "line"));
  wires.push(mmWire(div.holes.gndBoard, bb.rail("bottom", "-", railCol(div.cols.gnd)), C.black, [], "line"));
  const p16 = b.gpio(16);
  wires.push(mfWire(p16, bb.hole(bz.p, "j"), C.orange));
  // 아래 − 줄 ← io14 기둥 G 핀 (곧게 올라가 10번 칸)
  const g14 = b.triple(14).G;
  wires.push(mfWire(g14, bb.rail("bottom", "-", railCol(10)), C.black, [], "line"));
  used.push(p16, g14);

  // RGB LED 모듈: R · G · B → io27 · io25 · io26 (F-F)
  const t = { R: b.gpio(27), G: b.gpio(25), B: b.gpio(26) };
  const rgb = moduleRight(bb, t, lY);
  parts.push(rgb.svg);
  wires.push(...rgb.wires);
  used.push(t.R, t.G, t.B);

  // 초음파: 브레드보드 왼쪽. 선 넷은 브레드보드와 보드 사이 가로 길 넷으로(서로 건너지 않게 GND 가 가장 위, VCC 가 가장 아래)
  const u = ultrasonic(8, 190, { titleAt: { x: 84, y: 174 } });
  parts.push(u.svg);
  const us = { VCC: b.power("5V"), Trig: b.gpio(13), Echo: b.gpio(12) };
  const lane = { GND: top - 43, Echo: top - 33, Trig: top - 23, VCC: top - 13 };
  const turn = (pin, to, y) => [{ x: pin.x, y }, { x: to.x, y }];
  // 초음파 GND → 아래 − 줄 2번 칸 (+ 줄 구멍 사이로 올라가서)
  const ugRail = bb.rail("bottom", "-", 2), gX = (bb.hole(1, "a").x + bb.hole(2, "a").x) / 2;
  wires.push(
    ffWire(u.pins.VCC, us.VCC, C.red, turn(u.pins.VCC, us.VCC, lane.VCC), "orth"),
    ffWire(u.pins.Trig, us.Trig, C.yellow, turn(u.pins.Trig, us.Trig, lane.Trig), "orth"),
    mfWire(u.pins.Echo, div.holes.echo, C.purple, turn(u.pins.Echo, div.holes.echo, lane.Echo), "orth"),
    mfWire(u.pins.GND, ugRail, C.black, [{ x: u.pins.GND.x, y: lane.GND }, { x: gX, y: lane.GND }, { x: gX, y: ugRail.y }], "orth"),
    mfWire(us.Echo, div.holes.pin, C.teal),
  );
  used.push(us.VCC, us.Trig, us.Echo);

  // 서보: 플러그를 ANALOG io4 줄에 그대로
  const sv = b.triple(4);
  parts.push(servo(14, sv.S.y - 22, [sv.G, sv.V, sv.S]).svg);
  used.push(sv.G, sv.V, sv.S);

  const rows = [
    { colors: [C.red, C.yellow], part: "초음파 VCC · Trig", to: "5V · io13 (위 한 줄에 바로)" },
    ...echoRows(div, { echoColor: C.purple, pinColor: C.teal, pinLabel: "io12 핀" }).slice(0, 2),
    { color: C.black, part: `${div.cols.mid}번 줄 → 10kΩ 하나 → ${div.cols.gnd}번 줄`, to: "아래 − 줄 (점퍼)" },
    { color: C.black, part: "초음파 GND", to: "아래 − 줄" },
    { colors: [C.brown, C.red, C.orange], part: "서보 플러그", to: "io4 줄 G · V · S" },
    ...rgbModuleRows(t, (p) => `${p.label} (위 한 줄)`, "아래 − 줄 오른쪽 끝 (M-F 선)"),
    { color: C.orange, part: "io16 핀", to: `${bz.p}번 줄 수동 부저 + 다리 (− 다리 ${bz.m}번 줄 → 아래 − 줄)` },
    { color: C.black, part: "io14 기둥 G 핀", to: "아래 − 줄 (G 는 모두 GND)" },
  ];
  const table = connectionTable(bot + 34, "이렇게 꽂아요 — 초음파 Echo 는 저항 셋을 거쳐 io12 로, RGB LED 모듈은 보드에 바로", rows, "plus");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 기본 보드(DevKit 38핀) ───── */
function devkit() {
  const bb = breadboard({ x: 40, y: 8, cols: 23, rails: BB_RAILS });
  const b = makeDevkit({ x: 110, y: 528 });
  const parts = [bb.svg], wires = [], used = [];
  const R = (s, c) => bb.rail("bottom", s, c);
  const top = b.bounds.y, bot = b.bounds.y + b.bounds.h;

  // Echo 전압 나누기: Echo 18번 줄 → 10kΩ 두 개(나란히) → 15번 줄(→ D12) → 10kΩ 하나 → 12번 줄(→ 아래 − 줄)
  const div = echoDivider(bb, 12);
  parts.push(...div.svg);
  wires.push(mmWire(div.holes.gndBoard, R("-", railCol(div.cols.gnd)), C.black, [], "line"));

  // 초음파: 브레드보드와 보드 사이, Trig 가 D13 바로 위. Echo 는 센서 옆으로 돌아 올라가 18번 줄(+ − 줄 빈칸 열)로,
  // 15번 줄에서 내려온 선이 D12 로
  const u = ultrasonic(122, 340, { titleAt: { x: 198, y: 326 } });
  parts.push(u.svg);
  const yp = u.pins.VCC.y;
  const trig = b.gpio(13), echo = b.gpio(12);
  wires.push(ffWire(u.pins.Trig, trig, C.yellow, [], "line"));
  wires.push(mfWire(u.pins.Echo, div.holes.echo, C.purple, [{ x: u.pins.Echo.x, y: yp + 20 }, { x: div.holes.echo.x, y: yp + 20 }], "orth"));
  wires.push(mfWire(echo, div.holes.pin, C.teal, [{ x: echo.x, y: yp + 30 }, { x: div.holes.pin.x, y: yp + 30 }], "orth"));
  used.push(trig, echo);
  // VCC → 왼쪽으로 돌아 + 줄 4번 칸(아래에서), VIN → 더 낮은 길로 + 줄 3번 칸
  const vccRail = R("+", 4), vinRail = R("+", 3), vin = b.power("5V");
  wires.push(mfWire(u.pins.VCC, vccRail, C.red, [{ x: u.pins.VCC.x, y: yp + 10 }, { x: vccRail.x, y: yp + 10 }], "orth"));
  wires.push(mfWire(vin, vinRail, C.red, [{ x: vin.x, y: top - 8 }, { x: vinRail.x, y: top - 8 }], "orth"));
  used.push(vin);
  // 초음파 GND → 센서 옆으로 돌아 + 줄 구멍 사이(16 · 17번 열 사이)로 − 줄 17번 칸
  const ugRail = R("-", 17), gapX = (bb.hole(16, "a").x + bb.hole(17, "a").x) / 2;
  wires.push(mfWire(u.pins.GND, ugRail, C.black, [{ x: u.pins.GND.x, y: yp + 10 }, { x: gapX, y: yp + 10 }, { x: gapX, y: ugRail.y }], "orth"));
  // 보드 GND(아래 줄 가운데) → 보드 왼쪽 바깥 길 → + 줄 구멍 사이로 − 줄 2번 칸
  const gBot = b.power("GND", 1), gRail = R("-", 2), gX = (bb.hole(1, "a").x + bb.hole(2, "a").x) / 2;
  wires.push(mfWire(gBot, gRail, C.black, [{ x: gBot.x, y: bot + 12 }, { x: gX, y: bot + 12 }, { x: gX, y: gRail.y }], "orth"));
  used.push(gBot);

  // RGB LED 모듈: 브레드보드 오른쪽. 꺾는 높이는 보드 바로 위 (초음파 선 아래로)
  const t = { R: b.gpio(27), G: b.gpio(25), B: b.gpio(26) };
  const rgb = moduleRight(bb, t, top - 10 - RGB_LANE_STEP * 3);
  parts.push(rgb.svg);
  wires.push(...rgb.wires);
  used.push(t.R, t.G, t.B);

  // 서보: 보드 아래 왼쪽, 플러그가 D4 바로 아래(위→아래 S V G). 주황 → D4, 빨강 · 갈색 → 보드 왼쪽 바깥 길로 + − 줄 왼쪽 끝
  const d4 = b.gpio(4);
  const s = servoWithPlug(d4.x + 40, bot + 40, { order: ["S", "V", "G"], plugSide: "left", titleAt: { x: d4.x + 74, y: bot + 104 } });
  parts.push(s.svg);
  wires.push(mfWire(d4, s.pins.S, C.orange, [], "line"));
  const vEnd = R("+", 1), gEnd = R("-", 1);
  wires.push(wire(s.pins.V, vEnd, C.red, { via: [{ x: 24, y: s.pins.V.y }, { x: 24, y: vEnd.y }], style: "orth", ends: ["m", "m"] }));
  wires.push(wire(s.pins.G, gEnd, C.black, { via: [{ x: 12, y: s.pins.G.y }, { x: 12, y: gEnd.y }], style: "orth", ends: ["m", "m"] }));
  used.push(d4);

  // 수동 부저: 보드 아래 오른쪽 작은 브레드보드. + 다리 2번 줄 ← RX2(16), − 다리 5번 줄 ← 아래 줄 오른쪽 끝 GND
  const sb = breadboard({ x: 448, y: bot + 34, cols: 6, half: "bottom" });
  [2, 5].forEach((k) => sb.tint(k, "bottom"));
  parts.push(sb.svg, buzzer(sb.hole(2, "h"), sb.hole(5, "h"), { up: false }).svg, note(sb.x + sb.w / 2, sb.y + sb.h + 14, "수동 부저", "middle", 13));
  const bz = b.gpio(16), g2 = b.power("GND2"), hP = sb.hole(2, "f"), hM = sb.hole(5, "f");
  wires.push(mfWire(bz, hP, C.orange, [{ x: bz.x, y: bot + 22 }, { x: hP.x, y: bot + 22 }], "orth"));
  wires.push(mfWire(g2, hM, C.black, [{ x: g2.x, y: bot + 12 }, { x: hM.x, y: bot + 12 }], "orth"));
  used.push(bz, g2);

  const rows = [
    { color: C.red, part: "VIN(5V) · 초음파 VCC · 서보 빨강", to: "아래 + 줄" },
    { color: C.black, part: "GND(아래 줄 가운데) · 초음파 GND · 서보 갈색", to: "아래 − 줄" },
    { color: C.yellow, part: "초음파 Trig", to: "D13 (보드에 바로)" },
    ...echoRows(div, { echoColor: C.purple, pinColor: C.teal, pinLabel: "D12 핀" }).slice(0, 2),
    { color: C.black, part: `${div.cols.mid}번 줄 → 10kΩ 하나 → ${div.cols.gnd}번 줄`, to: "아래 − 줄 (점퍼)" },
    { color: C.orange, part: "서보 주황", to: "D4" },
    ...rgbModuleRows(t, (p) => `${p.label} (보드에 바로)`, "아래 − 줄 오른쪽 끝 (M-F 선)"),
    { color: C.orange, part: "RX2(16) 핀", to: "작은 브레드보드 2번 줄 수동 부저 + 다리" },
    { color: C.black, part: "GND(아래 줄 오른쪽 끝)", to: "5번 줄 수동 부저 − 다리" },
  ];
  const table = connectionTable(Math.max(s.pins.G.y + 70, sb.y + sb.h + 34), "이렇게 꽂아요 — 5V 는 + 줄로 나눠 쓰고, Echo 는 저항 셋을 거쳐 D12 로", rows, "devkit");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit), 점퍼 5V ───── */
function expansion() {
  const bb = breadboard({ x: 200, y: 8, cols: 10, rails: BB_RAILS });
  const lY = rgbLaneY(MOD_Y, bb.y + bb.h);
  const b = placeBoardBelow((y) => makeExpansion({ x: 22, y, jumper: "5V" }), bb.y + bb.h + 62, lY);
  const top = b.bounds.y, bot = top + b.bounds.h - 24; // 기판 아래 끝 (메모 줄 빼고)
  const parts = [bb.svg], wires = [], used = [];
  const L = (k) => top - 12 - (k - 1) * 9; // 보드 위 가로 길 L1(보드에 가장 가까움) ~ L5

  // Echo 전압 나누기: Echo 3번 줄 → 10kΩ 두 개(나란히) → 6번 줄(→ P12) → 10kΩ 하나 → 9번 줄(→ 아래 − 줄)
  const div = echoDivider(bb, 3, { order: "echo-first" });
  parts.push(...div.svg);
  wires.push(mmWire(div.holes.gndBoard, bb.rail("bottom", "-", railCol(div.cols.gnd)), C.black, [], "line"));

  // 초음파: 브레드보드 왼쪽. 선 넷이 서로 건너지 않게 — VCC 가 가장 낮은 길(L1), Trig L2, Echo L4, GND L5
  const u = ultrasonic(20, 190, { titleAt: { x: 96, y: 174 } });
  parts.push(u.svg);
  const v5 = b.power("5V"), trig = b.gpio(13), echo = b.gpio(12);
  const ugRail = bb.rail("bottom", "-", 2), ugX = (bb.hole(1, "a").x + ugRail.x) / 2;
  wires.push(
    ffWire(u.pins.VCC, v5, C.red, [{ x: u.pins.VCC.x, y: L(1) }, { x: v5.x, y: L(1) }], "orth"),
    ffWire(u.pins.Trig, trig, C.yellow, [{ x: u.pins.Trig.x, y: L(2) }, { x: trig.x, y: L(2) }], "orth"),
    mfWire(u.pins.Echo, div.holes.echo, C.purple, [{ x: u.pins.Echo.x, y: L(4) }, { x: div.holes.echo.x, y: L(4) }], "orth"),
    mfWire(u.pins.GND, ugRail, C.black, [{ x: u.pins.GND.x, y: L(5) }, { x: ugX, y: L(5) }, { x: ugX, y: ugRail.y + 8 }, { x: ugRail.x, y: ugRail.y + 8 }], "orth"),
  );
  // P12 칸 S → 6번 줄 (가운데 줄)
  wires.push(mfWire(echo, div.holes.pin, C.teal, [{ x: echo.x, y: L(4) }, { x: div.holes.pin.x, y: L(4) }], "orth"));
  used.push(v5, trig, echo);

  // RGB LED 모듈: 브레드보드 오른쪽. R · G · B → P27 · P25 · P26 칸 S (F-F)
  const t = { R: b.gpio(27), G: b.gpio(25), B: b.gpio(26) };
  const rgb = moduleRight(bb, t, lY);
  parts.push(rgb.svg);
  wires.push(...rgb.wires);
  used.push(t.R, t.G, t.B);
  // 아래 − 줄 ← 가장 가까운 G 핀 (검정 G 는 모두 GND). P12 · P27 사이 P14 칸 G 에서 곧게 올라가 − 줄 8번 칸 (7 · 8번 열 사이로)
  const gIn = bb.rail("bottom", "-", 8), gX = (bb.hole(7, "a").x + gIn.x) / 2;
  const gTop = b.ground(gIn, { side: "top", avoid: used });
  wires.push(mfWire(gTop, gIn, C.black, [{ x: gTop.x, y: gIn.y + 30 }, { x: gX, y: gIn.y + 30 }, { x: gX, y: gIn.y + 8 }, { x: gIn.x, y: gIn.y + 8 }], "orth"));
  used.push(gTop);

  // 서보: 플러그를 아래 줄 P4 칸 G · V · S 에 그대로 (V 줄 = 점퍼 5V)
  const sv = b.triple(4);
  parts.push(columnServo(sv, { gap: 84 }).svg);
  used.push(sv.G, sv.V, sv.S);

  // 수동 부저: 보드 아래 작은 브레드보드. + 다리 2번 줄 ← 아래 줄 P16 칸 S, − 다리 5번 줄 ← 가장 가까운 아래 G 핀 (RX · TX 칸은 헷갈리지 않게 건너뜀)
  const sb = breadboard({ x: 412, y: bot + 26, cols: 6, half: "bottom" });
  [2, 5].forEach((k) => sb.tint(k, "bottom"));
  const bz = buzzer(sb.hole(2, "h"), sb.hole(5, "h"), { up: false });
  parts.push(sb.svg, bz.svg, note(sb.x + sb.w / 2, sb.y + sb.h + 14, "수동 부저", "middle", 13));
  const s16 = b.gpio(16), gBot = b.ground(sb.hole(5, "f"), { side: "bot", avoid: [...used, s16, "bot:RX:S", "bot:TX:S"] });
  wires.push(mfWire(s16, sb.hole(2, "f"), C.orange, [{ x: s16.x, y: bot + 12 }, { x: sb.hole(2, "f").x, y: bot + 12 }], "orth"));
  wires.push(mfWire(gBot, sb.hole(5, "f"), C.black, [{ x: gBot.x, y: bot + 12 }, { x: sb.hole(5, "f").x, y: bot + 12 }], "orth"));
  used.push(s16, gBot);

  const rows = [
    { colors: [C.red, C.yellow], part: "초음파 VCC · Trig", to: "위 줄 5V 칸 S · P13 칸 S (바로)" },
    ...echoRows(div, { echoColor: C.purple, pinColor: C.teal, pinLabel: "P12 칸 S" }).slice(0, 2),
    { color: C.black, part: `${div.cols.mid}번 줄 → 10kΩ 하나 → ${div.cols.gnd}번 줄`, to: "아래 − 줄 (점퍼)" },
    { color: C.black, part: `초음파 GND · 위 줄 ${gTop.label} 핀`, to: "아래 − 줄 (검정 G 는 모두 GND)" },
    { colors: [C.brown, C.red, C.orange], part: "서보 플러그", to: "아래 줄 P4 칸 G · V · S (V 는 점퍼 5V)" },
    ...rgbModuleRows(t, (p) => `${p.label} 칸 S`, "아래 − 줄 오른쪽 끝 (M-F 선)"),
    { color: C.orange, part: "아래 줄 P16 칸 S", to: "작은 브레드보드 2번 줄 수동 부저 + 다리" },
    { color: C.black, part: `아래 줄 ${gBot.label} 핀`, to: "5번 줄 수동 부저 − 다리" },
  ];
  const table = connectionTable(sb.y + sb.h + 34, "이렇게 꽂아요 — 초음파 Echo 는 저항 셋을 거쳐 P12 로, 서보는 플러그째", rows, b.legend);
  const jn = note(22, bot + 14, "JUMP 점퍼를 5V 쪽으로 (V 줄 = 5V, 끝나면 3.3V 로)", "start", 12);
  return { body: compose(b.draw(used, { note: false }), parts, wires, [jn, table.svg]), height: table.bottom, gTop, gBot };
}

const T = {
  plus: "보행자 신호등 배선도(ESP32 Plus 확장 보드): 브레드보드는 보드 위, 초음파 센서는 브레드보드 왼쪽, RGB LED 모듈은 브레드보드 오른쪽에 핀이 보드 쪽(왼→오 − B G R). 초음파 VCC · Trig 는 보드 위쪽 5V · io13 에 F-F 듀폰선으로 바로. Echo 는 브레드보드 3번 줄 → 10kΩ 저항 두 개(나란히) → 6번 줄 → io12, 6번 줄 → 10kΩ 저항 하나 → 9번 줄 → 아래 − 줄. 초음파 GND 도 아래 − 줄. 서보 플러그는 ANALOG 묶음 io4 줄에 갈색 G · 빨강 V · 주황 S 가 맞게. 모듈 R → io27, G → io25, B → io26 은 F-F 선으로 바로, − → 아래 − 줄 오른쪽 끝(M-F 선). 수동 부저 + 다리 11번 줄 ← io16, − 다리 13번 줄 → 아래 − 줄. io14 기둥 G 핀 → 아래 − 줄",
  devkit: "기본 보드(ESP32 DevKit 38핀) 보행자 신호등 배선도: 브레드보드는 보드 위, RGB LED 모듈은 그 오른쪽에 핀이 보드 쪽(왼→오 − B G R). VIN(5V) → 아래 + 줄, 아래 줄 가운데 GND → 보드 왼쪽 바깥으로 돌아 아래 − 줄. 초음파 센서는 브레드보드와 보드 사이: Trig → D13 에 F-F 듀폰선으로 바로, VCC → + 줄, GND → − 줄. Echo 는 브레드보드 18번 줄 → 10kΩ 저항 두 개(나란히) → 15번 줄 → D12, 15번 줄 → 10kΩ 저항 하나 → 12번 줄 → 아래 − 줄. 모듈 R → D27, G → D25, B → D26 은 F-F 선으로 바로, − → 아래 − 줄 오른쪽 끝(M-F 선). 서보는 보드 아래 왼쪽: 주황 → D4, 빨강 · 갈색 → 보드 왼쪽 바깥으로 돌아 + − 줄 왼쪽 끝. 수동 부저는 보드 아래 오른쪽 작은 브레드보드: + 다리 2번 줄 ← RX2(16), − 다리 5번 줄 ← 아래 줄 오른쪽 끝 GND",
  expansion: "확장 보드(ESP32 38핀 확장 보드 + DevKit) 보행자 신호등 배선도: 이번 수업은 JUMP 점퍼를 5V 쪽으로 (서보가 V 줄 5V 를 써요). 브레드보드는 보드 위, 초음파 센서는 그 왼쪽, RGB LED 모듈은 그 오른쪽에 핀이 보드 쪽(왼→오 − B G R). 초음파 VCC 는 위 줄 5V 칸 S 핀, Trig 는 P13 칸 S 핀에 F-F 듀폰선으로 바로. Echo 는 브레드보드 3번 줄 → 10kΩ 저항 두 개(나란히) → 6번 줄 → P12 칸 S 핀, 6번 줄 → 10kΩ 저항 하나 → 9번 줄 → 아래 − 줄. 초음파 GND 와 위 줄 P14 칸 G 핀(검정 G 핀은 모두 GND)도 아래 − 줄. 모듈 R → P27 칸 S 핀, G → P25 칸 S 핀, B → P26 칸 S 핀은 F-F 선으로 바로, − → 아래 − 줄 오른쪽 끝(M-F 선). 서보 모터 플러그는 아래 줄 P4 칸에 갈색 G · 빨강 V · 주황 S 가 맞게 그대로. 수동 부저는 보드 아래 작은 브레드보드: + 다리 2번 줄 ← 아래 줄 P16 칸 S 핀, − 다리 5번 줄 ← 아래 줄 P22 칸 G 핀",
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wcw", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wcwk", T.devkit, r.body, r.height); },
    expansion: () => { const r = expansion(); return svgDoc("wcwx", T.expansion, r.body, r.height); },
  },
};
