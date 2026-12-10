// 융합 F4 "안전 선풍기" — 팬(130 모터) 모듈 IN+ 13 · IN− 12, 초음파 Trig 18 · Echo 19(5V),
// 버튼 A 14 · 버튼 B 27 (풀업: 한쪽 다리 → 핀, 대각선 다리 → GND, 누르면 0), LED 1 · 2 · 3 = 25 · 26 · 33 (220Ω 셋).
// 초음파 Echo 는 5V 신호라 전압 나누기(Echo → 10kΩ 두 개(나란히) → 가운데 줄 = 보드 19번 핀 → 10kΩ 하나 → GND)를 거친다.
// 저항 셋은 맨 위 브레드보드 위 칸(a~e)의 빈 세 줄에 꽂고(a · b · c 칸), GND 줄은 위 − 줄로 점퍼.
// 센서 Echo 선과 보드 핀 선은 아래에서 올라와 가운데 홈 바로 위 e 칸에 꽂는다(아래 칸 f~j 는 다른 줄이다).
// 두 보드 모두 버튼 · LED 브레드보드를 맨 위에 두고, 신호선은 계단처럼 꺾어 보드 핀으로 내려온다.
// Plus: 초음파 VCC · GND · Trig 는 위 줄 5V · GND · io18 에 바로, 팬 IN+ · IN− 는 io13 · io12,
//       팬 G · V 는 위 줄 GND · 5V 를 초음파가 쓰므로 io12 와 io14 사이 빈 틈 → 빈 띠 → I2C 묶음 첫 줄 GND · 5V.
//       전압 나누기는 1 · 6 · 11번 줄: Echo → 센서와 팬 사이로 올라가 1 · 2번 열 사이 빈 길 → 1번 줄,
//       io19 → 센서와 팬 사이 → 버튼 A 와 B 사이 6번 열(+ − 줄에 구멍이 없는 열) → 6번 줄, 11번 줄 → 위 − 줄.
//       LED 3 은 아래 줄 io33, 브레드보드 − 줄은 아래 줄 GND — 둘 다 보드 오른쪽 바깥으로 돌아 아래에서.
// DevKit: VIN(5V) 하나를 팬 · 초음파가 나눠 쓰므로 보드 위에 + − 줄 띠(VIN · GND). 초음파는 Trig 가 아래 줄
//       D18 이라 보드 아래(핀이 위로), VCC 는 보드 왼쪽 바깥으로 띠 + 줄, GND 는 아래 줄 GND.
//       전압 나누기는 18 · 21 · 24번 줄: Echo · D19(아래 줄) 선은 보드 오른쪽 바깥으로 돌아 올라가
//       Echo → 24번 열(+ − 줄에 구멍이 없는 열) → 24번 줄, D19 → 17 · 18번 열 사이 빈 길 → 홈에서 꺾어 21번 줄, 18번 줄 → 위 − 줄.
import { COLORS as C, compose, connectionTable, ffWire, mfWire, mmWire, note, svgDoc, wire } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, button, fan, led, powerJack, resistor, ultrasonic } from "../parts.mjs";
import { mark } from "../record.mjs";
import { echoDivider, echoRows } from "../echo-divider.mjs";

/** + − 줄에서 구멍이 있는 열 (6·12·18… 은 비어 있어 옆 열로) */
const railHole = (c) => ((c - 1) % 6 === 5 ? c - 1 : c);

/** 풀업 버튼: 신호는 왼쪽 아래 다리 줄 (col, j), 대각선 반대쪽 줄 (col+2, a) → 위 − 줄 (11장과 같은 꼴) */
function buttonPullup(bb, col, label) {
  const b = button(bb, col, { label });
  bb.tint(col, "bottom");
  bb.tint(col + 2, "top");
  const jumper = mmWire(bb.hole(col + 2, "a"), bb.rail("top", "-", railHole(col + 2)), C.black);
  return { svg: b.svg, jumper, hole: bb.hole(col, "j"), cols: { sig: col, gnd: col + 2 } };
}

/** LED 회로: 신호 (k, j) → 220Ω (k,h)~(k+4,h) → 긴 다리 (k+4, f), 짧은 다리 (k+5, f) → (k+5, j) → 아래 − 줄 */
function ledRight(bb, k, color, railCol = railHole(k + 5)) {
  [k, k + 4, k + 5].forEach((c) => bb.tint(c, "bottom"));
  const svg = mark([resistor(bb.hole(k, "h"), bb.hole(k + 4, "h"), { label: "220Ω" }).svg, led(bb.hole(k + 4, "f"), bb.hole(k + 5, "f"), color).svg].join(""));
  const jumper = mmWire(bb.hole(k + 5, "j"), bb.rail("bottom", "-", railCol), C.black);
  return { svg, jumper, hole: bb.hole(k, "j"), cols: { sig: k, anode: k + 4, cathode: k + 5 } };
}

/** 위 − 줄과 아래 − 줄을 브레드보드 끝 바깥으로 잇는 점퍼 (col 이 1 이면 왼쪽, 아니면 오른쪽) */
function railLink(bb, col = 1) {
  const t = bb.rail("top", "-", col), b = bb.rail("bottom", "-", col), x = col === 1 ? bb.x - 10 : bb.x + bb.w + 10;
  return mmWire(t, b, C.black, [{ x, y: t.y }, { x, y: b.y }], "orth");
}

/**
 * Echo 전압 나누기를 맨 위 브레드보드 위 칸(a~e)의 빈 세 줄에 (k 가 가장 왼쪽 줄).
 * 저항은 echoDivider 의 자리(b · c · d 칸)보다 한 칸씩 올려 a · b · c 칸에 — 버튼 몸통 · LED 머리에 닿지 않게.
 * GND 줄은 a 칸 → 위 − 줄 점퍼. 센서 Echo 선 · 보드 핀 선은 아래에서 올라와 홈 바로 위 e 칸에 꽂는다.
 */
function divider(bb, k, opts = {}) {
  const lifted = { hole: (c, r) => bb.hole(c, { c: "b", d: "c" }[r] ?? r), tint: bb.tint };
  const div = echoDivider(lifted, k, { ...opts, half: "top", pairRow: "a" });
  const { echo, mid, gnd } = div.cols;
  return {
    ...div,
    jumper: mmWire(bb.hole(gnd, "a"), bb.rail("top", "-", railHole(gnd)), C.black),
    echoHole: bb.hole(echo, "e"),
    pinHole: bb.hole(mid, "e"),
    grooveY: (bb.hole(mid, "e").y + bb.hole(mid, "f").y) / 2,
  };
}
/** c 열과 c+1 열 사이 빈 길의 x (구멍 위를 지나지 않는 세로 길) */
const alley = (bb, c) => (bb.hole(c, "a").x + bb.hole(c + 1, "a").x) / 2;

/** 전압 나누기의 연결 표 줄 셋 (위 칸 a~e 라고 밝힌다 — 아래 칸의 같은 번호 줄과 헷갈리지 않게) */
function dividerRows(div, pinLabel) {
  const [echoRow, pinRow] = echoRows(div, { echoColor: C.green, pinColor: C.brown, gndColor: C.black, pinLabel, gndLabel: "" });
  return [
    { ...echoRow, to: `a~e 칸 ${echoRow.to}` },
    { ...pinRow, to: `a~e 칸 ${pinRow.to}` },
    { color: C.black, part: `${div.cols.mid}번 줄 → 10kΩ 하나 → ${div.cols.gnd}번 줄`, to: "위 − 줄 (점퍼)" },
  ];
}

const LED_COLORS = ["#2f9e44", "#f59f00", "#e03131"]; // 1 초록 · 2 노랑 · 3 빨강

/** 맨 위 브레드보드: 버튼 A(3~5번 줄) · B(7~9번 줄), LED 1 · 2 · 3 (11 · 18 · 25번 줄부터), 위 칸에 Echo 전압 나누기(divK 번 줄부터) */
function topBoard(x, linkCol, divK, divOpts) {
  const bb = breadboard({ x, y: 8, cols: 30, rails: { top: true, bottom: true } });
  const btnA = buttonPullup(bb, 3, "A"), btnB = buttonPullup(bb, 7, "B");
  const leds = [ledRight(bb, 11, LED_COLORS[0]), ledRight(bb, 18, LED_COLORS[1]), ledRight(bb, 25, LED_COLORS[2], 28)];
  const div = divider(bb, divK, divOpts);
  const svg = [bb.svg, btnA.svg, btnB.svg, ...leds.map((l) => l.svg), ...div.svg];
  const jumpers = [btnA.jumper, btnB.jumper, ...leds.map((l) => l.jumper), div.jumper, railLink(bb, linkCol)];
  return { bb, btnA, btnB, leds, div, svg, jumpers };
}

/** 브레드보드 신호 구멍 → 아래로 laneY → 가로로 핀 x → 핀 (계단 꼴) */
const stair = (from, pin, color, laneY) => mfWire(pin, from, color, [{ x: pin.x, y: laneY }, { x: from.x, y: laneY }], "orth");

/* ───── ESP32 Plus ───── */
function plus() {
  const top = topBoard(40, 1, 1, { step: 5, order: "echo-first" }), div = top.div; // Echo 1 · 가운데 6 · GND 11번 줄
  // (Echo · io19 선이 지나는 가로 길 둘과 센서 아래 길만큼 센서 · 팬 · 보드를 내렸다)
  // 400칸 판(아래 + − 줄까지 350px)이라 판 아래 가로 길 · 센서 · 팬 · 보드를 판 아래 끝(358) 밑으로 내렸다
  const b = makePlus({ x: 96, y: 592 });
  const X = b.bounds.x, Y = b.bounds.y;
  const parts = [...top.svg], wires = [], used = [];

  // 버튼 · LED 신호: 왼쪽 것일수록 깊이 꺾는다
  const sA = b.gpio(14), sB = b.gpio(27), s25 = b.gpio(25), s26 = b.gpio(26);
  wires.push(stair(top.btnA.hole, sA, C.blue, 404), stair(top.btnB.hole, sB, C.purple, 396), stair(top.leds[0].hole, s25, C.green, 388), stair(top.leds[1].hole, s26, C.yellow, 380));
  used.push(sA, sB, s25, s26);
  // LED 3: 아래 줄 io33 (보드 오른쪽 바깥 → 아래에서)
  const s33 = b.gpio(33, { at: "bottom" }), h3 = top.leds[2].hole;
  wires.push(mfWire(s33, h3, C.orange, [{ x: s33.x, y: Y + 310 }, { x: 600, y: Y + 310 }, { x: 600, y: 372 }, { x: h3.x, y: 372 }], "orth"));
  // 브레드보드 아래 − 줄(바깥 줄) → 아래 줄 GND: 판 아래에서 곧게 올라와 꽂는다
  const gBot = b.power("GND", 1), gr = top.bb.rail("bottom", "-", 29);
  wires.push(mfWire(gBot, gr, C.black, [{ x: gBot.x, y: Y + 322 }, { x: 616, y: Y + 322 }, { x: 616, y: 366 }, { x: gr.x, y: 366 }], "orth"));
  used.push(s33, gBot);
  wires.push(...top.jumpers);

  // 초음파: VCC · GND · Trig 는 위 줄 5V · GND · io18 에 바로
  const u = ultrasonic(40, 454, { titleAt: { x: 116, y: 440 } });
  const ut = { VCC: b.power("5V"), GND: b.power("GND"), Trig: b.gpio(18), Echo: b.gpio(19) };
  wires.push(ffWire(u.pins.VCC, ut.VCC, C.red), ffWire(u.pins.GND, ut.GND, C.black), ffWire(u.pins.Trig, ut.Trig, C.yellow));
  used.push(ut.VCC, ut.GND, ut.Trig, ut.Echo);
  // Echo 전압 나누기: 두 선 모두 센서와 팬 사이로 올라간다 (Echo 가 왼쪽 · 더 낮은 가로 길이라 서로 엇갈리지 않는다)
  // Echo → 센서 아래로 돌아 → 1 · 2번 열 사이 빈 길 → 홈에서 꺾어 (1, e)
  const eX = 200, pX = 212, eLane = 420, pLane = 412, aX = alley(top.bb, div.cols.echo), under = u.pins.Echo.y + 16;
  wires.push(mfWire(u.pins.Echo, div.echoHole, C.green, [{ x: u.pins.Echo.x, y: under }, { x: eX, y: under }, { x: eX, y: eLane }, { x: aX, y: eLane }, { x: aX, y: div.grooveY }, { x: div.echoHole.x, y: div.grooveY }], "orth"));
  // io19 → 버튼 A 와 B 사이 6번 열(+ − 줄 구멍도 번호 글자도 없는 열)로 곧장 올라가 (6, e)
  wires.push(mfWire(ut.Echo, div.pinHole, C.brown, [{ x: ut.Echo.x, y: Y + 30 }, { x: pX, y: Y + 10 }, { x: pX, y: pLane }, { x: div.pinHole.x, y: pLane }], "orth"));

  // 팬: IN+ · IN− → io13 · io12, G · V → 빈 틈(io12 와 io14 사이) → 빈 띠 → I2C 묶음 첫 줄 GND · 5V
  const f = fan(X + 126, 454, { titleAt: { x: X + 181, y: 440 } });
  const bus = b.i2c(0);
  wires.push(ffWire(f.pins["IN+"], b.gpio(13), C.teal), ffWire(f.pins["IN−"], b.gpio(12), C.pink));
  const gapG = X + 222, gapV = X + 238;
  wires.push(ffWire(f.pins.G, bus.GND, C.black, [{ x: f.pins.G.x, y: f.pins.G.y + 18 }, { x: gapG, y: f.pins.G.y + 18 }, { x: gapG, y: b.lane.top + 4 }, { x: bus.GND.x, y: b.lane.top + 4 }], "orth"));
  wires.push(ffWire(f.pins.V, bus.VCC, C.red, [{ x: f.pins.V.x, y: f.pins.V.y + 10 }, { x: gapV, y: f.pins.V.y + 10 }, { x: gapV, y: b.lane.top + 12 }, { x: bus.VCC.x, y: b.lane.top + 12 }], "orth"));
  used.push(b.gpio(13), b.gpio(12), bus.GND, bus.VCC);
  parts.push(u.svg, f.svg);
  // 외부 전원 단자 + 배터리 홀더 메모
  const jack = { x: X - 10, y: Y + 150, w: 24, h: 30 };
  parts.push(powerJack(jack));
  parts.push(note(12, Y + 332, "배터리 홀더(AA 6개)는", "start", 13), note(12, Y + 350, "USB 아래 외부 전원 단자에", "start", 13));

  const rows = [
    { colors: [C.red, C.black], part: "초음파 VCC · GND", to: "5V · GND (위 줄)" },
    { color: C.yellow, part: "초음파 Trig", to: "io18" },
    ...dividerRows(div, "io19"),
    { colors: [C.teal, C.pink], part: "팬 IN+ · IN−", to: "io13 · io12" },
    { colors: [C.black, C.red], part: "팬 G · V", to: "가운데 빈 틈으로 → I2C GND · 5V" },
    { color: C.blue, part: "io14 (버튼 A)", to: "3번 줄, 대각선 5번 줄 → 위 − 줄" },
    { color: C.purple, part: "io27 (버튼 B)", to: "7번 줄, 대각선 9번 줄 → 위 − 줄" },
    { color: C.green, part: "io25 (LED 1)", to: "11번 줄 → 220Ω → 15번 줄 긴 다리" },
    { color: C.yellow, part: "io26 (LED 2)", to: "18번 줄 → 220Ω → 22번 줄 긴 다리" },
    { color: C.orange, part: "io33 (LED 3, 아래 줄)", to: "25번 줄 → 220Ω → 29번 줄 긴 다리" },
    { color: C.black, part: "LED 짧은 다리 16 · 23 · 30번 줄", to: "아래 − 줄 (위 − 줄과 점퍼로)" },
    { color: C.black, part: "아래 − 줄", to: "아래 줄 GND (보드 바깥으로 돌아)" },
  ];
  const table = connectionTable(Y + 366, "이렇게 꽂아요 — 모듈은 보드에 바로, Echo 만 저항 셋을 거쳐요", rows, "plus");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 기본 보드(DevKit 38핀) ───── */
function devkit() {
  const top = topBoard(40, 29, 18), div = top.div; // GND 18 · 가운데 21 · Echo 24번 줄
  const b = makeDevkit({ x: 110, y: 646 }); // 400칸 판 아래 끝(358) 밑으로 가로 길 · 띠 · 팬 · 보드를 46 내렸다
  const parts = [...top.svg], wires = [], used = [];
  const bot = b.bounds.y + b.bounds.h;

  // 버튼 · LED 신호 (D14 · D27 · D25 · D26 · D33)
  const sA = b.gpio(14), sB = b.gpio(27), s25 = b.gpio(25), s26 = b.gpio(26), s33 = b.gpio(33);
  wires.push(stair(top.btnA.hole, sA, C.blue, 412), stair(top.btnB.hole, sB, C.purple, 404), stair(top.leds[0].hole, s25, C.green, 396), stair(top.leds[1].hole, s26, C.yellow, 380), stair(top.leds[2].hole, s33, C.orange, 388));
  used.push(sA, sB, s25, s26, s33);
  wires.push(...top.jumpers);

  // VIN · GND 를 나눠 쓰는 + − 줄 띠 (보드 위 왼쪽)
  const strip = breadboard({ x: 40, y: 566, cols: 7, railsOnly: true });
  const r = (s, c) => strip.rail("top", s, c);
  parts.push(strip.svg);
  const vin = b.power("5V"), gTop = b.power("GND", 0);
  wires.push(mfWire(vin, r("+", 3), C.red, [{ x: vin.x, y: b.bounds.y - 10 }, { x: r("+", 3).x, y: b.bounds.y - 10 }], "orth"));
  wires.push(mfWire(gTop, r("-", 7), C.black));
  used.push(vin, gTop);

  // 팬: G · V → 띠, IN+ · IN− → D13 · D12
  const f = fan(90, 444, { titleAt: { x: 145, y: 430 } });
  parts.push(f.svg);
  wires.push(mfWire(f.pins.G, r("-", 4), C.black), mfWire(f.pins.V, r("+", 5), C.red));
  const d13 = b.gpio(13), d12 = b.gpio(12);
  wires.push(ffWire(f.pins["IN+"], d13, C.teal), ffWire(f.pins["IN−"], d12, C.pink));
  used.push(d13, d12);

  // 브레드보드 − 줄 ↔ 띠 − 줄 (왼쪽 바깥)
  const bm = top.bb.rail("bottom", "-", 1);
  wires.push(mmWire(r("-", 1), bm, C.black, [{ x: 12, y: r("-", 1).y }, { x: 12, y: bm.y }], "orth"));

  // 초음파: 보드 아래(핀이 위로). Trig → D18, GND → 아래 줄 GND, VCC → 왼쪽 바깥 → 띠 + 줄
  const u = ultrasonic(330, bot + 90, { side: "top", title: "초음파 센서", titleAt: { x: 406, y: bot + 206 } });
  parts.push(u.svg);
  const d18 = b.gpio(18), d19 = b.gpio(19), gBot = b.power("GND", 1);
  wires.push(ffWire(u.pins.Trig, d18, C.yellow, [{ x: u.pins.Trig.x, y: bot + 44 }, { x: d18.x, y: bot + 44 }], "orth"));
  wires.push(ffWire(u.pins.GND, gBot, C.black, [{ x: u.pins.GND.x, y: bot + 30 }, { x: gBot.x, y: bot + 30 }], "orth"));
  wires.push(mfWire(u.pins.VCC, r("+", 1), C.red, [{ x: u.pins.VCC.x, y: bot + 58 }, { x: 24, y: bot + 58 }, { x: 24, y: r("+", 1).y }], "orth"));
  used.push(d18, d19, gBot);
  // Echo 전압 나누기: 두 선 모두 보드 오른쪽 바깥으로 돌아 올라간다 (D19 가 안쪽 · 더 낮은 가로 길이라 서로 엇갈리지 않는다)
  // Echo → 24번 열(+ − 줄 구멍이 없는 열)로 곧장 올라가 (24, e)
  const eX = 612, pX = 600, eLane = 402, pLane = 412, aX = alley(top.bb, div.cols.gnd - 1);
  wires.push(mfWire(u.pins.Echo, div.echoHole, C.green, [{ x: u.pins.Echo.x, y: bot + 58 }, { x: eX, y: bot + 58 }, { x: eX, y: eLane }, { x: div.echoHole.x, y: eLane }], "orth"));
  // D19 → 17 · 18번 열 사이 빈 길로 올라가 가운데 홈에서 꺾어 (21, e) — 220Ω 저항 위를 지나지 않게
  wires.push(mfWire(d19, div.pinHole, C.brown, [{ x: d19.x, y: bot + 16 }, { x: pX, y: bot + 16 }, { x: pX, y: pLane }, { x: aX, y: pLane }, { x: aX, y: div.grooveY }, { x: div.pinHole.x, y: div.grooveY }], "orth"));

  const rows = [
    { colors: [C.red, C.black], part: "VIN · GND (위 줄)", to: "띠 + 줄 · − 줄" },
    { colors: [C.black, C.red], part: "팬 G · V", to: "띠 − 줄 · + 줄" },
    { colors: [C.teal, C.pink], part: "팬 IN+ · IN−", to: "D13 · D12" },
    { color: C.red, part: "초음파 VCC", to: "보드 바깥으로 돌아 띠 + 줄" },
    { color: C.black, part: "초음파 GND", to: "GND (아래 줄)" },
    { color: C.yellow, part: "초음파 Trig", to: "D18 (아래 줄)" },
    ...dividerRows(div, "D19 (아래 줄)"),
    { color: C.blue, part: "D14 (버튼 A)", to: "3번 줄, 대각선 5번 줄 → 위 − 줄" },
    { color: C.purple, part: "D27 (버튼 B)", to: "7번 줄, 대각선 9번 줄 → 위 − 줄" },
    { color: C.green, part: "D25 (LED 1)", to: "11번 줄 → 220Ω → 15번 줄 긴 다리" },
    { color: C.yellow, part: "D26 (LED 2)", to: "18번 줄 → 220Ω → 22번 줄 긴 다리" },
    { color: C.orange, part: "D33 (LED 3)", to: "25번 줄 → 220Ω → 29번 줄 긴 다리" },
    { color: C.black, part: "LED 짧은 다리 16 · 23 · 30번 줄", to: "아래 − 줄 (위 − 줄과 점퍼로)" },
    { color: C.black, part: "브레드보드 아래 − 줄", to: "띠 − 줄 (왼쪽 바깥 점퍼)" },
  ];
  const table = connectionTable(bot + 226, "이렇게 꽂아요 — 5V 는 + − 줄 띠로 나눠 쓰고, Echo 는 저항 셋을 거쳐요", rows, "devkit");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/** 확장 보드 S · V · G 기둥 한 칸에 꽂는 선: from → 세로 lane → 가로 x → 세로 핀 높이 → 핀. 안쪽 핀 선부터 그리면 바깥 핀 선 머리가 덮는다 */
const columnRun = (from, pin, color, { lane, x }) => wire(from, pin, color, { via: [{ x: from.x, y: lane }, { x, y: lane }, { x, y: pin.y }], style: "orth", ends: ["f", "f"] });

/* ───── 확장 보드(38핀 확장 보드 + DevKit): 점퍼 5V (팬 · 초음파가 V 줄 전기를 쓴다) ─────
 * 맨 위 브레드보드(버튼 · LED)는 Plus · DevKit 과 같은 줄 번호. 신호선은 위 줄 P14 · P27 · P26 · P25 · P33 칸 S 핀에서 계단처럼.
 *   (P26 이 P25 보다 왼쪽이라 LED 1 · LED 2 선은 한 번 엇갈린다.) 버튼 둘 · LED 셋이 − 줄을 함께 쓰고(대각선 다리가 위 칸이라 위 − 줄도),
 *   아래 − 줄 27번 칸 → 바로 아래 위 줄 G 핀 한 선(검정 G 핀은 모두 GND).
 * 팬: 브레드보드와 보드 사이, P13 칸 왼쪽 위. G · V · IN+ → P13 칸 G · V · S, IN− → P12 칸 S (V 줄 = 점퍼 5V).
 * 초음파: 보드 아래(핀이 위로). VCC · Trig → 아래 줄 P18 칸 V · S, Echo · GND → 작은 브레드보드의 전압 나누기
 *   (Echo → 10kΩ 두 개(나란히) → 가운데 줄 → P19 칸 S, 가운데 줄 → 10kΩ 하나 → GND 줄 ← 가까운 아래 줄 G 핀). 보드 핀 선은 위(f)로, 센서 선은 아래(j)로 꽂는다.
 * 점퍼 메모는 왼쪽(오른쪽 메모 자리를 P18 · P19 · G 선이 지나가서).
 */
function expansion() {
  const bb = breadboard({ x: 40, y: 8, cols: 30, rails: { top: true, bottom: true } });
  const btnA = buttonPullup(bb, 3, "A"), btnB = buttonPullup(bb, 7, "B");
  const leds = [ledRight(bb, 11, LED_COLORS[0]), ledRight(bb, 18, LED_COLORS[1]), ledRight(bb, 25, LED_COLORS[2], 28)];
  const b = makeExpansion({ x: 22, y: 536, jumper: "5V" });
  const top = b.bounds.y, bot = top + 314;
  const parts = [bb.svg, btnA.svg, btnB.svg, ...leds.map((l) => l.svg)], wires = [], used = [];

  // 버튼 · LED 신호: 계단 (왼쪽 핀일수록 낮은 가로 길)
  const sA = b.gpio(14), sB = b.gpio(27), s25 = b.gpio(25), s26 = b.gpio(26), s33 = b.gpio(33);
  wires.push(stair(btnA.hole, sA, C.blue, 358), stair(btnB.hole, sB, C.purple, 350), stair(leds[1].hole, s26, C.yellow, 342), stair(leds[0].hole, s25, C.green, 334), stair(leds[2].hole, s33, C.orange, 326));
  used.push(sA, sB, s25, s26, s33);
  wires.push(btnA.jumper, btnB.jumper, ...leds.map((l) => l.jumper), railLink(bb, 1));
  // 브레드보드 아래 − 줄 27번 칸 → 바로 아래 가까운 위 줄 G 핀 (LED 3 선 오른쪽, 신호선과 엇갈리지 않게)
  const gr = bb.rail("bottom", "-", 27);
  const gH = b.ground({ x: b.gpio(34).x, y: gr.y }, { side: "top", avoid: [...used, b.triple(13).G, b.gpio(12)] }); // P34 칸 G
  wires.push(mfWire(gH, gr, C.black, [], "line"));
  used.push(gH);

  // 팬: G · V · IN+ → P13 칸 G · V · S, IN− → P12 칸 S. 왼쪽 핀일수록 낮은 길
  const f = fan(200, 390, { titleAt: { x: 255, y: 376 } });
  parts.push(f.svg);
  const t13 = b.triple(13), p12 = b.gpio(12);
  wires.push(
    columnRun(f.pins.G, t13.G, C.black, { lane: top - 8, x: t13.G.x - 4 }),
    columnRun(f.pins.V, t13.V, C.red, { lane: top - 16, x: t13.V.x }),
    columnRun(f.pins["IN+"], t13.S, C.teal, { lane: top - 24, x: t13.S.x + 4 }),
    ffWire(f.pins["IN−"], p12, C.pink, [{ x: f.pins["IN−"].x, y: top - 32 }, { x: p12.x, y: top - 32 }], "orth"),
  );
  used.push(t13.G, t13.V, t13.S, p12);

  // 초음파 Echo 전압 나누기: 보드 아래 두 번째 브레드보드(400칸)의 아래 칸(f~j) 3 · 6 · 9번 줄 (Echo · 가운데 · GND).
  // 판이 그림 폭을 거의 다 차지해 초음파는 판 아래(핀이 위로): 센서 Echo · GND 는 아래에서 j 칸으로 짧게,
  // 보드 P19 · G 선은 위에서 내려와 + − 줄 구멍이 없는 빈 길(6 · 7번, 12 · 13번 열 사이)로 판 위를 지나 가운데 홈에서 꺾어 f 칸으로,
  // 초음파 VCC · Trig 는 판 왼쪽 바깥으로 돌아 올라가 P18 칸 V · S 로 (VCC 가 바깥 · 위 길이라 서로 엇갈리지 않는다)
  const lane = { vcc: bot + 28, trig: bot + 36, pin: bot + 44, gnd: bot + 52 };
  const sb = breadboard({ x: 109, y: bot + 62, cols: 9, half: "bottom" });
  const div = echoDivider(sb, 3, { order: "echo-first" });
  parts.push(sb.svg, ...div.svg);
  const h = { echo: sb.hole(div.cols.echo, "j"), pin: sb.hole(div.cols.mid, "f"), gndBoard: sb.hole(div.cols.gnd, "f"), gndSensor: sb.hole(div.cols.gnd, "j") };
  const grooveY = (sb.hole(div.cols.mid, "e").y + h.pin.y) / 2;
  const s19 = b.gpio(19), gB = b.ground({ x: b.gpio(23).x, y: h.gndBoard.y }, { side: "bot", avoid: [s19, b.gpio(18)] }); // P23 칸 G
  const down = (from, hole, color, laneY, alleyX) => mfWire(from, hole, color, [{ x: from.x, y: laneY }, { x: alleyX, y: laneY }, { x: alleyX, y: grooveY }, { x: hole.x, y: grooveY }], "orth");
  wires.push(down(s19, h.pin, C.brown, lane.pin, sb.hole(6, "f").x + 8));
  wires.push(down(gB, h.gndBoard, C.black, lane.gnd, sb.hole(12, "f").x + 8));
  used.push(s19, gB);
  // 초음파: 판 아래, Echo 핀이 3번 줄 바로 아래
  const yb = sb.y + sb.h;
  const u = ultrasonic(h.echo.x - 86, yb + 42, { side: "top", title: "초음파 센서", titleAt: { x: h.echo.x - 10, y: yb + 42 + 98 + 18 } });
  parts.push(u.svg);
  const t18 = b.triple(18);
  const under = { trig: yb + 10, gnd: yb + 15, vcc: yb + 20 };
  wires.push(
    wire(u.pins.VCC, t18.V, C.red, { via: [{ x: u.pins.VCC.x, y: under.vcc }, { x: 20, y: under.vcc }, { x: 20, y: lane.vcc }, { x: t18.V.x - 2, y: lane.vcc }, { x: t18.V.x - 2, y: t18.V.y }], style: "orth", ends: ["f", "f"] }),
    wire(u.pins.Trig, t18.S, C.yellow, { via: [{ x: u.pins.Trig.x, y: under.trig }, { x: 34, y: under.trig }, { x: 34, y: lane.trig }, { x: t18.S.x + 2, y: lane.trig }, { x: t18.S.x + 2, y: t18.S.y }], style: "orth", ends: ["f", "f"] }),
    mfWire(u.pins.Echo, h.echo, C.green, [], "line"),
    mfWire(u.pins.GND, h.gndSensor, C.black, [{ x: u.pins.GND.x, y: under.gnd }, { x: h.gndSensor.x, y: under.gnd }], "orth"),
  );
  used.push(t18.V, t18.S);

  const [echoRow, pinRow, gndRow] = echoRows(div, { echoColor: C.green, pinColor: C.brown, gndColor: C.black, pinLabel: "P19 칸 S 핀 (아래 줄)", gndLabel: `아래 줄 ${gB.label} 핀` });
  const small = (r) => ({ ...r, to: `아래 브레드보드 ${r.to}` });
  const rows = [
    { colors: [C.red, C.yellow], part: "초음파 VCC · Trig", to: "아래 줄 P18 칸 V · S" },
    small(echoRow), small(pinRow), small(gndRow),
    { colors: [C.black, C.red, C.teal], part: "팬 G · V · IN+", to: "위 줄 P13 칸 G · V · S" },
    { color: C.pink, part: "팬 IN−", to: "위 줄 P12 칸 S" },
    { color: C.blue, part: "P14 칸 (버튼 A)", to: "3번 줄, 대각선 5번 줄 → 위 − 줄" },
    { color: C.purple, part: "P27 칸 (버튼 B)", to: "7번 줄, 대각선 9번 줄 → 위 − 줄" },
    { color: C.green, part: "P25 칸 (LED 1)", to: "11번 줄 → 220Ω → 15번 줄 긴 다리" },
    { color: C.yellow, part: "P26 칸 (LED 2)", to: "18번 줄 → 220Ω → 22번 줄 긴 다리" },
    { color: C.orange, part: "P33 칸 (LED 3)", to: "25번 줄 → 220Ω → 29번 줄 긴 다리" },
    { color: C.black, part: "LED 짧은 다리 16 · 23 · 30번 줄", to: "아래 − 줄 (위 − 줄과 점퍼로)" },
    { color: C.black, part: "아래 − 줄 27번 칸", to: `위 줄 ${gH.label} 핀 (검정 G 는 모두 GND)` },
  ];
  const table = connectionTable(u.pins.GND.y + 12 + 98 + 34, "이렇게 꽂아요 — 모듈은 보드에 바로, Echo 만 저항 셋을 거쳐요 (점퍼 5V)", rows, b.legend);
  return { body: compose(b.draw(used, { note: "left" }), parts, wires, [table.svg]), height: table.bottom, div: div.cols, g: { top: gH.label, bot: gB.label } };
}

const T = {
  plus: "안전 선풍기 배선도(ESP32 Plus 확장 보드): 맨 위 브레드보드에 버튼 A(3 · 5번 줄)와 버튼 B(7 · 9번 줄), LED 1 · 2 · 3(11 · 18 · 25번 줄에서 220Ω 저항 → 15 · 22 · 29번 줄 긴 다리, 짧은 다리 16 · 23 · 30번 줄 → 아래 − 줄). io14 → 3번 줄, io27 → 7번 줄, 버튼 대각선 5 · 9번 줄 → 위 − 줄, io25 → 11번 줄, io26 → 18번 줄, 아래 줄 io33 → 보드 오른쪽 바깥으로 돌아 25번 줄. 위 − 줄과 아래 − 줄은 점퍼로 잇고, 아래 − 줄 → 보드 오른쪽 바깥으로 돌아 아래 줄 GND. 초음파 센서 VCC · GND · Trig → 위 줄 5V · GND · io18, 팬 모듈 IN+ · IN− → io13 · io12, 팬 G · V → io12 와 io14 사이 빈 틈으로 내려 I2C 묶음 GND · 5V 에 F-F 듀폰선으로 바로. 초음파 Echo 는 저항 셋을 거친다: Echo → 브레드보드 a~e 칸 1번 줄 → 10kΩ 저항 두 개(나란히) → 6번 줄 → io19, 6번 줄 → 10kΩ 저항 하나 → 11번 줄 → 위 − 줄. 배터리 홀더(AA 6개)는 외부 전원 단자에",
  devkit: "기본 보드(ESP32 DevKit 38핀) 안전 선풍기 배선도: 맨 위 브레드보드에 버튼 A(3 · 5번 줄)와 버튼 B(7 · 9번 줄), LED 1 · 2 · 3(11 · 18 · 25번 줄에서 220Ω 저항 → 15 · 22 · 29번 줄 긴 다리, 짧은 다리 16 · 23 · 30번 줄 → 아래 − 줄). D14 → 3번 줄, D27 → 7번 줄, 버튼 대각선 5 · 9번 줄 → 위 − 줄, D25 → 11번 줄, D26 → 18번 줄, D33 → 25번 줄. 보드 위 왼쪽에 + − 줄 띠: VIN → + 줄, GND → − 줄, 팬 모듈 G · V → 띠 − · + 줄, 팬 IN+ · IN− → D13 · D12. 브레드보드 아래 − 줄 ↔ 띠 − 줄. 초음파 센서는 보드 아래: Trig → D18, GND → 아래 줄 GND, VCC → 보드 왼쪽 바깥으로 돌아 띠 + 줄. 초음파 Echo 는 저항 셋을 거친다: Echo → 브레드보드 a~e 칸 24번 줄 → 10kΩ 저항 두 개(나란히) → 21번 줄 → D19(아래 줄), 21번 줄 → 10kΩ 저항 하나 → 18번 줄 → 위 − 줄. Echo 선과 D19 선은 보드 오른쪽 바깥으로 돌아 올라간다",
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wsf", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wsfk", T.devkit, r.body, r.height); },
    expansion: () => {
      const r = expansion(), d = r.div;
      const title = `확장 보드(ESP32 38핀 확장 보드 + DevKit) 안전 선풍기 배선도: 이번 수업은 JUMP 점퍼를 5V 쪽으로. 맨 위 브레드보드에 버튼 A(3 · 5번 줄)와 버튼 B(7 · 9번 줄), LED 1 · 2 · 3(11 · 18 · 25번 줄에서 220Ω 저항 → 15 · 22 · 29번 줄 긴 다리, 짧은 다리 16 · 23 · 30번 줄 → 아래 − 줄). 위 줄 P14 칸 S 핀 → 3번 줄, P27 → 7번 줄, 버튼 대각선 5 · 9번 줄 → 위 − 줄, P25 → 11번 줄, P26 → 18번 줄, P33 → 25번 줄. 위 − 줄과 아래 − 줄은 점퍼로 잇고, 아래 − 줄 27번 칸 → 위 줄 ${r.g.top} 핀(검정 G 핀은 모두 GND). 팬 모듈 G · V · IN+ → 위 줄 P13 칸 G · V · S, IN− → P12 칸 S 핀에 F-F 듀폰선으로 바로. 초음파 센서는 보드 아래: VCC · Trig → 아래 줄 P18 칸 V · S. Echo 는 저항 셋을 거친다: Echo → 보드 아래 브레드보드 ${d.echo}번 줄 → 10kΩ 저항 두 개(나란히) → ${d.mid}번 줄 → 아래 줄 P19 칸 S 핀, ${d.mid}번 줄 → 10kΩ 저항 하나 → ${d.gnd}번 줄 ← 초음파 GND · 아래 줄 ${r.g.bot} 핀`;
      return svgDoc("wsfx", title, r.body, r.height);
    },
  },
};
