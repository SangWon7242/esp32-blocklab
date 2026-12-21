// 융합 F19 "주차장 빈자리 안내" — 1번 칸 초음파(Trig 13 · Echo 12, 5V), 2번 칸 적외선 장애물 감지 센서(DO 17, 앞에 차가 있으면 0),
// 숫자 화면 TM1637(CLK 18 · DIO 19, 3.3V), RGB LED 모듈(빨강 27 · 초록 25 · 파랑 26, 저항은 모듈 기판에).
// 초음파 · RGB LED 모듈 자리는 40장(보행자 신호등)과 같다: 브레드보드는 보드 위, 초음파는 브레드보드와 보드 사이 왼쪽, RGB 모듈은 그 오른쪽.
// 초음파 Echo 는 5V 신호라 브레드보드의 전압 나누기(10kΩ 세 개, echo-divider.mjs)를 거쳐 12번 핀으로.
// 숫자 화면 · 장애물 감지 센서는 보드 아래에 둔다.
// Plus: 숫자 화면 VCC · GND → 아래 줄 3V3 · GND, CLK · DIO → 보드 왼쪽 바깥을 돌아 보드 바로 위 길에서 위 한 줄 io18 · io19 (6장과 같은 꼴).
//       장애물 감지 센서는 보드 오른쪽, 핀이 위로 — 기둥 아래 빈 띠를 지나 io17 기둥 S · V · G (키트 본보기와 같은 길).
// DevKit: 3.3V 를 숫자 화면과 장애물 센서가 나눠 쓰므로 보드 아래 + − 줄 띠(3V3 · GND)를 둔다(45장과 같은 꼴).
//       장애물 DO → TX2(17), 숫자 화면 CLK · DIO → D18 · D19 (아래 줄에 F-F 로 곧게 올라감).
// 확장 보드: 점퍼는 평소대로 3.3V (서보가 없고, 초음파 VCC 는 늘 5V 인 위 줄 5V 칸 S). 장애물 센서 → 아래 줄 P17 칸 S · V · G,
//       숫자 화면 CLK · DIO → P18 · P19 칸 S, VCC → P19 칸 V, GND → P21 칸 G (6장과 같은 꼴). 센서가 위, 숫자 화면이 그 아래라 선이 건너지 않는다.
import { COLORS as C, compose, connectionTable, ffSideWire, ffWire, mfWire, mmWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, irObstacle, IROBS, tm1637, ultrasonic } from "../parts.mjs";
import { railCol } from "./11-button-touch.mjs";
import { echoDivider, echoRows } from "../echo-divider.mjs";
import { placeBoardBelow, rgbLaneY, rgbModuleRows, rgbModuleSet } from "./rgb-module-kit.mjs";

const BB_RAILS = { top: false, bottom: true };
const TM = { CLK: C.blue, DIO: C.purple, VCC: C.red, GND: C.black };
const OBS = { DO: C.teal, VCC: C.red, GND: C.black };
const TITLE = "이렇게 꽂아요 — 1번 칸 초음파 · 2번 칸 장애물 감지 센서 · 숫자 화면 · RGB LED 모듈";

/* ───── ESP32 Plus ───── */
function plus() {
  const bb = breadboard({ x: 32, y: 8, cols: 30, rails: BB_RAILS });
  const bbB = bb.y + bb.h;
  const MOD_Y2 = bbB + 34, mx = 470;
  const lY = rgbLaneY(MOD_Y2, bbB);
  const uy = bbB + 40, tipGap = 10;
  const u = ultrasonic(40, uy, { titleAt: { x: 116, y: uy - 14 } });
  const tip = u.pins.VCC.y;
  const b = placeBoardBelow((y) => makePlus({ x: 96, y }), Math.max(bbB + 52, tip + tipGap * 4 + 34), lY);
  const parts = [bb.svg, u.svg], wires = [], used = [];
  const R = (s, c) => bb.rail("bottom", s, c);
  const minusY = R("-", 1).y;

  // Echo 전압 나누기: Echo 14번 줄 → 10kΩ 두 개(나란히) → 17번 줄(→ io12) → 10kΩ 하나 → 20번 줄(→ 아래 − 줄)
  const div = echoDivider(bb, 14, { order: "echo-first" });
  parts.push(...div.svg);
  const gndCol = div.cols.gnd, gH = bb.hole(gndCol, "j");
  wires.push(mmWire(gH, R("-", railCol(gndCol)), C.black, [{ x: gH.x, y: minusY }], "orth"));
  // 아래 − 줄 ← io14 기둥 G 핀 (곧게 올라가 21번 칸)
  const g14 = b.triple(14).G, g14In = R("-", 21);
  wires.push(mfWire(g14, g14In, C.black, [{ x: g14.x, y: g14In.y }], "orth"));
  used.push(g14);

  // RGB LED 모듈: 브레드보드와 보드 사이 오른쪽. R · G · B → io27 · io25 · io26 (F-F), − → 모듈 왼쪽 위 아래 − 줄 (M-F)
  const t = { R: b.gpio(27), G: b.gpio(25), B: b.gpio(26) };
  const rgb = rgbModuleSet({ x: mx, y: MOD_Y2, t, laneY: lY, gnd: { hole: R("-", railCol(bb.nearestCol(mx - 16, true))) } });
  parts.push(rgb.svg);
  wires.push(...rgb.wires);
  used.push(t.R, t.G, t.B);

  // 초음파: GND 가 가장 높은 길, 다음 Echo (둘 다 오른쪽으로 돌아 올라가 아래 − 줄 · Echo 줄), Trig, VCC 가 가장 낮은 길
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

  // 장애물 감지 센서(2번 칸): 보드 오른쪽, 핀이 위로 (왼→오 VCC GND DO). 기둥 아래 빈 띠를 지나 io17 기둥 S · V · G
  const o17 = b.triple(17);
  const lane = (k) => b.lane.top + 4 + k * 6;
  const m = irObstacle(556, lane(2) + 26, { side: "top", titleAt: { x: 582, y: lane(2) + 26 + IROBS.h + 18 } });
  parts.push(m.svg);
  const run = (p, pin, color, dx, k) => ffWire(p, pin, color, [{ x: p.x, y: lane(k) }, { x: o17.S.x + dx, y: lane(k) }, { x: o17.S.x + dx, y: pin.y + 4 }], "orth");
  wires.push(run(m.pins.VCC, o17.V, OBS.VCC, -6, 2), run(m.pins.GND, o17.G, OBS.GND, 0, 1), run(m.pins.DO, o17.S, OBS.DO, 6, 0));
  used.push(o17.S, o17.V, o17.G);

  // 숫자 화면: 보드 아래 왼쪽, 핀이 오른쪽. VCC · GND → 아래 줄 3V3 · GND,
  // CLK · DIO → 보드 왼쪽 바깥을 따라 올라가 보드 바로 위 길에서 위 한 줄 io18 · io19 (초음파 선 아래로)
  const boardBottom = b.bounds.y + 275;
  const tmY = b.bounds.y + 330;
  const tmd = tm1637(0, tmY, { titleAt: { x: 115, y: tmY + 132 + 18 } });
  parts.push(tmd.svg);
  const q = { CLK: b.gpio(18), DIO: b.gpio(19), VCC: b.power("3V3"), GND: b.power("GND", 1) };
  const P = tmd.pins;
  const yG = boardBottom + 8, yV = boardBottom + 16;
  wires.push(ffSideWire(P.VCC, q.VCC, TM.VCC, [{ x: P.VCC.x + 37, y: P.VCC.y }, { x: P.VCC.x + 37, y: yV }, { x: q.VCC.x, y: yV }]));
  wires.push(ffSideWire(P.GND, q.GND, TM.GND, [{ x: P.GND.x + 46, y: P.GND.y }, { x: P.GND.x + 46, y: yG }, { x: q.GND.x, y: yG }]));
  const yD = boardBottom + 24, yC = boardBottom + 32;
  const xD = 26, xC = 16;
  const topC = b.bounds.y + 8, topD = b.bounds.y + 16;
  wires.push(ffSideWire(P.CLK, q.CLK, TM.CLK, [{ x: P.CLK.x + 19, y: P.CLK.y }, { x: P.CLK.x + 19, y: yC }, { x: xC, y: yC }, { x: xC, y: topC }, { x: q.CLK.x, y: topC }]));
  wires.push(ffSideWire(P.DIO, q.DIO, TM.DIO, [{ x: P.DIO.x + 28, y: P.DIO.y }, { x: P.DIO.x + 28, y: yD }, { x: xD, y: yD }, { x: xD, y: topD }, { x: q.DIO.x, y: topD }]));
  used.push(q.CLK, q.DIO, q.VCC, q.GND);

  const rows = [
    { colors: [C.red, C.yellow], part: "초음파 VCC · Trig", to: "5V · io13 (위 한 줄에 바로)" },
    ...echoRows(div, { echoColor: C.purple, pinColor: C.teal, pinLabel: "io12 핀" }).slice(0, 2),
    { color: C.black, part: `${div.cols.mid}번 줄 → 10kΩ 하나 → ${div.cols.gnd}번 줄`, to: "아래 − 줄 (점퍼)" },
    { color: C.black, part: "초음파 GND · io14 기둥 G 핀", to: "아래 − 줄 (G 는 모두 GND)" },
    ...rgbModuleRows(t, (p) => `${p.label} (위 한 줄)`, "아래 − 줄 (M-F 선, 모듈 왼쪽 위)"),
    { colors: [OBS.DO, OBS.VCC, OBS.GND], part: "장애물 감지 센서 DO · VCC · GND", to: "io17 기둥 S · V · G (보드 오른쪽에서)" },
    { colors: [TM.CLK, TM.DIO], part: "숫자 화면 CLK · DIO", to: "io18 · io19 (위 한 줄, 보드 왼쪽을 돌아서)" },
    { colors: [TM.VCC, TM.GND], part: "숫자 화면 VCC · GND", to: "3V3 · GND (아래 줄)" },
  ];
  const table = connectionTable(tmd.pins.GND.y + 92, TITLE, rows, "plus");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 기본 보드(DevKit 38핀) ─────
 * 위 브레드보드의 아래 + − 줄은 5V(VIN) · GND (초음파), 보드 아래 + − 줄 띠는 3V3 · GND (장애물 센서 · 숫자 화면).
 * 띠 아래에 장애물 센서(핀이 위로, DO 가 TX2 바로 아래), 그 아래에 숫자 화면(핀 끝이 D18 바로 왼쪽).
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
  const upToPlus = (x) => [{ x, y: plusY }];

  // Echo 전압 나누기: Echo 18번 줄 → 10kΩ 두 개(나란히) → 21번 줄(→ D12) → 10kΩ 하나 → 24번 줄(→ 아래 − 줄)
  const div = echoDivider(bb, 18, { order: "echo-first" });
  parts.push(...div.svg);
  wires.push(mmWire(div.holes.gndBoard, R("-", railCol(div.cols.gnd)), C.black, [{ x: div.holes.gndBoard.x, y: minusY }], "orth"));

  // 초음파: 브레드보드와 보드 사이 왼쪽(핀이 아래로), Trig 가 D13 바로 위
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
  // VIN → 곧게 올라가 + 줄 4번 칸
  const vin = b.power("5V"), vinX = col(5);
  wires.push(mfWire(vin, R("+", 4), C.red, [{ x: vin.x, y: top - 8 }, { x: vinX, y: top - 8 }, ...upToPlus(vinX)], "orth"));
  used.push(vin);

  // RGB LED 모듈: 브레드보드와 보드 사이 오른쪽. R · G · B → D27 · D25 · D26 (F-F), − → 모듈 왼쪽 위 아래 − 줄 22번 칸 (M-F)
  const t = { R: b.gpio(27), G: b.gpio(25), B: b.gpio(26) };
  const rgb = rgbModuleSet({ x: mx, y: MOD_Y2, t, laneY: lY, gnd: { hole: R("-", 22) } });
  parts.push(rgb.svg);
  wires.push(...rgb.wires);
  used.push(t.R, t.G, t.B);

  // 보드 GND(아래 줄 가운데) → 보드 아래로 돌아 왼쪽 바깥 길 → 위 브레드보드 − 줄 3번 칸
  const gBot = b.power("GND", 1), gRail = R("-", 3);
  wires.push(mfWire(gBot, gRail, C.black, [{ x: gBot.x, y: bot + 10 }, { x: 40, y: bot + 10 }, { x: 40, y: bbB + 26 }, { x: gRail.x, y: bbB + 26 }], "orth"));
  used.push(gBot);

  // 보드 아래 + − 줄 띠 (3V3 · GND): 장애물 센서와 숫자 화면이 나눠 쓴다
  const strip = breadboard({ x: 72, y: bot + 34, cols: 30, railsOnly: true });
  parts.push(strip.svg);
  const rail = (s, c) => strip.rail("top", s, c);
  const sPlusY = rail("+", 1).y, sMinusY = rail("-", 1).y, jogY = sPlusY - 12;
  const v33 = b.power("3V3"), g2 = b.power("GND2");
  // 3V3(위 줄 오른쪽 끝) → 보드 오른쪽 바깥 길로 띠 + 줄 오른쪽 끝
  const pR = rail("+", 30);
  wires.push(mfWire(v33, pR, C.red, [{ x: v33.x, y: top - 10 }, { x: 628, y: top - 10 }, { x: 628, y: jogY }, { x: pR.x, y: jogY }], "orth"));
  // 아래 줄 오른쪽 끝 GND → 곧게 내려가 띠 − 줄 (+ 줄 구멍 사이로)
  const mG = rail("-", strip.nearestCol(g2.x, true));
  wires.push(mfWire(g2, mG, C.black, [{ x: g2.x, y: jogY + 4 }, { x: mG.x - 8, y: jogY + 4 }, { x: mG.x - 8, y: sMinusY }], "orth"));
  used.push(v33, g2);

  // 장애물 감지 센서: 띠 아래, 핀이 위로 (왼→오 VCC GND DO). DO 는 띠의 틈을 지나 TX2(17) 로 곧게, VCC · GND 는 띠로
  const tx2 = b.gpio(17);
  const oy = strip.y + strip.h + 56;
  const m = irObstacle(tx2.x - 52, oy, { side: "top", titleAt: { x: tx2.x - 64, y: oy + 60, anchor: "end" } });
  parts.push(m.svg);
  const below = (pin, k) => pin.y - 12 - 12 * k;
  const toRail = (pin, s, c, color, k) => { const h = rail(s, c); return mfWire(h, pin, color, [{ x: h.x, y: below(pin, k) }, { x: pin.x, y: below(pin, k) }], "orth"); };
  wires.push(toRail(m.pins.VCC, "+", strip.nearestCol(m.pins.VCC.x - 30, true), OBS.VCC, 0));
  wires.push(toRail(m.pins.GND, "-", strip.nearestCol(m.pins.GND.x - 30, true), OBS.GND, 1));
  wires.push(ffWire(m.pins.DO, tx2, OBS.DO, [], "line"));
  used.push(tx2);

  // 숫자 화면: 장애물 센서 아래, 핀 끝이 D18 바로 왼쪽. CLK · DIO 는 옆으로 나와 곧게 올라가 D18 · D19, VCC · GND 는 띠로
  const d18 = b.gpio(18), d19 = b.gpio(19);
  const ty = oy + IROBS.h + 50;
  const tmd = tm1637(d18.x - 8 - 260.7, ty, { titleAt: { x: d18.x - 8 - 260.7 + 115, y: ty - 14 } });
  parts.push(tmd.svg);
  const P = tmd.pins;
  wires.push(ffSideWire(P.CLK, d18, TM.CLK, [{ x: d18.x, y: P.CLK.y }]));
  wires.push(ffSideWire(P.DIO, d19, TM.DIO, [{ x: d19.x, y: P.DIO.y }]));
  const tv = rail("+", strip.nearestCol(d19.x + 44, true)), tg = rail("-", strip.nearestCol(d19.x + 70, true));
  wires.push(wire2(P.VCC, tv, TM.VCC, d19.x + 22));
  wires.push(wire2(P.GND, tg, TM.GND, d19.x + 36));
  used.push(d18, d19);

  const rows = [
    { color: C.red, part: "VIN(5V) · 초음파 VCC", to: "위 브레드보드 아래 + 줄" },
    { color: C.black, part: "GND(아래 줄 가운데) · 초음파 GND", to: "위 브레드보드 아래 − 줄" },
    { color: C.yellow, part: "초음파 Trig", to: "D13 (보드에 바로)" },
    ...echoRows(div, { echoColor: C.purple, pinColor: C.teal, pinLabel: "D12 핀" }).slice(0, 2),
    { color: C.black, part: `${div.cols.mid}번 줄 → 10kΩ 하나 → ${div.cols.gnd}번 줄`, to: "아래 − 줄 (점퍼)" },
    ...rgbModuleRows(t, (p) => `${p.label} (보드에 바로)`, "위 브레드보드 아래 − 줄 (M-F 선, 모듈 왼쪽 위)"),
    { colors: [C.red, C.black], part: "3V3 · 아래 줄 오른쪽 끝 GND", to: "보드 아래 띠 + 줄 · − 줄" },
    { colors: [OBS.DO, OBS.VCC, OBS.GND], part: "장애물 감지 센서 DO · VCC · GND", to: "TX2(17) · 띠 + 줄 · 띠 − 줄" },
    { colors: [TM.CLK, TM.DIO], part: "숫자 화면 CLK · DIO", to: "D18 · D19 (아래 줄)" },
    { colors: [TM.VCC, TM.GND], part: "숫자 화면 VCC · GND", to: "띠 + 줄 · 띠 − 줄" },
  ];
  const table = connectionTable(P.GND.y + 80, TITLE, rows, "devkit");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/** 옆으로 누운 핀에서 x 까지 나와, 곧게 올라가 띠 구멍에 */
function wire2(pin, hole, color, x) {
  return ffSideWire(pin, hole, color, [{ x, y: pin.y }, { x, y: hole.y + 8 }, { x: hole.x, y: hole.y + 8 }]);
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit), 점퍼 3.3V ───── */
function expansion() {
  const bb = breadboard({ x: 22, y: 8, cols: 30, rails: BB_RAILS });
  const bbB = bb.y + bb.h;
  const R = (s, c) => bb.rail("bottom", s, c);
  const minusY = R("-", 1).y;
  const MOD_Y2 = bbB + 44, mx = 440;
  const lY = rgbLaneY(MOD_Y2, bbB);
  const uy = bbB + 40, tipGap = 10;
  const u = ultrasonic(40, uy, { titleAt: { x: 116, y: uy - 14 } });
  const tip = u.pins.VCC.y;
  const b = placeBoardBelow((y) => makeExpansion({ x: 22, y, jumper: "3V3" }), Math.max(bbB + 62, tip + tipGap * 4 + 24), lY);
  const top = b.bounds.y, edge = top + 314; // 기판 아래 끝 (bounds.h 에는 아래 메모 한 줄이 들어 있다)
  const parts = [bb.svg, u.svg], wires = [], used = [];

  // Echo 전압 나누기: Echo 15번 줄 → 10kΩ 두 개(나란히) → 18번 줄(→ P12) → 10kΩ 하나 → 21번 줄(→ 아래 − 줄)
  const div = echoDivider(bb, 15, { order: "echo-first" });
  parts.push(...div.svg);
  wires.push(mmWire(div.holes.gndBoard, R("-", railCol(div.cols.gnd)), C.black, [{ x: div.holes.gndBoard.x, y: minusY }], "orth"));

  const v5 = b.power("5V"), trig = b.gpio(13), echo = b.gpio(12);
  const ugRail = R("-", 11);
  const ln = (k) => tip + tipGap * k;
  wires.push(
    mfWire(u.pins.GND, ugRail, C.black, [{ x: u.pins.GND.x, y: ln(1) }, { x: ugRail.x, y: ln(1) }], "orth"),
    mfWire(u.pins.Echo, div.holes.echo, C.purple, [{ x: u.pins.Echo.x, y: ln(2) }, { x: div.holes.echo.x, y: ln(2) }], "orth"),
    ffWire(u.pins.Trig, trig, C.yellow, [{ x: u.pins.Trig.x, y: ln(3) }, { x: trig.x, y: ln(3) }], "orth"),
    ffWire(u.pins.VCC, v5, C.red, [{ x: u.pins.VCC.x, y: ln(4) }, { x: v5.x, y: ln(4) }], "orth"),
  );
  wires.push(mfWire(echo, div.holes.pin, C.teal, [{ x: echo.x, y: bbB + 16 }, { x: div.holes.pin.x, y: bbB + 16 }], "orth"));
  used.push(v5, trig, echo);

  // RGB LED 모듈: 브레드보드와 보드 사이 오른쪽. R · G · B → P27 · P25 · P26 칸 S (F-F), − → 모듈 왼쪽 위 아래 − 줄 (M-F)
  const t = { R: b.gpio(27), G: b.gpio(25), B: b.gpio(26) };
  const rgb = rgbModuleSet({ x: mx, y: MOD_Y2, t, laneY: lY, gnd: { hole: R("-", railCol(bb.nearestCol(mx - 16, true))) } });
  parts.push(rgb.svg);
  wires.push(...rgb.wires);
  used.push(t.R, t.G, t.B);
  // 아래 − 줄 ← 가장 가까운 G 핀 (검정 G 는 모두 GND)
  const gIn = R("-", 19);
  const gTop = b.ground(gIn, { side: "top", avoid: used });
  wires.push(mfWire(gTop, gIn, C.black, [{ x: gTop.x, y: gIn.y }], "orth"));
  used.push(gTop);

  // 장애물 감지 센서: 보드 아래, 핀이 위로 (왼→오 VCC GND DO), DO 가 P17 칸 S 바로 아래.
  // DO 는 S 로 곧게, VCC 는 왼쪽 칸 사이 틈으로 올라가 V, GND 는 오른쪽 칸 사이 틈으로 올라가 G
  const o17 = b.triple(17);
  const m = irObstacle(o17.S.x - 52, edge + 70, { side: "top", titleAt: { x: o17.S.x - 64, y: edge + 140, anchor: "end" } });
  parts.push(m.svg);
  const half = 9.9;
  wires.push(
    ffWire(m.pins.DO, o17.S, OBS.DO),
    ffWire(m.pins.VCC, o17.V, OBS.VCC, [{ x: m.pins.VCC.x, y: edge + 22 }, { x: o17.S.x - half, y: edge + 22 }, { x: o17.S.x - half, y: o17.V.y }], "orth"),
    ffWire(m.pins.GND, o17.G, OBS.GND, [{ x: m.pins.GND.x, y: edge + 36 }, { x: o17.S.x + half, y: edge + 36 }, { x: o17.S.x + half, y: o17.G.y }], "orth"),
  );
  used.push(o17.S, o17.V, o17.G);

  // 숫자 화면: 장애물 센서 아래, 핀 끝이 P18 칸 바로 왼쪽. CLK → P18 칸 S, DIO → P19 칸 S 로 곧게,
  // VCC → P19 칸 V(P19 · P21 사이 틈), GND → P21 칸 G(P21 오른쪽 틈)
  const s18 = b.triple(18), s19 = b.triple(19), s21 = b.triple(21);
  const q = { CLK: s18.S, DIO: s19.S, VCC: s19.V, GND: s21.G };
  const ty = m.pins.DO.y + IROBS.h + 50;
  const tmd = tm1637(q.CLK.x - 8 - 260.7, ty);
  parts.push(tmd.svg);
  const P = tmd.pins;
  const seamV = (s19.S.x + s21.S.x) / 2, seamG = s21.S.x + (s21.S.x - s19.S.x) / 2;
  wires.push(ffSideWire(P.CLK, q.CLK, TM.CLK, [{ x: q.CLK.x, y: P.CLK.y }]));
  wires.push(ffSideWire(P.DIO, q.DIO, TM.DIO, [{ x: q.DIO.x, y: P.DIO.y }]));
  wires.push(ffSideWire(P.VCC, q.VCC, TM.VCC, [{ x: seamV, y: P.VCC.y }, { x: seamV, y: q.VCC.y }]));
  wires.push(ffSideWire(P.GND, q.GND, TM.GND, [{ x: seamG, y: P.GND.y }, { x: seamG, y: q.GND.y }]));
  used.push(q.CLK, q.DIO, q.VCC, q.GND);

  const rows = [
    { colors: [C.red, C.yellow], part: "초음파 VCC · Trig", to: "위 줄 5V 칸 S · P13 칸 S (바로)" },
    ...echoRows(div, { echoColor: C.purple, pinColor: C.teal, pinLabel: "P12 칸 S" }).slice(0, 2),
    { color: C.black, part: `${div.cols.mid}번 줄 → 10kΩ 하나 → ${div.cols.gnd}번 줄`, to: "아래 − 줄 (점퍼)" },
    { color: C.black, part: `초음파 GND · 위 줄 ${gTop.label} 핀`, to: "아래 − 줄 (검정 G 는 모두 GND)" },
    ...rgbModuleRows(t, (p) => `${p.label} 칸 S`, "아래 − 줄 (M-F 선, 모듈 왼쪽 위)"),
    { colors: [OBS.DO, OBS.VCC, OBS.GND], part: "장애물 감지 센서 DO · VCC · GND", to: "아래 줄 P17 칸 S · V · G" },
    { colors: [TM.CLK, TM.DIO], part: "숫자 화면 CLK · DIO", to: "아래 줄 P18 칸 S · P19 칸 S" },
    { colors: [TM.VCC, TM.GND], part: "숫자 화면 VCC · GND", to: "P19 칸 V (점퍼 3.3V) · P21 칸 G" },
  ];
  const table = connectionTable(P.GND.y + 80, TITLE, rows, b.legend);
  return { body: compose(b.draw(used, { note: "left" }), parts, wires, [table.svg]), height: table.bottom };
}

const T = {
  plus: "주차장 빈자리 안내 배선도(ESP32 Plus 확장 보드): 브레드보드는 보드 위, 초음파 센서(1번 칸)는 브레드보드와 보드 사이 왼쪽에 핀이 아래로, RGB LED 모듈은 그 오른쪽. 초음파 VCC · Trig 는 위 한 줄 5V · io13 에 F-F 듀폰선으로 바로. Echo 는 브레드보드 14번 줄 → 10kΩ 저항 두 개(나란히) → 17번 줄 → io12, 17번 줄 → 10kΩ 저항 하나 → 20번 줄 → 아래 − 줄. 초음파 GND 와 io14 기둥 G 핀도 아래 − 줄. 모듈 R → io27, G → io25, B → io26 은 F-F 선으로 바로, − → 아래 − 줄(M-F 선). 장애물 감지 센서(2번 칸)는 보드 오른쪽에 핀이 위로: DO · VCC · GND → io17 기둥 S · V · G. 숫자 화면(TM1637)은 보드 아래 왼쪽, 핀이 오른쪽: VCC · GND → 아래 줄 3V3 · GND, CLK · DIO → 보드 왼쪽 바깥을 돌아 위 한 줄 io18 · io19",
  devkit: "기본 보드(ESP32 DevKit 38핀) 주차장 빈자리 안내 배선도: 위 브레드보드의 아래 + 줄은 VIN(5V), − 줄은 GND(아래 줄 가운데, 보드 왼쪽 바깥 길). 초음파 센서(1번 칸) Trig → D13 에 바로, VCC · GND → + − 줄, Echo 는 18번 줄 → 10kΩ 저항 두 개(나란히) → 21번 줄 → D12, 21번 줄 → 10kΩ 저항 하나 → 24번 줄 → 아래 − 줄. RGB LED 모듈 R → D27, G → D25, B → D26 은 F-F 선으로 바로, − → 아래 − 줄. 보드 아래 + − 줄 띠: 3V3 → + 줄(보드 오른쪽 바깥 길), 아래 줄 오른쪽 끝 GND → − 줄. 장애물 감지 센서(2번 칸)는 띠 아래에 핀이 위로: DO → TX2(17), VCC · GND → 띠. 숫자 화면(TM1637)은 그 아래: CLK · DIO → D18 · D19, VCC · GND → 띠",
  expansion: "확장 보드(ESP32 38핀 확장 보드 + DevKit) 주차장 빈자리 안내 배선도: JUMP 점퍼는 평소 자리(3.3V 쪽)라 V 줄이 3.3V. 브레드보드는 보드 위, 초음파 센서(1번 칸)는 브레드보드와 보드 사이 왼쪽, RGB LED 모듈은 그 오른쪽. 초음파 VCC → 위 줄 5V 칸 S 핀(점퍼와 상관없이 늘 5V), Trig → P13 칸 S 핀. Echo 는 15번 줄 → 10kΩ 저항 두 개(나란히) → 18번 줄 → P12 칸 S 핀, 18번 줄 → 10kΩ 저항 하나 → 21번 줄 → 아래 − 줄. 초음파 GND 와 위 줄 G 핀(검정 G 핀은 모두 GND)도 아래 − 줄. 모듈 R → P27 칸 S, G → P25 칸 S, B → P26 칸 S, − → 아래 − 줄. 장애물 감지 센서(2번 칸)는 보드 아래에 핀이 위로: DO · VCC · GND → 아래 줄 P17 칸 S · V · G. 숫자 화면(TM1637)은 그 아래: CLK → P18 칸 S, DIO → P19 칸 S, VCC → P19 칸 V, GND → P21 칸 G",
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wpk", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wpkk", T.devkit, r.body, r.height); },
    expansion: () => { const r = expansion(); return svgDoc("wpkx", T.expansion, r.body, r.height); },
  },
};
