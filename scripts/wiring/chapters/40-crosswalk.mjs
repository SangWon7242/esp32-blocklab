// 융합 F13 "보행자 신호등" — 초음파(Trig 13 · Echo 12, 5V), RGB LED 모듈(R G B −: 빨강 27 · 초록 25 · 파랑 26, 저항은 모듈 기판에, S5 와 같은 모듈),
// 수동 부저 + → 16번(ESP32 Plus 에 io15 가 없어 15번에서 옮김 — 25 · 27 · 26 은 RGB 가 써서 다음 빈 핀 16), 서보 신호 4(5V).
// RGB LED 모듈은 브레드보드 오른쪽에 핀이 아래(왼→오 − B G R)를 보게 두고, R · G · B 는 F-F 선으로 보드 핀에 바로,
// − 는 브레드보드와 모듈 사이 틈으로 내려가 아래 − 줄 오른쪽 끝(M-F). 그래서 브레드보드는 아래 + − 줄만 쓴다.
// 초음파 Echo 는 5V 신호라 보드 핀에 바로 잇지 않고 브레드보드 빈 세 줄의 전압 나누기(10kΩ 세 개, echo-divider.mjs)를 거친다:
//   Echo → Echo 줄 → 10kΩ 두 개(나란히) → 가운데 줄 → 12번 핀, 가운데 줄 → 10kΩ 하나 → GND 줄 → 아래 − 줄(점퍼).
// Plus: 브레드보드(400칸)는 보드 위, 초음파는 그 아래 왼쪽. VCC · Trig 는 위 한 줄 5V · io13 에 바로, Echo 는 14번 줄 → 10kΩ 두 개 → 17번 줄 → io12,
//       17번 줄 → 10kΩ 하나 → 20번 줄 → 아래 − 줄. 초음파 GND 도 아래 − 줄. 서보 플러그는 ANALOG io4 줄에 그대로.
//       수동 부저 + 22번 줄 ← io16, − 24번 줄 → 아래 − 줄. 아래 − 줄 ← io14 기둥 G 핀(곧게 올라감).
// DevKit: 5V 핀이 VIN 하나라 초음파 VCC · 서보 빨강 · VIN 을 브레드보드 아래 + 줄(5V)에 모은다.
//       초음파는 브레드보드와 보드 사이: Trig 는 D13 에 F-F 로 바로, VCC · GND 는 + − 줄로,
//       Echo 는 18번 줄 → 10kΩ 두 개(나란히) → 21번 줄 → D12, 21번 줄 → 10kΩ 하나 → 24번 줄 → 아래 − 줄.
//       서보는 보드 아래 왼쪽: 주황 → D4, 빨강 · 갈색 → 그림 왼쪽 바깥 길로 + − 줄 왼쪽 끝.
//       수동 부저는 같은 브레드보드 27 · 29번 줄: + ← RX2(16), − ← 아래 줄 오른쪽 끝 GND (그림 오른쪽 바깥 길).
// 확장 보드: 서보 · 초음파 수업이라 점퍼 5V (서보 플러그가 P4 칸 V 줄을 쓴다). 브레드보드는 보드 위, 초음파는 그 아래 왼쪽.
//       초음파 VCC → 위 줄 5V 칸 S, Trig → P13 칸 S 에 F-F 로 바로. Echo → 15번 줄 → 10kΩ 두 개(나란히) → 18번 줄 → P12 칸 S, 18번 줄 → 10kΩ 하나 → 21번 줄 → 아래 − 줄.
//       초음파 GND → 아래 − 줄, 위 줄 P14 칸 G(가장 가까운 빈 G 핀) → 아래 − 줄.
//       서보는 플러그째 아래 줄 P4 칸에, 수동 부저(16번 = 아래 줄 P16)는 서보 아래 두 번째 브레드보드에 (− 다리 → 아래 줄 G 핀).
import { COLORS as C, compose, connectionTable, ffWire, mfWire, mmWire, note, svgDoc, wire } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { columnServo, makeExpansion } from "../boards/expansion.mjs";
import { breadboard, buzzer, servo, servoWithPlug, ultrasonic } from "../parts.mjs";
import { railCol } from "./11-button-touch.mjs";
import { echoDivider, echoRows } from "../echo-divider.mjs";
import { placeBoardBelow, rgbLaneY, rgbModuleRows, rgbModuleSet } from "./rgb-module-kit.mjs";

const BB_RAILS = { top: false, bottom: true };

/* ───── ESP32 Plus ─────
 * 브레드보드(400칸)는 위에 넓게. 초음파는 브레드보드와 보드 사이 왼쪽에 핀이 위로:
 *   Echo · GND 는 곧게 올라가 Echo 줄 · 아래 − 줄, VCC · Trig 는 모듈 왼쪽으로 돌아 내려가 5V · io13.
 * RGB LED 모듈은 브레드보드와 보드 사이 오른쪽(37장과 같은 꼴), − 는 모듈 왼쪽 위 아래 − 줄.
 */
function plus() {
  const bb = breadboard({ x: 32, y: 8, cols: 30, rails: BB_RAILS });
  const bbB = bb.y + bb.h;
  const MOD_Y2 = bbB + 34, mx = 470;
  const lY = rgbLaneY(MOD_Y2, bbB);
  const uy = bbB + 40, tipGap = 10;
  const u = ultrasonic(40, uy, { titleAt: { x: 116, y: uy - 14 } });
  const tip = u.pins.VCC.y;
  const b = placeBoardBelow((y) => makePlus({ x: 96, y }), Math.max(bbB + 52, tip + tipGap * 4 + 24), lY);
  const parts = [bb.svg, u.svg], wires = [], used = [];
  const R = (s, c) => bb.rail("bottom", s, c);
  const minusY = R("-", 1).y;
  // Echo 전압 나누기: Echo 14번 줄 → 10kΩ 두 개(나란히) → 17번 줄(→ io12) → 10kΩ 하나 → 20번 줄(→ 아래 − 줄)
  const div = echoDivider(bb, 14, { order: "echo-first" });
  // 수동 부저: + 22 · − 24번 줄 (h 칸). 24번 열 자리는 + − 구멍이 없어 − 줄 23번 칸으로
  const bz = { p: 22, m: 24 };
  [bz.p, bz.m].forEach((k) => bb.tint(k, "bottom"));
  parts.push(...div.svg, buzzer(bb.hole(bz.p, "h"), bb.hole(bz.m, "h")).svg);
  /** j 칸에서 곧게 내려가 + 줄 구멍 사이로 − 줄 높이에서 옆 구멍에 */
  const toMinus = (c) => mmWire(bb.hole(c, "j"), R("-", railCol(c)), C.black, [{ x: bb.hole(c, "j").x, y: minusY }], "orth");
  wires.push(toMinus(bz.m), toMinus(div.cols.gnd));
  // io16 → 곧게 올라가 브레드보드 바로 아래에서 22번 줄 (+ − 구멍 사이로)
  const p16 = b.gpio(16), hP = bb.hole(bz.p, "j");
  wires.push(mfWire(p16, hP, C.orange, [{ x: p16.x, y: bbB + 8 }, { x: hP.x, y: bbB + 8 }], "orth"));
  // 아래 − 줄 ← io14 기둥 G 핀 (곧게 올라가 21번 칸)
  const g14 = b.triple(14).G, g14In = R("-", 21);
  wires.push(mfWire(g14, g14In, C.black, [{ x: g14.x, y: g14In.y }], "orth"));
  used.push(p16, g14);

  // RGB LED 모듈: 브레드보드와 보드 사이 오른쪽. R · G · B → io27 · io25 · io26 (F-F), − → 모듈 왼쪽 위 아래 − 줄 (M-F)
  const t = { R: b.gpio(27), G: b.gpio(25), B: b.gpio(26) };
  const rgb = rgbModuleSet({ x: mx, y: MOD_Y2, t, laneY: lY, gnd: { hole: R("-", railCol(bb.nearestCol(mx - 16, true))) } });
  parts.push(rgb.svg);
  wires.push(...rgb.wires);
  used.push(t.R, t.G, t.B);

  // 초음파: 브레드보드와 보드 사이 왼쪽, 핀이 아래로 (왼→오 VCC Trig Echo GND). 선이 서로 건너지 않게 —
  // GND 가 가장 높은 길, 다음 Echo (둘 다 오른쪽으로 돌아 올라가 아래 − 줄 · Echo 줄), Trig, VCC 가 가장 낮은 길 (위 한 줄 io13 · 5V)
  const us = { VCC: b.power("5V"), Trig: b.gpio(13), Echo: b.gpio(12) };
  const ugRail = R("-", 11), ln = (k) => tip + tipGap * k;
  wires.push(
    mfWire(u.pins.GND, ugRail, C.black, [{ x: u.pins.GND.x, y: ln(1) }, { x: ugRail.x, y: ln(1) }], "orth"),
    mfWire(u.pins.Echo, div.holes.echo, C.purple, [{ x: u.pins.Echo.x, y: ln(2) }, { x: div.holes.echo.x, y: ln(2) }], "orth"),
    ffWire(u.pins.Trig, us.Trig, C.yellow, [{ x: u.pins.Trig.x, y: ln(3) }, { x: us.Trig.x, y: ln(3) }], "orth"),
    ffWire(u.pins.VCC, us.VCC, C.red, [{ x: u.pins.VCC.x, y: ln(4) }, { x: us.VCC.x, y: ln(4) }], "orth"),
    mfWire(us.Echo, div.holes.pin, C.teal, [{ x: us.Echo.x, y: bbB + 16 }, { x: div.holes.pin.x, y: bbB + 16 }], "orth"),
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
    ...rgbModuleRows(t, (p) => `${p.label} (위 한 줄)`, "아래 − 줄 (M-F 선, 모듈 왼쪽 위)"),
    { color: C.orange, part: "io16 핀", to: `${bz.p}번 줄 수동 부저 + 다리 (− 다리 ${bz.m}번 줄 → 아래 − 줄)` },
    { color: C.black, part: "io14 기둥 G 핀", to: "아래 − 줄 (G 는 모두 GND)" },
  ];
  const bot = b.bounds.y + b.bounds.h;
  const table = connectionTable(bot + 34, "이렇게 꽂아요 — 초음파 Echo 는 저항 셋을 거쳐 io12 로, RGB LED 모듈은 보드에 바로", rows, "plus");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 기본 보드(DevKit 38핀) ─────
 * 브레드보드(400칸) 하나에 전압 나누기 · 수동 부저를 함께 꽂는다. 아래 + − 줄은 + 가 안쪽(위), − 가 바깥(아래):
 * 아래에서 올라오는 선은 − 구멍에 곧게, + 구멍에는 − 줄 구멍 사이로 올라가 + 줄 높이에서 옆으로.
 * 초음파는 브레드보드와 보드 사이 왼쪽, RGB LED 모듈은 그 오른쪽. 서보는 보드 아래 왼쪽(V · G 는 그림 왼쪽 바깥 길),
 * 수동 부저 선 둘(RX2 · 오른쪽 끝 GND)은 그림 오른쪽 바깥 길로 올라간다.
 */
function devkit() {
  const bb = breadboard({ x: 32, y: 8, cols: 30, rails: BB_RAILS });
  const bbB = bb.y + bb.h;
  const MOD_Y2 = bbB + 44, mx = 440;
  const lY = rgbLaneY(MOD_Y2, bbB);
  const b = placeBoardBelow((y) => makeDevkit({ x: 110, y }), bbB + 60, lY);
  const parts = [bb.svg], wires = [], used = [];
  const R = (s, c) => bb.rail("bottom", s, c);
  const plusY = R("+", 1).y, minusY = R("-", 1).y;
  const col = (c) => bb.hole(c, "a").x;
  const top = b.bounds.y, bot = b.bounds.y + b.bounds.h;
  /** 아래에서 + 줄 구멍에: x(구멍 사이)로 곧게 올라와 + 줄 높이에서 옆 구멍으로 */
  const upToPlus = (x) => [{ x, y: plusY }];

  // Echo 전압 나누기: Echo 18번 줄 → 10kΩ 두 개(나란히) → 21번 줄(→ D12) → 10kΩ 하나 → 24번 줄(→ 아래 − 줄)
  const div = echoDivider(bb, 18, { order: "echo-first" });
  parts.push(...div.svg);
  wires.push(mmWire(div.holes.gndBoard, R("-", railCol(div.cols.gnd)), C.black, [{ x: div.holes.gndBoard.x, y: minusY }], "orth"));

  // 초음파: 브레드보드와 보드 사이 왼쪽(핀이 아래로), Trig 가 D13 바로 위.
  // VCC → 모듈 왼쪽으로 돌아 + 줄 5번 칸, GND · Echo → 모듈 오른쪽으로 돌아 − 줄 16번 칸 · 18번 줄, D12 → 그 아래 길로 21번 줄
  const u = ultrasonic(150, bbB + 60, { titleAt: { x: 226, y: bbB + 46 } });
  parts.push(u.svg);
  const yp = u.pins.VCC.y;
  const trig = b.gpio(13), echo = b.gpio(12);
  wires.push(ffWire(u.pins.Trig, trig, C.yellow, [], "line"));
  const vccX = col(6), ugRail = R("-", 16);
  wires.push(mfWire(u.pins.VCC, R("+", 5), C.red, [{ x: u.pins.VCC.x, y: yp + 10 }, { x: vccX, y: yp + 10 }, ...upToPlus(vccX)], "orth"));
  wires.push(mfWire(u.pins.GND, ugRail, C.black, [{ x: u.pins.GND.x, y: yp + 10 }, { x: ugRail.x, y: yp + 10 }], "orth"));
  wires.push(mfWire(u.pins.Echo, div.holes.echo, C.purple, [{ x: u.pins.Echo.x, y: yp + 20 }, { x: div.holes.echo.x, y: yp + 20 }], "orth"));
  wires.push(mfWire(echo, div.holes.pin, C.teal, [{ x: echo.x, y: yp + 30 }, { x: div.holes.pin.x, y: yp + 30 }], "orth"));
  used.push(trig, echo);
  // VIN → 곧게 올라가 + 줄 4번 칸 (4 · 5번 칸 − 구멍 사이로)
  const vin = b.power("5V"), vinX = col(5);
  wires.push(mfWire(vin, R("+", 4), C.red, [{ x: vin.x, y: top - 8 }, { x: vinX, y: top - 8 }, ...upToPlus(vinX)], "orth"));
  used.push(vin);

  // RGB LED 모듈: 브레드보드와 보드 사이 오른쪽. R · G · B → D27 · D25 · D26 (F-F), − → 모듈 왼쪽 위 아래 − 줄 22번 칸 (M-F)
  const t = { R: b.gpio(27), G: b.gpio(25), B: b.gpio(26) };
  const rgb = rgbModuleSet({ x: mx, y: MOD_Y2, t, laneY: lY, gnd: { hole: R("-", 22) } });
  parts.push(rgb.svg);
  wires.push(...rgb.wires);
  used.push(t.R, t.G, t.B);

  // 서보: 보드 아래 왼쪽, 플러그가 D4 바로 아래(위→아래 S V G). 주황 → D4, 빨강 · 갈색 → 그림 왼쪽 바깥 길로 + 줄 2번 칸 · − 줄 1번 칸
  const d4 = b.gpio(4);
  const s = servoWithPlug(d4.x + 40, bot + 40, { order: ["S", "V", "G"], plugSide: "left", titleAt: { x: d4.x + 74, y: bot + 104 } });
  parts.push(s.svg);
  wires.push(mfWire(d4, s.pins.S, C.orange, [], "line"));
  const vEnd = R("+", 2), gEnd = R("-", 1);
  wires.push(wire(s.pins.V, vEnd, C.red, { via: [{ x: 20, y: s.pins.V.y }, { x: 20, y: bbB + 18 }, { x: col(2), y: bbB + 18 }, ...upToPlus(col(2))], style: "orth", ends: ["m", "m"] }));
  wires.push(wire(s.pins.G, gEnd, C.black, { via: [{ x: 10, y: s.pins.G.y }, { x: 10, y: bbB + 10 }, { x: gEnd.x, y: bbB + 10 }], style: "orth", ends: ["m", "m"] }));
  used.push(d4);
  // 보드 GND(아래 줄 가운데) → 보드 아래로 돌아 왼쪽 바깥 길 → − 줄 3번 칸
  const gBot = b.power("GND", 1), gRail = R("-", 3);
  wires.push(mfWire(gBot, gRail, C.black, [{ x: gBot.x, y: bot + 12 }, { x: 40, y: bot + 12 }, { x: 40, y: bbB + 26 }, { x: gRail.x, y: bbB + 26 }], "orth"));
  used.push(gBot);

  // 수동 부저: 27 · 29번 줄 (h 칸). + 다리 27번 줄 ← RX2(16), − 다리 29번 줄 ← 아래 줄 오른쪽 끝 GND — 두 선은 그림 오른쪽 바깥 길로
  const bz = { p: 27, m: 29 };
  [bz.p, bz.m].forEach((k) => bb.tint(k, "bottom"));
  parts.push(buzzer(bb.hole(bz.p, "h"), bb.hole(bz.m, "h")).svg);
  const rx2 = b.gpio(16), g2 = b.power("GND2"), hP = bb.hole(bz.p, "j"), hM = bb.hole(bz.m, "j");
  wires.push(mfWire(rx2, hP, C.orange, [{ x: rx2.x, y: bot + 22 }, { x: 630, y: bot + 22 }, { x: 630, y: bbB + 8 }, { x: hP.x, y: bbB + 8 }], "orth"));
  wires.push(mfWire(g2, hM, C.black, [{ x: g2.x, y: bot + 12 }, { x: 616, y: bot + 12 }, { x: 616, y: bbB + 18 }, { x: hM.x, y: bbB + 18 }], "orth"));
  used.push(rx2, g2);

  const rows = [
    { color: C.red, part: "VIN(5V) · 초음파 VCC · 서보 빨강", to: "아래 + 줄" },
    { color: C.black, part: "GND(아래 줄 가운데) · 초음파 GND · 서보 갈색", to: "아래 − 줄" },
    { color: C.yellow, part: "초음파 Trig", to: "D13 (보드에 바로)" },
    ...echoRows(div, { echoColor: C.purple, pinColor: C.teal, pinLabel: "D12 핀" }).slice(0, 2),
    { color: C.black, part: `${div.cols.mid}번 줄 → 10kΩ 하나 → ${div.cols.gnd}번 줄`, to: "아래 − 줄 (점퍼)" },
    { color: C.orange, part: "서보 주황", to: "D4" },
    ...rgbModuleRows(t, (p) => `${p.label} (보드에 바로)`, "아래 − 줄 (M-F 선, 모듈 왼쪽 위)"),
    { color: C.orange, part: "RX2(16) 핀", to: `${bz.p}번 줄 수동 부저 + 다리 (그림 오른쪽 바깥 길)` },
    { color: C.black, part: "GND(아래 줄 오른쪽 끝)", to: `${bz.m}번 줄 수동 부저 − 다리` },
  ];
  const table = connectionTable(s.pins.G.y + 70, "이렇게 꽂아요 — 5V 는 + 줄로 나눠 쓰고, Echo 는 저항 셋을 거쳐 D12 로", rows, "devkit");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit), 점퍼 5V ─────
 * 브레드보드(400칸)는 보드 위. 초음파는 브레드보드와 보드 사이 왼쪽(핀이 아래로), RGB LED 모듈은 그 오른쪽.
 * 초음파 VCC · Trig 는 아래로 내려가 위 줄 5V · P13 칸 S, GND · Echo 는 오른쪽으로 돌아 올라가 아래 − 줄 · Echo 줄.
 * 수동 부저는 아래 줄 P16 칸 S 를 써서 보드 아래 두 번째 브레드보드에 꽂는다 (서보 아래).
 */
function expansion() {
  const bb = breadboard({ x: 22, y: 8, cols: 30, rails: BB_RAILS });
  const bbB = bb.y + bb.h;
  const R = (s, c) => bb.rail("bottom", s, c);
  const minusY = R("-", 1).y;
  const col = (c) => bb.hole(c, "a").x;
  const MOD_Y2 = bbB + 44, mx = 440;
  const lY = rgbLaneY(MOD_Y2, bbB);
  const uy = bbB + 40, tipGap = 10;
  const u = ultrasonic(40, uy, { titleAt: { x: 116, y: uy - 14 } });
  const tip = u.pins.VCC.y;
  const b = placeBoardBelow((y) => makeExpansion({ x: 22, y, jumper: "5V" }), Math.max(bbB + 62, tip + tipGap * 4 + 24), lY);
  const top = b.bounds.y, bot = top + b.bounds.h - 24; // 기판 아래 끝 (메모 줄 빼고)
  const parts = [bb.svg, u.svg], wires = [], used = [];

  // Echo 전압 나누기: Echo 15번 줄 → 10kΩ 두 개(나란히) → 18번 줄(→ P12) → 10kΩ 하나 → 21번 줄(→ 아래 − 줄)
  const div = echoDivider(bb, 15, { order: "echo-first" });
  parts.push(...div.svg);
  wires.push(mmWire(div.holes.gndBoard, R("-", railCol(div.cols.gnd)), C.black, [{ x: div.holes.gndBoard.x, y: minusY }], "orth"));

  // 초음파: 선이 서로 건너지 않게 — GND 가 가장 높은 길, 다음 Echo(둘 다 오른쪽으로 돌아 올라감), Trig, VCC 가 가장 낮은 길
  const v5 = b.power("5V"), trig = b.gpio(13), echo = b.gpio(12);
  const ugRail = R("-", 11);
  const ln = (k) => tip + tipGap * k;
  wires.push(
    mfWire(u.pins.GND, ugRail, C.black, [{ x: u.pins.GND.x, y: ln(1) }, { x: ugRail.x, y: ln(1) }], "orth"),
    mfWire(u.pins.Echo, div.holes.echo, C.purple, [{ x: u.pins.Echo.x, y: ln(2) }, { x: div.holes.echo.x, y: ln(2) }], "orth"),
    ffWire(u.pins.Trig, trig, C.yellow, [{ x: u.pins.Trig.x, y: ln(3) }, { x: trig.x, y: ln(3) }], "orth"),
    ffWire(u.pins.VCC, v5, C.red, [{ x: u.pins.VCC.x, y: ln(4) }, { x: v5.x, y: ln(4) }], "orth"),
  );
  // P12 칸 S → 18번 줄 (가운데 줄)
  wires.push(mfWire(echo, div.holes.pin, C.teal, [{ x: echo.x, y: bbB + 16 }, { x: div.holes.pin.x, y: bbB + 16 }], "orth"));
  used.push(v5, trig, echo);

  // RGB LED 모듈: 브레드보드와 보드 사이 오른쪽. R · G · B → P27 · P25 · P26 칸 S (F-F), − → 모듈 왼쪽 위 아래 − 줄 (M-F)
  const t = { R: b.gpio(27), G: b.gpio(25), B: b.gpio(26) };
  const rgb = rgbModuleSet({ x: mx, y: MOD_Y2, t, laneY: lY, gnd: { hole: R("-", railCol(bb.nearestCol(mx - 16, true))) } });
  parts.push(rgb.svg);
  wires.push(...rgb.wires);
  used.push(t.R, t.G, t.B);
  // 아래 − 줄 ← 가장 가까운 G 핀 (검정 G 는 모두 GND). P14 칸 G 에서 곧게 올라가 − 줄
  const gIn = R("-", 19);
  const gTop = b.ground(gIn, { side: "top", avoid: used });
  wires.push(mfWire(gTop, gIn, C.black, [{ x: gTop.x, y: gIn.y }], "orth"));
  used.push(gTop);

  // 서보: 플러그를 아래 줄 P4 칸 G · V · S 에 그대로 (V 줄 = 점퍼 5V)
  const sv = b.triple(4);
  parts.push(columnServo(sv, { gap: 84 }).svg);
  used.push(sv.G, sv.V, sv.S);

  // 수동 부저: 서보 아래 두 번째 브레드보드 23 · 26번 줄 (b 칸). + 다리 ← 아래 줄 P16 칸 S, − 다리 ← 가장 가까운 아래 G 핀
  const bz = { p: 23, m: 26 };
  const sb = breadboard({ x: 22, y: sv.S.y + 84 + 44 + 16, cols: 30 });
  [bz.p, bz.m].forEach((k) => sb.tint(k, "top"));
  parts.push(sb.svg, buzzer(sb.hole(bz.p, "c"), sb.hole(bz.m, "c"), { up: false }).svg);
  const hP = sb.hole(bz.p, "a"), hM = sb.hole(bz.m, "a");
  const s16 = b.gpio(16), gBot = b.ground({ x: b.triple(22).G.x, y: hM.y }, { side: "bot", avoid: [...used, s16, "bot:RX:S", "bot:TX:S"] });
  const lane = bot + 10;
  wires.push(mfWire(s16, hP, C.orange, [{ x: s16.x, y: lane }, { x: hP.x, y: lane }], "orth"));
  wires.push(mfWire(gBot, hM, C.black, [{ x: gBot.x, y: lane }, { x: hM.x, y: lane }], "orth"));
  used.push(s16, gBot);

  const rows = [
    { colors: [C.red, C.yellow], part: "초음파 VCC · Trig", to: "위 줄 5V 칸 S · P13 칸 S (바로)" },
    ...echoRows(div, { echoColor: C.purple, pinColor: C.teal, pinLabel: "P12 칸 S" }).slice(0, 2),
    { color: C.black, part: `${div.cols.mid}번 줄 → 10kΩ 하나 → ${div.cols.gnd}번 줄`, to: "아래 − 줄 (점퍼)" },
    { color: C.black, part: `초음파 GND · 위 줄 ${gTop.label} 핀`, to: "아래 − 줄 (검정 G 는 모두 GND)" },
    { colors: [C.brown, C.red, C.orange], part: "서보 플러그", to: "아래 줄 P4 칸 G · V · S (V 는 점퍼 5V)" },
    ...rgbModuleRows(t, (p) => `${p.label} 칸 S`, "아래 − 줄 (M-F 선, 모듈 왼쪽 위)"),
    { color: C.orange, part: "아래 줄 P16 칸 S", to: `아래 브레드보드 ${bz.p}번 줄 수동 부저 + 다리` },
    { color: C.black, part: `아래 줄 ${gBot.label} 핀`, to: `아래 브레드보드 ${bz.m}번 줄 수동 부저 − 다리` },
  ];
  const table = connectionTable(sb.y + sb.h + 34, "이렇게 꽂아요 — 초음파 Echo 는 저항 셋을 거쳐 P12 로, 서보는 플러그째", rows, b.legend);
  const jn = note(22, bot + 14, "JUMP 점퍼를 5V 쪽으로 (V 줄 = 5V, 끝나면 3.3V 로)", "start", 12);
  return { body: compose(b.draw(used, { note: false }), parts, wires, [jn, table.svg]), height: table.bottom, gTop, gBot };
}

const T = {
  plus: "보행자 신호등 배선도(ESP32 Plus 확장 보드): 브레드보드는 보드 위, 초음파 센서는 브레드보드와 보드 사이 왼쪽에 핀이 아래로, RGB LED 모듈은 그 오른쪽에 핀이 보드 쪽(왼→오 − B G R). 초음파 VCC · Trig 는 보드 위쪽 5V · io13 에 F-F 듀폰선으로 바로. Echo 는 브레드보드 14번 줄 → 10kΩ 저항 두 개(나란히) → 17번 줄 → io12, 17번 줄 → 10kΩ 저항 하나 → 20번 줄 → 아래 − 줄. 초음파 GND 도 아래 − 줄. 서보 플러그는 ANALOG 묶음 io4 줄에 갈색 G · 빨강 V · 주황 S 가 맞게. 모듈 R → io27, G → io25, B → io26 은 F-F 선으로 바로, − → 모듈 왼쪽 위 아래 − 줄(M-F 선). 수동 부저 + 다리 22번 줄 ← io16, − 다리 24번 줄 → 아래 − 줄. io14 기둥 G 핀 → 아래 − 줄",
  devkit: "기본 보드(ESP32 DevKit 38핀) 보행자 신호등 배선도: 브레드보드는 보드 위, 초음파 센서는 브레드보드와 보드 사이 왼쪽, RGB LED 모듈은 그 오른쪽에 핀이 보드 쪽(왼→오 − B G R). VIN(5V) → 아래 + 줄, 아래 줄 가운데 GND → 보드 왼쪽 바깥으로 돌아 아래 − 줄. 초음파 Trig → D13 에 F-F 듀폰선으로 바로, VCC → + 줄, GND → − 줄. Echo 는 브레드보드 18번 줄 → 10kΩ 저항 두 개(나란히) → 21번 줄 → D12, 21번 줄 → 10kΩ 저항 하나 → 24번 줄 → 아래 − 줄. 모듈 R → D27, G → D25, B → D26 은 F-F 선으로 바로, − → 모듈 왼쪽 위 아래 − 줄(M-F 선). 서보는 보드 아래 왼쪽: 주황 → D4, 빨강 · 갈색 → 그림 왼쪽 바깥으로 돌아 + − 줄 왼쪽 끝. 수동 부저는 같은 브레드보드 오른쪽: + 다리 27번 줄 ← RX2(16), − 다리 29번 줄 ← 아래 줄 오른쪽 끝 GND (두 선은 그림 오른쪽 바깥 길)",
  expansion: "확장 보드(ESP32 38핀 확장 보드 + DevKit) 보행자 신호등 배선도: 이번 수업은 JUMP 점퍼를 5V 쪽으로 (서보가 V 줄 5V 를 써요). 브레드보드는 보드 위, 초음파 센서는 브레드보드와 보드 사이 왼쪽에 핀이 아래로, RGB LED 모듈은 그 오른쪽에 핀이 보드 쪽(왼→오 − B G R). 초음파 VCC 는 위 줄 5V 칸 S 핀, Trig 는 P13 칸 S 핀에 F-F 듀폰선으로 바로. Echo 는 브레드보드 15번 줄 → 10kΩ 저항 두 개(나란히) → 18번 줄 → P12 칸 S 핀, 18번 줄 → 10kΩ 저항 하나 → 21번 줄 → 아래 − 줄. 초음파 GND 와 위 줄 P14 칸 G 핀(검정 G 핀은 모두 GND)도 아래 − 줄. 모듈 R → P27 칸 S 핀, G → P25 칸 S 핀, B → P26 칸 S 핀은 F-F 선으로 바로, − → 모듈 왼쪽 위 아래 − 줄(M-F 선). 서보 모터 플러그는 아래 줄 P4 칸에 갈색 G · 빨강 V · 주황 S 가 맞게 그대로. 수동 부저는 서보 아래 두 번째 브레드보드: + 다리 23번 줄 ← 아래 줄 P16 칸 S 핀, − 다리 26번 줄 ← 아래 줄 P22 칸 G 핀",
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wcw", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wcwk", T.devkit, r.body, r.height); },
    expansion: () => { const r = expansion(); return svgDoc("wcwx", T.expansion, r.body, r.height); },
  },
};
