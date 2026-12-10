// 융합 F5 "스마트 지팡이" — 초음파(Trig 13 · Echo 12, 5V), 수동 부저 + → 25번(ESP32 Plus 에 io15 가 없어 15번에서 옮김),
// LED(26번) + 220Ω, 조도 센서 모듈(LM393 · 4핀 VCC GND DO AO) AO → 36번, 틸트 스위치 + 10kΩ → 14번.
// 코드: 빛 값이 클수록 어둡다(> 2500) → 모듈 안이 "VCC — 10kΩ — AO — 포토레지스터 — GND" 라 그대로 맞다.
//       DO · 파란 가변저항은 쓰지 않는다. 모듈 VCC 는 늘 3.3V(브레드보드 + 줄) — 5V 를 주면 AO 가 3.3V 를 넘어 36번에 들어갈 수 있다.
//       틸트는 누우면 1 → 풀업: 3V3 — 10kΩ — 14번 — 틸트 스위치 — GND (서 있으면 구슬이 다리를 이어 0).
// 초음파 Echo 는 5V 신호라 전압 나누기로 12번에: Echo → 10kΩ 두 개(나란히) → (가운데 줄 = 12번 선) → 10kΩ 하나 → GND.
// Plus: 400칸 브레드보드 하나를 보드 위에(기본 보드와 같은 꼴). 초음파 VCC · Trig 는 위 한 줄 5V · io13 에 바로.
//       Echo 는 같은 브레드보드 아래 칸 2 · 5 · 8번 줄의 저항 셋을 거쳐 io12 로, 초음파 GND 와 보드 GND(위 줄)는 8번 줄에서 만난다.
// DevKit: 초음파 VCC · GND · Trig 는 VIN · GND · D13 에 바로. Echo 는 큰 브레드보드 2 · 5 · 8번 줄의 저항 셋을 거쳐 D12 로,
//       8번 줄은 − 줄로 점퍼. 브레드보드는 보드 위, 3V3 · GND(아래 줄)만 보드 왼쪽 바깥 길로.
//       조도 센서 모듈은 브레드보드 오른쪽 아래(핀이 위로): VCC · GND 는 아래 − + 줄 오른쪽 끝으로(아래 줄은 − 가 위, + 가 아래라 엇갈리지 않는다),
//       AO 는 모듈 오른쪽으로 돌아 내려와 VP(36).
import { COLORS as C, compose, connectionTable, ffWire, mfWire, mmWire, note, svgDoc, wire } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, buzzer, ldrModule, led, resistor, tiltSwitch, ultrasonic } from "../parts.mjs";
import { echoDivider, echoRows } from "../echo-divider.mjs";

const TEN_K = ["#8b5a2b", "#212529", "#f76707"]; // 갈 검 주

/**
 * 브레드보드 한쪽 칸(half: "top" 이면 a~e 에 다리, 신호는 a / "bottom" 이면 f~j, 신호는 j)에 회로 넷.
 *   tilt: { r, n, t } 10kΩ (n)~(r) → r 은 + 줄, 틸트 (n)~(t) → t 는 − 줄, n ← 14번
 *   buz: { plus, minus } 수동 부저, minus → − 줄, plus ← 25번
 *   led: { sig, anode, cathode } 220Ω (sig)~(anode), LED, cathode → − 줄, sig ← 26번
 * (빛은 조도 센서 모듈이라 브레드보드에 꽂지 않는다)
 */
function circuits(bb, side, { tilt, buz, led: L }, railCol = (c) => c) {
  const top = side === "top";
  const [legRow, resRow, sigRow] = top ? ["e", "c", "a"] : ["f", "h", "j"];
  const R = (s, c) => bb.rail(side, s, railCol(c));
  const svg = [], jumpers = [];
  const lift = top ? { up: false, lift: 30 } : {};
  [tilt.r, tilt.n, tilt.t, buz.plus, buz.minus, L.sig, L.anode, L.cathode].forEach((c) => bb.tint(c, side));
  // 틸트(풀업)
  svg.push(resistor(bb.hole(tilt.n, resRow), bb.hole(tilt.r, resRow), { bands: TEN_K, label: "10kΩ" }).svg);
  svg.push(tiltSwitch(bb.hole(tilt.n, legRow), bb.hole(tilt.t, legRow), lift).svg);
  jumpers.push(mmWire(bb.hole(tilt.r, sigRow), R("+", tilt.r), C.red, [], "line"));
  jumpers.push(mmWire(bb.hole(tilt.t, sigRow), R("-", tilt.t), C.black, [], "line"));
  // 수동 부저
  svg.push(buzzer(bb.hole(buz.plus, legRow), bb.hole(buz.minus, legRow), top ? { up: false, lift: 28 } : {}).svg);
  jumpers.push(mmWire(bb.hole(buz.minus, sigRow), R("-", buz.minus), C.black, [], "line"));
  // LED
  svg.push(resistor(bb.hole(L.sig, resRow), bb.hole(L.anode, resRow), { label: "220Ω" }).svg);
  svg.push(led(bb.hole(L.anode, legRow), bb.hole(L.cathode, legRow), "#e03131", top ? { up: false, lift: 32 } : {}).svg);
  jumpers.push(mmWire(bb.hole(L.cathode, sigRow), R("-", L.cathode), C.black, [], "line"));
  return { svg, jumpers, hole: (c) => bb.hole(c, sigRow), R };
}

/** + − 줄에서 구멍이 있는 열 (6·12·18… 은 비어 있어 옆 열로) */
const railHole = (c) => ((c - 1) % 6 === 5 ? c - 1 : c);

/* ───── ESP32 Plus ─────
 * 400칸 브레드보드 하나에 모두 (기본 보드와 같은 꼴): 브레드보드는 보드 위, 회로 넷은 아래 칸(f~j), Echo 전압 나누기도 같은 아래 칸 2 · 5 · 8번 줄.
 * 위 줄 핀(io14 · io25 · io26 · io12 · GND)은 곧게 올라가 j 칸에, 아래 줄 3V3 · GND 는 보드 왼쪽 바깥으로 돌아 아래 + − 줄 왼쪽 끝에.
 * 초음파(핀이 아래)는 브레드보드와 보드 사이 왼쪽: VCC · Trig 는 5V · io13 에 바로, Echo · GND 는 센서 오른쪽으로 돌아 올라가 2 · 8번 줄에.
 * 조도 센서 모듈은 보드 오른쪽(핀이 위로): VCC · GND 는 곧게 올라가 아래 + − 줄 오른쪽 끝, AO 는 모듈 오른쪽으로 돌아 아래 줄 io36.
 */
const PLUS_SPEC = { tilt: { r: 9, n: 12, t: 14 }, buz: { minus: 16, plus: 18 }, led: { cathode: 20, anode: 21, sig: 24 } };
function plus() {
  const bb = breadboard({ x: 40, y: 8, cols: 30, rails: { top: false, bottom: true } });
  const below = bb.y + bb.h;
  const spec = PLUS_SPEC;
  const c = circuits(bb, "bottom", spec);
  const div = echoDivider(bb, 2, { order: "echo-first" });
  const parts = [bb.svg, ...c.svg, ...div.svg], wires = [], used = [];
  const b = makePlus({ x: 96, y: below + 218 });
  const top = b.bounds.y, bot = top + b.bounds.h;

  // 초음파: VCC · Trig 는 위 줄 5V · io13 에 바로
  const u = ultrasonic(36, below + 66, { titleAt: { x: 112, y: below + 52, anchor: "middle" } });
  parts.push(u.svg);
  const t = { VCC: b.power("5V"), GND: b.power("GND"), Trig: b.gpio(13), Echo: b.gpio(12) };
  wires.push(ffWire(u.pins.VCC, t.VCC, C.red), ffWire(u.pins.Trig, t.Trig, C.yellow));
  used.push(t.VCC, t.GND, t.Trig, t.Echo);
  // Echo · GND: 센서 아래로 조금 내려와 센서 오른쪽으로 올라간다. Echo → 2번 줄(j), GND → 8번 줄(i, 8 · 9번 열 사이로 올라가 옆에서)
  const e = u.pins.Echo, g = u.pins.GND, h = div.holes, lane = { pin: below + 12, board: below + 20, gnd: below + 28, echo: below + 36 };
  const riseG = u.pins.GND.x + 56, riseE = riseG + 12;
  wires.push(mfWire(g, h.gndSensor, C.black, [{ x: g.x, y: g.y + 8 }, { x: riseG, y: g.y + 8 }, { x: riseG, y: lane.gnd }, { x: h.gndSensor.x + 8, y: lane.gnd }, { x: h.gndSensor.x + 8, y: h.gndSensor.y }], "orth"));
  wires.push(mfWire(e, h.echo, C.green, [{ x: e.x, y: e.y + 16 }, { x: riseE, y: e.y + 16 }, { x: riseE, y: lane.echo }, { x: h.echo.x, y: lane.echo }], "orth"));
  // io12 → 5번 줄(j), 보드 GND(위 줄) → 8번 줄(j): 곧게 올라가 가로 길로
  wires.push(mfWire(t.Echo, h.pin, C.pink, [{ x: t.Echo.x, y: lane.pin }, { x: h.pin.x, y: lane.pin }], "orth"));
  wires.push(mfWire(t.GND, h.gndBoard, C.black, [{ x: t.GND.x, y: lane.board }, { x: h.gndBoard.x, y: lane.board }], "orth"));

  // 위 줄 io14 · io25 · io26 → 회로 신호 줄 (곧게)
  const p14 = b.gpio(14), p25 = b.gpio(25), p26 = b.gpio(26), s36 = b.gpio(36);
  wires.push(mfWire(p14, c.hole(spec.tilt.n), C.blue), mfWire(p25, c.hole(spec.buz.plus), C.purple), mfWire(p26, c.hole(spec.led.sig), C.orange));
  used.push(p14, p25, p26, s36);
  wires.push(...c.jumpers);

  // 아래 줄 3V3 · GND → 보드 왼쪽 바깥 길 → + − 줄 왼쪽 끝 (센서 아래를 지나)
  const v33 = b.power("3V3"), gnd = b.power("GND", 1);
  wires.push(mfWire(v33, c.R("+", 1), C.red, [{ x: v33.x, y: bot + 12 }, { x: 24, y: bot + 12 }, { x: 24, y: c.R("+", 1).y }], "orth"));
  wires.push(mfWire(gnd, c.R("-", 1), C.black, [{ x: gnd.x, y: bot + 22 }, { x: 12, y: bot + 22 }, { x: 12, y: c.R("-", 1).y }], "orth"));
  used.push(v33, gnd);

  // 조도 센서 모듈: 보드 오른쪽, 핀이 위로 (왼→오 VCC GND DO AO). VCC · GND 는 곧게 올라가 + − 줄 오른쪽 끝(아래 줄은 + 가 위 · − 가 아래라
  // GND 는 + 줄 구멍 사이를 지나요), AO → 모듈 오른쪽으로 돌아 아래 줄 io36
  const mx = 540, my = below + 66;
  const mod = ldrModule(mx, my, { side: "top", titleAt: { x: mx + 42, y: my + 168, anchor: "middle" } });
  // VCC 는 − 줄 구멍 사이(28 · 29번 칸 사이)로 올라가 + 줄 바로 아래에서 꺾어 + 줄 28번 칸에
  const pCol = 28, mCol = 29, m = mod.pins, pHole = c.R("+", pCol), mHole = c.R("-", mCol), aoX = mx + 84 + 10;
  const vx = (pHole.x + mHole.x) / 2;
  wires.push(mfWire(m.VCC, pHole, C.red, [{ x: m.VCC.x, y: below + 16 }, { x: vx, y: below + 16 }, { x: vx, y: pHole.y + 8 }, { x: pHole.x, y: pHole.y + 8 }], "orth"));
  wires.push(mfWire(m.GND, mHole, C.black, [{ x: m.GND.x, y: below + 8 }, { x: mHole.x, y: below + 8 }], "orth"));
  wires.push(ffWire(m.AO, s36, C.teal, [{ x: m.AO.x, y: m.AO.y - 10 }, { x: aoX, y: m.AO.y - 10 }, { x: aoX, y: bot + 12 }, { x: s36.x, y: bot + 12 }], "orth"));
  parts.push(mod.svg);

  const PLUS = { mCol, pCol };
  const [echoRow, pinRow, gndRow] = echoRows(div, { echoColor: C.green, pinColor: C.pink, gndColor: C.black, pinLabel: "io12 (위 줄)", gndLabel: "보드 GND (위 줄)" });
  const rows = [
    { color: C.red, part: "초음파 VCC", to: "5V (위 줄에 바로)" },
    { color: C.yellow, part: "초음파 Trig", to: "io13 (위 줄에 바로)" },
    echoRow, pinRow, gndRow,
    { colors: [C.red, C.black], part: "3V3 · GND (아래 줄)", to: "+ 줄 · − 줄 (보드 왼쪽 바깥으로)" },
    { color: C.blue, part: "io14 (위 줄)", to: `${spec.tilt.n}번 줄 (10kΩ 저항과 틸트 스위치 사이)` },
    { colors: [C.red, C.black], part: `10kΩ ${spec.tilt.r}번 줄 · 틸트 ${spec.tilt.t}번 줄`, to: "+ 줄 · − 줄" },
    { color: C.purple, part: "io25 (위 줄)", to: `${spec.buz.plus}번 줄 수동 부저 + 다리` },
    { color: C.orange, part: "io26 (위 줄)", to: `${spec.led.sig}번 줄 → 220Ω → ${spec.led.anode}번 줄 LED 긴 다리` },
    { color: C.black, part: `부저 − 다리 ${spec.buz.minus}번 · LED 짧은 다리 ${spec.led.cathode}번 줄`, to: "− 줄" },
    { color: C.teal, part: "조도 센서 모듈 AO", to: "io36 (아래 줄에 바로)" },
    { colors: [C.red, C.black], part: "조도 센서 모듈 VCC · GND", to: `+ 줄 ${PLUS.pCol}번 칸 · − 줄 ${PLUS.mCol}번 칸 (DO 는 비워 둬요)` },
  ];
  const table = connectionTable(Math.max(bot + 40, my + 150 + 30), "이렇게 꽂아요 — 초음파 Echo 는 저항 셋을 거쳐 보드로", rows, "plus");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom, rails: PLUS };
}

/* ───── 기본 보드(DevKit 38핀) ───── */
function devkit() {
  const bb = breadboard({ x: 50, y: 8, cols: 24, rails: { top: false, bottom: true } });
  const below = bb.y + bb.h; // 브레드보드 아래 끝
  const b = makeDevkit({ x: 110, y: below + 250 });
  // (보드 핀 선이 꽂히는 12 · 19 · 22 · 26번 줄은 아래 번호 글자가 없는 열 — LED 와 부저는 신호 다리가 뒤쪽에 온다)
  const spec = { tilt: { r: 9, n: 12, t: 14 }, led: { cathode: 15, anode: 16, sig: 19 }, buz: { minus: 20, plus: 22 } };
  const c = circuits(bb, "bottom", spec, railHole);
  // Echo 전압 나누기: 센서 바로 위 2 · 5 · 8번 줄 (Echo 줄 · 가운데 줄 · GND 줄)
  const div = echoDivider(bb, 2, { order: "echo-first" });
  const parts = [bb.svg, ...c.svg, ...div.svg], wires = [], used = [];

  // 초음파: VCC · GND · Trig 는 VIN · GND · D13 에 바로 (센서 이름은 센서와 가로 선 사이에)
  const u = ultrasonic(30, below + 52, { titleAt: { x: 106, y: below + 38, anchor: "middle" } });
  parts.push(u.svg);
  const vin = b.power("5V"), gTop = b.power("GND", 0), trig = b.gpio(13), echo = b.gpio(12);
  wires.push(ffWire(u.pins.VCC, vin, C.red), ffWire(u.pins.GND, gTop, C.black), ffWire(u.pins.Trig, trig, C.yellow));
  used.push(vin, gTop, trig, echo);
  // Echo → 센서 아래로 조금 내려와 센서 옆으로 올라가 센서 위를 지나 Echo 줄로, D12 → 그 바깥으로 올라가 가운데 줄로.
  // + − 줄 구멍과 아래 번호 글자를 가리지 않게 열과 열 사이로 올라가 구멍 바로 아래에서 꺾는다
  const e = u.pins.Echo, h = div.holes, riseX = 198;
  const into = (hole) => [{ x: hole.x + 8, y: hole.y + 7 }, { x: hole.x, y: hole.y + 7 }];
  wires.push(mfWire(e, h.echo, C.green, [{ x: e.x, y: e.y + 18 }, { x: riseX, y: e.y + 18 }, { x: riseX, y: below + 22 }, { x: h.echo.x + 8, y: below + 22 }, ...into(h.echo)], "orth"));
  wires.push(mfWire(echo, h.pin, C.pink, [{ x: echo.x, y: below + 12 }, { x: h.pin.x + 8, y: below + 12 }, ...into(h.pin)], "orth"));
  // GND 줄 → 바로 아래 − 줄
  wires.push(mmWire(h.gndBoard, c.R("-", div.cols.gnd), C.black, [], "line"));

  // 3V3 · GND(아래 줄) → 보드 왼쪽 바깥 길 → + − 줄 왼쪽 끝
  const bot = b.bounds.y + b.bounds.h;
  const v33 = b.power("3V3"), gBot = b.power("GND", 1);
  wires.push(mfWire(v33, c.R("+", 1), C.red, [{ x: v33.x, y: bot + 12 }, { x: 24, y: bot + 12 }, { x: 24, y: c.R("+", 1).y }], "orth"));
  wires.push(mfWire(gBot, c.R("-", 1), C.black, [{ x: gBot.x, y: bot + 22 }, { x: 12, y: bot + 22 }, { x: 12, y: c.R("-", 1).y }], "orth"));
  used.push(v33, gBot);

  const d14 = b.gpio(14), d26 = b.gpio(26), d25 = b.gpio(25), vp = b.gpio(36);
  wires.push(mfWire(d14, c.hole(spec.tilt.n), C.blue), mfWire(d26, c.hole(spec.led.sig), C.orange), mfWire(d25, c.hole(spec.buz.plus), C.purple));
  used.push(d14, d26, d25, vp);
  wires.push(...c.jumpers);

  // 조도 센서 모듈: 브레드보드와 보드 사이 오른쪽, 핀이 위로 (왼→오 VCC GND DO AO).
  // 아래 + − 줄은 + 가 안쪽(위) · − 가 바깥(아래): VCC 는 − 줄 빈 칸(24번 자리)으로 올라가 + 줄 바로 아래에서 꺾어 + 줄 23번 칸,
  // GND 는 곧게 − 줄 25번 칸. AO → 모듈 오른쪽 바깥으로 내려와 VP(36)
  const pHole = c.R("+", 23), mHole = c.R("-", 25), gapX = (pHole.x + mHole.x) / 2;
  const mx = gapX - 8, my = below + 40;
  const mod = ldrModule(mx, my, { side: "top", titleAt: { x: mx + 42, y: my + 168, anchor: "middle" } });
  const m = mod.pins, aoX = mx + 84 + 10;
  wires.push(mfWire(m.VCC, pHole, C.red, [{ x: m.VCC.x, y: below + 18 }, { x: gapX, y: below + 18 }, { x: gapX, y: pHole.y + 8 }, { x: pHole.x, y: pHole.y + 8 }], "orth"));
  wires.push(mfWire(m.GND, mHole, C.black, [{ x: m.GND.x, y: below + 10 }, { x: mHole.x, y: below + 10 }], "orth"));
  wires.push(ffWire(m.AO, vp, C.teal, [{ x: m.AO.x, y: m.AO.y - 10 }, { x: aoX, y: m.AO.y - 10 }, { x: aoX, y: vp.y - 22 }, { x: vp.x, y: vp.y - 22 }], "orth"));
  parts.push(mod.svg);

  const [echoRow, pinRow] = echoRows(div, { echoColor: C.green, pinColor: C.pink, gndColor: C.black, pinLabel: "D12", gndLabel: "" });
  const rows = [
    { colors: [C.red, C.black], part: "초음파 VCC · GND", to: "VIN · GND (보드에 바로)" },
    { color: C.yellow, part: "초음파 Trig", to: "D13 (보드에 바로)" },
    echoRow,
    pinRow,
    { color: C.black, part: `${div.cols.mid}번 줄 → 10kΩ 하나 → ${div.cols.gnd}번 줄`, to: "− 줄" },
    { colors: [C.red, C.black], part: "3V3(위 줄 끝) · GND(아래 줄)", to: "+ 줄 · − 줄" },
    { color: C.blue, part: "D14", to: "12번 줄 (10kΩ 저항과 틸트 스위치 사이)" },
    { colors: [C.red, C.black], part: "10kΩ 9번 줄 · 틸트 14번 줄", to: "+ 줄 · − 줄" },
    { color: C.orange, part: "D26", to: "19번 줄 → 220Ω → 16번 줄 LED 긴 다리" },
    { color: C.purple, part: "D25", to: "22번 줄 수동 부저 + 다리" },
    { color: C.black, part: "LED 짧은 다리 15번 · 부저 − 다리 20번 줄", to: "− 줄" },
    { color: C.teal, part: "조도 센서 모듈 AO", to: "VP(36) (보드에 바로)" },
    { colors: [C.red, C.black], part: "조도 센서 모듈 VCC · GND", to: "+ 줄 23번 칸 · − 줄 25번 칸 (DO 는 비워 둬요)" },
  ];
  const table = connectionTable(bot + 40, "이렇게 꽂아요 — 초음파 Echo 는 저항 셋을 거쳐 보드로", rows, "devkit");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/** 확장 보드 S · V · G 기둥 한 칸에 꽂는 선: from → 세로 lane → 가로 x → 세로 핀 높이 → 핀 */
const columnRun = (from, pin, color, { lane, x, ends = ["f", "f"] }) => wire(from, pin, color, { via: [{ x: from.x, y: lane }, { x, y: lane }, { x, y: pin.y }], style: "orth", ends });

/* ───── 확장 보드(38핀 확장 보드 + DevKit): 점퍼 5V (초음파가 V 줄 전기를 쓴다) ─────
 * 400칸 브레드보드 하나에 모두 (기본 보드와 같은 꼴): 브레드보드는 보드 위, 회로 셋은 아래 칸(f~j) 11~23번 줄,
 * Echo 전압 나누기도 같은 아래 칸 2 · 5 · 8번 줄 (8번 줄 → 아래 − 줄 점퍼).
 * 틸트 풀업 · 조도 센서 모듈의 3.3V 는 전원 헤더 3V(점퍼와 상관없이 3.3V): 보드 왼쪽 바깥으로 올라가 아래 + 줄 왼쪽 끝으로.
 * − 줄은 14번 칸 ← 위 줄 P27 칸 G 핀 한 선(검정 G 핀은 모두 GND).
 * 초음파(핀이 아래)는 브레드보드와 보드 사이 왼쪽: VCC · Trig · GND 는 곧게 내려가 P13 칸 V · S · G,
 *   Echo 는 센서 오른쪽으로 돌아 올라가 2번 줄. P12 칸 S → 5번 줄.
 * 조도 센서 모듈은 브레드보드와 보드 사이 오른쪽(핀이 위로): VCC → + 줄 25번 칸, GND → − 줄 26번 칸, AO → 모듈 오른쪽으로 돌아 SVP(36) 칸 S.
 */
function expansion() {
  const bb = breadboard({ x: 109, y: 8, cols: 30, rails: { top: false, bottom: true } });
  const below = bb.y + bb.h;
  const spec = { tilt: { t: 11, n: 13, r: 15 }, led: { cathode: 16, anode: 17, sig: 20 }, buz: { minus: 21, plus: 23 } };
  const c = circuits(bb, "bottom", spec);
  const div = echoDivider(bb, 2, { order: "echo-first" });
  const b = makeExpansion({ x: 22, y: below + 250, jumper: "5V" });
  const top = b.bounds.y;
  const parts = [bb.svg, ...c.svg, ...div.svg], wires = [], used = [];

  // 회로 신호: 위 줄 칸 S 핀에서 곧게
  const p14 = b.gpio(14), p26 = b.gpio(26), p25 = b.gpio(25), p36 = b.gpio(36);
  wires.push(mfWire(p14, c.hole(spec.tilt.n), C.blue), mfWire(p26, c.hole(spec.led.sig), C.orange), mfWire(p25, c.hole(spec.buz.plus), C.purple));
  used.push(p14, p26, p25, p36);

  // 전원 헤더 3V → 보드 왼쪽 바깥 길 → 1번 열 옆으로 올라가(− 줄 구멍 사이) + 줄 1번 칸
  const v33 = b.power("3V3", 0), plus1 = c.R("+", 1), col1 = bb.hole(1, "j").x;
  wires.push(mfWire(v33, plus1, C.red, [{ x: v33.x - 30, y: v33.y }, { x: v33.x - 30, y: top - 6 }, { x: 10, y: top - 6 }, { x: 10, y: below + 10 }, { x: col1, y: below + 10 }, { x: col1, y: plus1.y + 8 }, { x: plus1.x, y: plus1.y + 8 }], "orth"));
  // − 줄 14번 칸 ← 위 줄 P27 칸 G 핀 (P27 은 쓰지 않는 칸이라 S · V 핀 위를 지나도 괜찮다)
  const gH = b.triple(27).G, minusG = c.R("-", 14);
  wires.push(mfWire(gH, minusG, C.black, [{ x: gH.x, y: minusG.y + 12 }, { x: minusG.x, y: minusG.y + 12 }], "orth"));
  used.push(v33, gH);

  // Echo 전압 나누기: 8번 줄 → 아래 − 줄 (점퍼)
  const h = div.holes;
  wires.push(mmWire(h.gndBoard, c.R("-", div.cols.gnd), C.black, [], "line"));
  // P12 칸 S → 곧게 올라가 가장 높은 가로 길로 5번 줄(j)
  const p12 = b.gpio(12), lane = { pin: below + 12, echo: below + 22 };
  wires.push(mfWire(p12, h.pin, C.pink, [{ x: p12.x, y: lane.pin }, { x: h.pin.x, y: lane.pin }], "orth"));
  used.push(p12);

  // 초음파: 핀이 아래, 브레드보드와 보드 사이 왼쪽. VCC · Trig · GND → P13 칸 V · S · G (왼쪽 핀일수록 낮은 길 · 왼쪽 자리)
  const u = ultrasonic(26, below + 52, { title: "초음파 센서", titleAt: { x: 102, y: below + 38, anchor: "middle" } });
  parts.push(u.svg);
  const t13 = b.triple(13), pin = u.pins;
  wires.push(ffWire(pin.GND, t13.G, C.black, [{ x: pin.GND.x, y: top - 30 }, { x: t13.G.x + 6, y: top - 30 }, { x: t13.G.x + 6, y: t13.G.y }], "orth"));
  wires.push(ffWire(pin.Trig, t13.S, C.yellow, [{ x: pin.Trig.x, y: top - 22 }, { x: t13.S.x, y: top - 22 }], "orth"));
  wires.push(ffWire(pin.VCC, t13.V, C.red, [{ x: pin.VCC.x, y: top - 14 }, { x: t13.V.x - 6, y: top - 14 }, { x: t13.V.x - 6, y: t13.V.y }], "orth"));
  // Echo: 센서 아래로 조금 내려와 오른쪽으로 돌아 올라가 2번 줄(j)
  const e = pin.Echo, riseE = u.pins.GND.x + 44;
  wires.push(mfWire(e, h.echo, C.green, [{ x: e.x, y: e.y + 10 }, { x: riseE, y: e.y + 10 }, { x: riseE, y: lane.echo }, { x: h.echo.x, y: lane.echo }], "orth"));
  used.push(t13.V, t13.S, t13.G);
  wires.push(...c.jumpers);

  // 조도 센서 모듈: 브레드보드와 보드 사이 오른쪽, 핀이 위로 (왼→오 VCC GND DO AO). V 줄은 점퍼 5V 라 쓰지 않는다 — VCC 는 + 줄(전원 헤더 3V)
  // VCC 는 − 줄 구멍 사이로 올라가 + 줄 바로 아래에서 꺾어 + 줄 25번 칸, GND → 곧게 − 줄 26번 칸, AO → 모듈 오른쪽 바깥으로 내려와 SVP(36) 칸 S
  const pHole = c.R("+", 25), mHole = c.R("-", 26), gapX = (pHole.x + mHole.x) / 2;
  const mx = gapX - 12, my = below + 44;
  const mod = ldrModule(mx, my, { side: "top", titleAt: { x: mx + 42, y: my + 168, anchor: "middle" } });
  const m = mod.pins, aoX = mx + 84 + 10;
  wires.push(mfWire(m.VCC, pHole, C.red, [{ x: m.VCC.x, y: below + 18 }, { x: gapX, y: below + 18 }, { x: gapX, y: pHole.y + 8 }, { x: pHole.x, y: pHole.y + 8 }], "orth"));
  wires.push(mfWire(m.GND, mHole, C.black, [{ x: m.GND.x, y: below + 10 }, { x: mHole.x, y: below + 10 }], "orth"));
  wires.push(ffWire(m.AO, p36, C.teal, [{ x: m.AO.x, y: m.AO.y - 10 }, { x: aoX, y: m.AO.y - 10 }, { x: aoX, y: top - 14 }, { x: p36.x, y: top - 14 }], "orth"));
  parts.push(mod.svg);

  const [echoRow, pinRow] = echoRows(div, { echoColor: C.green, pinColor: C.pink, gndColor: C.black, pinLabel: "P12 칸 S", gndLabel: "" });
  const rows = [
    { colors: [C.red, C.yellow], part: "초음파 VCC · Trig", to: "위 줄 P13 칸 V · S" },
    { color: C.black, part: "초음파 GND", to: "같은 P13 칸 G" },
    echoRow, pinRow,
    { color: C.black, part: `${div.cols.mid}번 줄 → 10kΩ 하나 → ${div.cols.gnd}번 줄`, to: "− 줄 (점퍼)" },
    { color: C.red, part: "전원 헤더 3V", to: "+ 줄 (보드 왼쪽 바깥으로)" },
    { color: C.black, part: "위 줄 P27 칸 G", to: "− 줄 14번 칸 (검정 G 는 모두 GND)" },
    { color: C.blue, part: "P14 칸 S", to: `${spec.tilt.n}번 줄 (10kΩ 저항과 틸트 스위치 사이)` },
    { colors: [C.red, C.black], part: `10kΩ ${spec.tilt.r}번 줄 · 틸트 ${spec.tilt.t}번 줄`, to: "+ 줄 · − 줄" },
    { color: C.orange, part: "P26 칸 S", to: `${spec.led.sig}번 줄 → 220Ω → ${spec.led.anode}번 줄 LED 긴 다리` },
    { color: C.purple, part: "P25 칸 S", to: `${spec.buz.plus}번 줄 수동 부저 + 다리` },
    { color: C.black, part: `LED 짧은 다리 ${spec.led.cathode}번 · 부저 − 다리 ${spec.buz.minus}번 줄`, to: "− 줄" },
    { color: C.teal, part: "조도 센서 모듈 AO", to: "SVP(36) 칸 S (V 핀은 비워요 — 지금 5V)" },
    { colors: [C.red, C.black], part: "조도 센서 모듈 VCC · GND", to: "+ 줄 25번 칸(3.3V) · − 줄 26번 칸 (DO 는 비워 둬요)" },
  ];
  const table = connectionTable(b.bounds.y + b.bounds.h + 12, "이렇게 꽂아요 — 초음파 Echo 는 저항 셋을 거쳐 보드로 (점퍼 5V)", rows, b.legend);
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom, spec, div: div.cols };
}

const T = {
  plus: "스마트 지팡이 배선도(ESP32 Plus 확장 보드): 브레드보드 하나를 보드 위에 두어요. 초음파 센서 VCC · Trig 는 보드 위 줄 5V · io13 에 F-F 듀폰선으로 바로. Echo 는 브레드보드 아래 칸 2번 줄 → 10kΩ 저항 두 개(나란히) → 5번 줄 → io12, 5번 줄 → 10kΩ 저항 하나 → 8번 줄 ← 초음파 GND · 보드 위 줄 GND. 아래 줄 3V3 · GND → 보드 왼쪽 바깥으로 돌아 + 줄 · − 줄. io14 → 12번 줄, 10kΩ 저항 9~12번 줄(9번 → + 줄), 틸트 스위치 12 · 14번 줄(14번 → − 줄). io25 → 18번 줄 수동 부저 + 다리, − 다리 16번 줄 → − 줄. io26 → 24번 줄 → 220Ω → 21번 줄 LED 긴 다리, 짧은 다리 20번 줄 → − 줄. 조도 센서 모듈(VCC · GND · DO · AO 4핀)은 보드 오른쪽: AO → 아래 줄 io36 에 F-F 듀폰선으로 바로, VCC → + 줄 28번 칸(3.3V), GND → − 줄 29번 칸, DO 는 비워 둬요",
  devkit: "기본 보드(ESP32 DevKit 38핀) 스마트 지팡이 배선도: 초음파 센서 VCC · GND · Trig 는 VIN · GND · D13 에 F-F 듀폰선으로 바로. 브레드보드는 보드 위. Echo → 2번 줄 → 10kΩ 저항 두 개(나란히) → 5번 줄 → D12, 5번 줄 → 10kΩ 저항 하나 → 8번 줄 → − 줄. 3V3 · GND(아래 줄) → 보드 왼쪽 바깥으로 돌아 + 줄 · − 줄. D14 → 12번 줄, 10kΩ 저항 9~12번 줄(9번 → + 줄), 틸트 스위치 12 · 14번 줄(14번 → − 줄). D26 → 19번 줄 → 220Ω → 16번 줄 LED 긴 다리, 짧은 다리 15번 줄 → − 줄. D25 → 22번 줄 수동 부저 + 다리, − 다리 20번 줄 → − 줄. 조도 센서 모듈(VCC · GND · DO · AO 4핀)은 브레드보드와 보드 사이 오른쪽: AO → VP(36) 에 F-F 듀폰선으로 바로, VCC → + 줄 23번 칸(3.3V), GND → − 줄 25번 칸, DO 는 비워 둬요",
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wsc", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wsck", T.devkit, r.body, r.height); },
    expansion: () => {
      const r = expansion(), { tilt, led, buz } = r.spec, d = r.div;
      const title = `확장 보드(ESP32 38핀 확장 보드 + DevKit) 스마트 지팡이 배선도: 이번 수업은 JUMP 점퍼를 5V 쪽으로. 브레드보드 하나를 보드 위에 두어요. 초음파 센서 VCC · Trig · GND 는 위 줄 P13 칸 V · S · G 핀에 F-F 듀폰선으로 바로(검정 G 핀은 모두 GND). Echo 는 브레드보드 아래 칸 ${d.echo}번 줄 → 10kΩ 저항 두 개(나란히) → ${d.mid}번 줄 → P12 칸 S 핀, ${d.mid}번 줄 → 10kΩ 저항 하나 → ${d.gnd}번 줄 → − 줄. 전원 헤더 3V → + 줄 (보드 왼쪽 바깥으로 돌아), 위 줄 P27 칸 G 핀 → − 줄 14번 칸. P14 칸 → ${tilt.n}번 줄, 10kΩ 저항 ${tilt.n}~${tilt.r}번 줄(${tilt.r}번 → + 줄), 틸트 스위치 ${tilt.t} · ${tilt.n}번 줄(${tilt.t}번 → − 줄). P26 칸 → ${led.sig}번 줄 → 220Ω → ${led.anode}번 줄 LED 긴 다리, 짧은 다리 ${led.cathode}번 줄 → − 줄. P25 칸 → ${buz.plus}번 줄 수동 부저 + 다리, − 다리 ${buz.minus}번 줄 → − 줄. 조도 센서 모듈(VCC · GND · DO · AO 4핀)은 브레드보드와 보드 사이 오른쪽: AO → SVP(36) 칸 S 핀에 F-F 듀폰선으로 바로(그 칸 V 핀은 지금 5V 라 비워요), VCC → + 줄 25번 칸(전원 헤더 3V 라 3.3V), GND → − 줄 26번 칸, DO 는 비워 둬요`;
      return svgDoc("wscx", title, r.body, r.height);
    },
  },
};
