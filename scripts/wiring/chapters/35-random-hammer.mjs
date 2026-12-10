// 융합 F8 "복불복 랜덤 망치" — 초음파(Trig 13 · Echo 12), 서보(4), 풀업 버튼(14), OLED(I2C 21 · 22).
// 초음파 Echo 는 5V 신호라 전압 나누기(Echo → 10kΩ 두 개(나란히) → 가운데 줄 = 보드 12번 핀 → 10kΩ 하나 → GND)를 거친다.
// Plus: 초음파 VCC · GND · Trig, OLED, 서보는 보드에 바로. 보드 위 400칸 브레드보드에는 저항 셋(왼쪽)과 버튼(오른쪽),
//   초음파는 브레드보드와 보드 사이 왼쪽.
//   Echo → 10번 줄 → 10kΩ 두 개(나란히) → 13번 줄(바로 아래가 io12) → 10kΩ 하나 → 16번 줄 → io12 기둥의 G.
//   버튼 한쪽 다리 ← io14(위 한 줄), 대각선 다리 → io14 기둥의 G. 두 G 선은 기둥 아래 빈 띠로 나와
//   io12 와 io14 사이 빈 틈으로 나란히 올라간다 (위 GND 핀은 초음파가 쓴다). 선끼리 겹치지 않게 높이를 달리한다.
// DevKit: VIN(5V) 하나를 초음파 · 서보가 나눠 쓰므로 브레드보드 위 + − 줄로. 초음파 · 서보는 브레드보드 위(왼쪽 · 오른쪽)에 두고
//   Trig 선은 구멍 사이 빈 길(열과 열 사이)로 내려가 D13 에. VIN · GND 선도 빈 길로 올라가 + − 줄에.
//   Echo → 12번 줄(+ − 줄에 구멍이 없는 열이라 곧장 내려온다) → 10kΩ 두 개(나란히) → 15번 줄 → 10kΩ 하나 → 18번 줄 → − 줄 점퍼.
//   D12 → 16 · 17번 열 사이 빈 길로 올라가 가운데 홈에서 꺾어 15번 줄 맨 아래 칸(e).
// 확장 보드: 서보(V 줄) · 초음파가 있어 점퍼는 5V. 초음파(브레드보드 위 왼쪽) VCC · Trig 는 브레드보드 왼쪽 바깥으로 돌아
//   위 줄 5V 칸 · P13 칸 S 에 바로, Echo · GND 는 위에서
//   브레드보드 위 칸(a~e)의 전압 나누기로 (10장과 같은 꼴, 칸만 위 칸). P12 칸 S · G 두 선이 한 칸 기둥에서 나란히 나와(검정 G 핀은 모두 GND)
//   아래에서 빈 길로 올라가 가운데 홈에서 꺾어 e 칸(가운데 줄 · GND 줄)에.
//   버튼은 같은 브레드보드 아래 칸: P14 칸 S → 한쪽 다리 줄, P14 칸 G → 같은 쪽 반대 다리 줄 (두 선이 한 칸 기둥에서 나란히).
//   서보는 아래 줄 P4 칸에 플러그째, OLED 는 I2C 헤더(10장과 같은 길).
// 이 파일의 도우미(alley · upInto · TEN_K 등)는 36 · 37 · 38 장도 쓴다.
import { COLORS as C, compose, connectionTable, ffWire, mfWire, mmWire, note, svgDoc, wire } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { columnServo, makeExpansion } from "../boards/expansion.mjs";
import { columnRun } from "./33-room-climate.mjs";
import { breadboard, button, oled, servo, servoWithPlug, ultrasonic } from "../parts.mjs";
import { echoDivider, echoRows } from "../echo-divider.mjs";

export const HOLE = 16;
/** c 열과 c+1 열 사이 빈 길의 x (구멍 위를 지나지 않는 세로 길) */
export const alley = (bb, c) => bb.hole(c, "a").x + HOLE / 2;
/** + − 줄에서 구멍이 있는 열 (6 · 12 · 18 … 은 비어 있어 한 칸 앞으로) */
export const railCol = (c) => ((c - 1) % 6 === 5 ? c - 1 : c);

/* ───── ESP32 Plus ───── */
function plus() {
  // 400칸 브레드보드의 13번 줄이 io12 바로 위에 오게 놓는다. 저항 셋은 10 · 13 · 16번 줄 아래 칸, 버튼은 18 · 20번 줄.
  // 초음파는 브레드보드와 보드 사이 왼쪽에 둔다
  const bb = breadboard({ x: 104.5, y: 8, cols: 30 });
  const b = makePlus({ x: 96, y: bb.y + bb.h + 150 });
  const parts = [], wires = [], used = [];
  const under = bb.y + bb.h; // 브레드보드 아래 ~ 보드 위 사이 빈 띠 (선마다 높이를 달리한다)

  // 초음파: 보드 위 왼쪽. VCC · GND · Trig 는 보드에 바로, Echo 만 브레드보드로
  const u = ultrasonic(14, bb.y + bb.h + 14, { titleAt: { x: 178, y: bb.y + bb.h + 50, anchor: "start" } });
  const t = { VCC: b.power("5V"), GND: b.power("GND"), Trig: b.gpio(13), Echo: b.gpio(12) };
  wires.push(ffWire(u.pins.VCC, t.VCC, C.red), ffWire(u.pins.GND, t.GND, C.black), ffWire(u.pins.Trig, t.Trig, C.yellow));
  used.push(t.VCC, t.GND, t.Trig, t.Echo);

  // Echo 전압 나누기: Echo → 10번 줄 → 10kΩ 두 개(나란히) → 13번 줄 → 10kΩ 하나 → 16번 줄
  const div = echoDivider(bb, 10, { order: "echo-first" });
  const col12 = b.triple(12), col14 = b.triple(14);
  const eY = u.pins.Echo.y + 10;
  wires.push(mfWire(u.pins.Echo, div.holes.echo, C.orange, [{ x: u.pins.Echo.x, y: eY }, { x: div.holes.echo.x, y: eY }], "orth"));
  // 가운데 줄 ← io12 (곧장 위로)
  wires.push(mfWire(t.Echo, div.holes.pin, C.teal));
  // GND 줄 ← io12 기둥 G: 기둥 아래 빈 띠 → io12 와 io14 사이 틈(왼쪽 길)으로 위로 → 9번 줄
  const gap1 = t.Echo.x + 20, gap2 = t.Echo.x + 34;
  const dG = div.holes.gndBoard;
  wires.push(mfWire(col12.G, dG, C.black, [{ x: col12.G.x, y: b.lane.top }, { x: gap1, y: b.lane.top }, { x: gap1, y: under + 10 }, { x: dG.x, y: under + 10 }], "orth"));
  used.push(col12.G);

  // 버튼: 다리 (18,e)(20,e)(18,f)(20,f). 신호 = 위 다리(20,e) 줄, 접지 = 대각선 아래 다리(18,f) 줄
  const BTN = 18;
  const btn = button(bb, BTN);
  bb.tint(BTN + 2, "top");
  bb.tint(BTN, "bottom");
  const p14 = b.gpio(14);
  // 신호: io14 → 위로 → 20 · 21번 열 사이 빈 길로 올라가 (20, c) 로
  const sigHole = bb.hole(BTN + 2, "c"), sigX = sigHole.x + HOLE / 2;
  wires.push(mfWire(p14, sigHole, C.green, [{ x: p14.x, y: under + 28 }, { x: sigX, y: under + 28 }, { x: sigX, y: sigHole.y }], "orth"));
  // 접지: io14 기둥 G → 아래 빈 띠 → io12 와 io14 사이 틈(오른쪽 길)으로 위로 → (18, j)
  const gHole = bb.hole(BTN, "j");
  wires.push(mfWire(col14.G, gHole, C.black, [{ x: col14.G.x, y: b.lane.top }, { x: gap2, y: b.lane.top }, { x: gap2, y: under + 19 }, { x: gHole.x, y: under + 19 }], "orth"));
  used.push(p14, col14.G);

  // OLED: 보드 오른쪽 → 빈 띠(접지 선 아래 네 줄) → I2C 묶음 첫 줄
  const o = oled(528, b.lane.bottom + 18, { titleAt: { x: 582, y: b.lane.bottom + 148 } });
  const bus = b.i2c(0);
  const lane = { GND: b.lane.top + 5, VCC: b.lane.top + 10, SDA: b.lane.top + 15, SCL: b.lane.top + 20 };
  const via = (k) => [{ x: o.pins[k].x, y: lane[k] }, { x: bus[k].x, y: lane[k] }];
  wires.push(ffWire(o.pins.GND, bus.GND, C.black, via("GND"), "orth"), ffWire(o.pins.VCC, bus.VCC, C.red, via("VCC"), "orth"), ffWire(o.pins.SDA, bus.SDA, C.blue, via("SDA"), "orth"), ffWire(o.pins.SCL, bus.SCL, C.purple, via("SCL"), "orth"));
  used.push(bus.GND, bus.VCC, bus.SDA, bus.SCL);

  // 서보: 플러그를 ANALOG io4 줄에 그대로
  const sv = b.triple(4);
  parts.push(bb.svg, ...div.svg, btn.svg, u.svg, o.svg, servo(14, sv.S.y - 22, [sv.G, sv.V, sv.S], { titleAt: { x: 46, y: sv.S.y + 42 } }).svg);
  used.push(sv.G, sv.V, sv.S);

  const [echoRow, pinRow] = echoRows(div, { echoColor: C.orange, pinColor: C.teal, gndColor: C.black, pinLabel: "io12", gndLabel: "" });
  const rows = [
    { colors: [C.red, C.black], part: "초음파 VCC · GND", to: "5V · GND (위 한 줄)" },
    { color: C.yellow, part: "초음파 Trig", to: "io13" },
    echoRow,
    pinRow,
    { color: C.black, part: "io12 기둥 G", to: `${div.cols.gnd}번 줄 ← 10kΩ 하나 ← ${div.cols.mid}번 줄` },
    { colors: [C.black, C.red], part: "OLED GND · VCC", to: "I2C 묶음 GND · 5V" },
    { colors: [C.blue, C.purple], part: "OLED SDA · SCL", to: "I2C 묶음 SDA · SCL" },
    { colors: [C.brown, C.red, C.orange], part: "서보 플러그", to: "ANALOG io4 줄 G · V · S" },
    { color: C.green, part: "io14", to: `${BTN + 2}번 줄 (버튼 한쪽 다리)` },
    { color: C.black, part: "io14 기둥 G", to: `${BTN}번 줄 (버튼 대각선 다리)` },
  ];
  const table = connectionTable(b.bounds.y + b.bounds.h + 30, "이렇게 꽂아요 — 버튼과 저항 셋만 브레드보드, 나머지는 보드에 바로", rows, "plus", { columns: 1 });
  const title = `복불복 랜덤 망치 배선도(ESP32 Plus 확장 보드): 초음파 센서 VCC 는 보드 위쪽 5V, GND 는 GND, Trig 는 io13 에 F-F 듀폰선으로 바로. Echo 는 브레드보드의 저항 셋을 거친다: Echo → ${div.cols.echo}번 줄 → 10kΩ 저항 두 개(나란히) → ${div.cols.mid}번 줄 → io12, ${div.cols.mid}번 줄 → 10kΩ 저항 하나 → ${div.cols.gnd}번 줄 → io12 기둥의 G. OLED 화면 GND · VCC · SDA · SCL 은 I2C 묶음 GND · 5V · SDA · SCL 에. 서보 모터 플러그는 ANALOG 묶음 io4 줄에 갈색 G, 빨강 V, 주황 S 가 맞도록. 버튼은 브레드보드 가운데 홈에 걸쳐 ${BTN} · ${BTN + 2}번 줄에 꽂고, io14 → ${BTN + 2}번 줄(버튼 한쪽 다리), io14 기둥의 G → ${BTN}번 줄(대각선 다리)`;
  // "버튼" 글자: 가운데 홈(구멍 없는 띠)에서 버튼 오른쪽 (신호 선이 지나는 빈 길보다 조금 더 오른쪽)
  const btnY = (bb.hole(BTN, "e").y + bb.hole(BTN, "f").y) / 2;
  return { title, body: compose(b.draw(used), parts, wires, [table.svg, note(sigX + 10, btnY, "버튼", "start", 14)]), height: table.bottom };
}

/* ───── 기본 보드(DevKit 38핀) ───── */
function devkit() {
  // (초음파 GND · Echo 선이 센서 아래에서 꺾이는 두 가로 길만큼 브레드보드를 조금 내렸다)
  // 400칸 브레드보드와 보드를 함께 왼쪽으로 옮겨(서로 자리는 그대로) 오른쪽에 서보 주황 선의 바깥 길을 둔다
  const bb = breadboard({ x: 60, y: 144, cols: 30 });
  const b = makeDevkit({ x: 74, y: bb.y + bb.h + 30 });
  const parts = [], wires = [], used = [];
  const rail = (s, c) => bb.rail("top", s, c);
  const top = b.bounds.y, below = bb.y + bb.h; // 브레드보드 아래 ~ 보드 위 사이
  const midY = (below + top) / 2;

  // 보드 VIN · GND → 빈 길로 올라가 + − 줄 (VIN 은 2 · 3번 열 사이, GND 는 3 · 4번 열 사이)
  const vin = b.power("5V"), gnd = b.power("GND", 0);
  const vinUp = alley(bb, 1), gndUp = alley(bb, 2);
  wires.push(mfWire(vin, rail("+", 1), C.red, [{ x: vin.x, y: midY + 4 }, { x: vinUp, y: midY + 4 }, { x: vinUp, y: rail("+", 1).y }], "orth"));
  wires.push(mfWire(gnd, rail("-", 3), C.black, [{ x: gnd.x, y: midY - 4 }, { x: gndUp, y: midY - 4 }, { x: gndUp, y: rail("-", 3).y }], "orth"));
  used.push(vin, gnd);

  // 초음파: 브레드보드 위. VCC · GND → + − 줄, Trig → 빈 길로 내려가 D13
  const u = ultrasonic(94, 4, { titleAt: { x: 82, y: 38, anchor: "end" } });
  const trig = b.gpio(13), echo = b.gpio(12);
  const uy = u.pins.Trig.y;
  wires.push(mfWire(u.pins.VCC, rail("+", 4), C.red));
  // GND 는 Echo 선과 엇갈리지 않게 Echo 줄 건너 14번 열의 − 줄로 (위쪽 가로 길)
  wires.push(mfWire(u.pins.GND, rail("-", 14), C.black, [{ x: u.pins.GND.x, y: uy + 13 }, { x: rail("-", 14).x, y: uy + 13 }], "orth"));
  const tX = alley(bb, 5);
  wires.push(ffWire(u.pins.Trig, trig, C.yellow, [{ x: tX, y: midY - 8 }, { x: trig.x, y: midY - 8 }], "orth"));
  used.push(trig, echo);

  // Echo 전압 나누기(위 칸 a~e): Echo → 12번 줄 → 10kΩ 두 개(나란히) → 15번 줄 → 10kΩ 하나 → 18번 줄 → − 줄
  const div = echoDivider(bb, 12, { order: "echo-first", half: "top" });
  // Echo: 센서 아래 가로 길 → 12번 열(+ − 줄에 구멍이 없는 열)로 곧장 내려가 (12, a)
  const eH = div.holes.echo;
  wires.push(mfWire(u.pins.Echo, eH, C.orange, [{ x: u.pins.Echo.x, y: uy + 22 }, { x: eH.x, y: uy + 22 }], "orth"));
  // D12 → 16 · 17번 열 사이 빈 길로 올라가 가운데 홈에서 꺾어 가운데 줄 맨 아래 칸 (15, e) 로
  // (저항 위를 지나지 않고, 아래 번호 글자 15 도 가리지 않게)
  const pinHole = bb.hole(div.cols.mid, "e"), pX = alley(bb, div.cols.mid + 1);
  const grooveY = (pinHole.y + bb.hole(div.cols.mid, "f").y) / 2;
  wires.push(mfWire(echo, pinHole, C.pink, [{ x: echo.x, y: midY }, { x: pX, y: midY }, { x: pX, y: grooveY }, { x: pinHole.x, y: grooveY }], "orth"));
  // GND 줄(18번, − 줄에 구멍이 없는 열) → 옆 17번 열의 − 줄로 점퍼
  const gRail = railCol(div.cols.gnd);
  wires.push(mmWire(div.holes.gndBoard, rail("-", gRail), C.black));

  // 버튼: 다리 (8,e)(10,e)(8,f)(10,f). D14 → (8, j), 대각선 (10, a) → 위 − 줄
  const btn = button(bb, 8);
  bb.tint(8, "bottom");
  bb.tint(10, "top");
  const d14 = b.gpio(14);
  wires.push(mfWire(d14, bb.hole(8, "j"), C.green), mmWire(bb.hole(10, "a"), rail("-", 10), C.black));
  used.push(d14);

  // 서보: 브레드보드 위 오른쪽(초음파 오른쪽), 플러그는 서보 왼쪽(위→아래 G V S).
  // 빨강 → 바로 아래 + 줄 25번 칸, 갈색 → 24 · 25번 열 사이(+ − 줄 구멍이 없는 자리)로 내려가 − 줄 26번 칸에 아래에서,
  // 주황 → 서보 아래로 나와 브레드보드 오른쪽 바깥 길로 내려가 보드 아래를 지나 D4
  const s = servoWithPlug(540, 50, { plugSide: "left", titleAt: { x: 466, y: 34, anchor: "middle" } });
  const pEnd = rail("+", 25), mEnd = rail("-", 26), gX = alley(bb, 24);
  wires.push(mmWire(s.pins.V, pEnd, C.red, [{ x: pEnd.x, y: s.pins.V.y }], "orth"));
  wires.push(mmWire(s.pins.G, mEnd, C.black, [{ x: gX, y: s.pins.G.y }, { x: gX, y: mEnd.y + 14 }, { x: mEnd.x, y: mEnd.y + 14 }], "orth"));
  const d4 = b.gpio(4), underB = b.bounds.y + b.bounds.h + 12;
  const outS = bb.x + bb.w + 30, belowS = s.pins.S.y + 16;
  wires.push(mfWire(d4, s.pins.S, C.purple, [{ x: d4.x, y: underB }, { x: outS, y: underB }, { x: outS, y: belowS }, { x: s.pins.S.x, y: belowS }], "orth"));
  used.push(d4);

  // OLED: 보드 아래. VCC → 3V3, GND → GND(아래 줄), SDA → D21, SCL → D22
  const oY = underB + 64;
  const o = oled(20, oY, { titleAt: { x: 74, y: oY + 128 } });
  const v33 = b.power("3V3"), gBot = b.power("GND", 1), sda = b.gpio(21), scl = b.gpio(22);
  const lv = (k) => underB + 8 + k * 8;
  wires.push(ffWire(o.pins.VCC, v33, C.red, [{ x: o.pins.VCC.x, y: lv(1) }, { x: v33.x, y: lv(1) }], "orth"));
  wires.push(ffWire(o.pins.GND, gBot, C.black, [{ x: o.pins.GND.x, y: lv(0) }, { x: gBot.x, y: lv(0) }], "orth"));
  wires.push(ffWire(o.pins.SDA, sda, C.blue, [{ x: o.pins.SDA.x, y: lv(3) }, { x: sda.x, y: lv(3) }], "orth"));
  wires.push(ffWire(o.pins.SCL, scl, C.teal, [{ x: o.pins.SCL.x, y: lv(4) }, { x: scl.x, y: lv(4) }], "orth"));
  used.push(v33, gBot, sda, scl);

  parts.push(bb.svg, ...div.svg, btn.svg, u.svg, s.svg, o.svg);
  const [echoRow, pinRow] = echoRows(div, { echoColor: C.orange, pinColor: C.pink, gndColor: C.black, pinLabel: "D12", gndLabel: "" });
  const rows = [
    { color: C.red, part: "VIN · 초음파 VCC · 서보 빨강", to: "+ 줄" },
    { color: C.black, part: "GND · 초음파 GND · 서보 갈색", to: "− 줄" },
    { color: C.yellow, part: "초음파 Trig", to: "D13" },
    echoRow,
    pinRow,
    { color: C.black, part: `${div.cols.mid}번 줄 → 10kΩ 하나 → ${div.cols.gnd}번 줄`, to: "− 줄" },
    { color: C.purple, part: "서보 주황(신호)", to: "D4" },
    { color: C.green, part: "D14", to: "8번 줄 (버튼 한쪽 다리)" },
    { color: C.black, part: "버튼 대각선 다리 10번 줄", to: "− 줄" },
    { colors: [C.red, C.black], part: "OLED VCC · GND", to: "3V3 · GND" },
    { colors: [C.blue, C.teal], part: "OLED SDA · SCL", to: "D21 · D22" },
  ];
  const table = connectionTable(oY + 150, "이렇게 꽂아요 — 5V 는 + 줄로 나눠 쓰고, Echo 는 저항 셋을 거쳐요", rows, "devkit", { columns: 1 });
  const title = `기본 보드(ESP32 DevKit 38핀) 복불복 랜덤 망치 배선도: 브레드보드는 보드 위, + − 줄은 브레드보드 위쪽. 보드 VIN(5V) → + 줄, GND → − 줄. 초음파 센서 VCC → + 줄, GND → − 줄, Trig → D13. Echo 는 저항 셋을 거친다: Echo → ${div.cols.echo}번 줄 → 10kΩ 저항 두 개(나란히) → ${div.cols.mid}번 줄 → D12, ${div.cols.mid}번 줄 → 10kΩ 저항 하나 → ${div.cols.gnd}번 줄 → − 줄. 서보 빨강 → + 줄, 갈색 → − 줄, 주황 → D4. 버튼은 가운데 홈에 걸쳐 8 · 10번 줄: D14 → 8번 줄, 대각선 10번 줄 → − 줄. OLED VCC → 3V3, GND → GND, SDA → D21, SCL → D22`;
  return { title, body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit): 점퍼 5V ───── */
function expansion() {
  // 400칸 브레드보드는 초음파 아래 · 보드 위. 초음파 VCC · Trig 는 브레드보드 왼쪽 바깥으로 돌아 보드에
  const bb = breadboard({ x: 109, y: 150, cols: 30 });
  const b = makeExpansion({ x: 22, y: bb.y + bb.h + 72, jumper: "5V" });
  const Y0 = b.bounds.y;
  const parts = [], wires = [], used = [];
  const under = bb.y + bb.h; // 브레드보드 아래 ~ 보드 위 사이 빈 띠

  // 초음파: 브레드보드 위 왼쪽. VCC · Trig 는 브레드보드 왼쪽 바깥 길로 내려가 보드에 바로, Echo · GND 는 바로 아래 위 칸 전압 나누기에
  const u = ultrasonic(48, 8, { titleAt: { x: 214, y: 40, anchor: "start" } });
  const c12 = b.triple(12);
  const t = { VCC: b.power("5V"), GND: c12.G, Trig: b.gpio(13), Echo: c12.S };
  const pinY = u.pins.VCC.y, under0 = bb.y + bb.h;
  wires.push(ffWire(u.pins.VCC, t.VCC, C.red, [{ x: u.pins.VCC.x, y: pinY + 10 }, { x: 14, y: pinY + 10 }, { x: 14, y: under0 + 62 }, { x: t.VCC.x, y: under0 + 62 }], "orth"));
  wires.push(ffWire(u.pins.Trig, t.Trig, C.yellow, [{ x: u.pins.Trig.x, y: pinY + 20 }, { x: 28, y: pinY + 20 }, { x: 28, y: under0 + 54 }, { x: t.Trig.x, y: under0 + 54 }], "orth"));
  used.push(t.VCC, t.GND, t.Trig, t.Echo);
  // Echo → 2번 줄 → 10kΩ 두 개(나란히) → 5번 줄 → 10kΩ 하나 → 8번 줄 (위 칸 a~e)
  const div = echoDivider(bb, 2, { order: "echo-first", half: "top" });
  // Echo 는 아래 길로 2번 줄, GND 는 위 길로 8번 줄 (위에서 a 칸에)
  const e = u.pins.Echo, g = u.pins.GND;
  wires.push(mfWire(e, div.holes.echo, C.green, [{ x: e.x, y: pinY + 20 }, { x: div.holes.echo.x, y: pinY + 20 }], "orth"));
  wires.push(mfWire(g, div.holes.gndSensor, C.black, [{ x: g.x, y: pinY + 10 }, { x: div.holes.gndSensor.x, y: pinY + 10 }], "orth"));
  // P12 칸 S · G: 한 칸 기둥에서 나란히(S 왼쪽 · G 오른쪽) 올라가 빈 길로, 가운데 홈에서 꺾어 e 칸 (가운데 줄 · GND 줄).
  // 왼쪽 선(S)이 높은 길 · 가까운 5번 줄, 오른쪽 선(G)이 낮은 길 · 먼 8번 줄이라 엇갈리지 않는다
  const groove = (bb.hole(1, "e").y + bb.hole(1, "f").y) / 2;
  const toE = (col, laneY) => { const h = bb.hole(col, "e"), ax = alley(bb, col); return [{ x: h.x, y: groove }, { x: ax, y: groove }, { x: ax, y: laneY }]; };
  parts.push(columnRun(c12, { S: bb.hole(div.cols.mid, "e"), G: bb.hole(div.cols.gnd, "e") }, {
    keys: ["G", "S"], ends: "m", dx: { S: -5, G: 5 }, colors: { G: C.black, S: C.purple },
    via: { S: toE(div.cols.mid, under + 12), G: toE(div.cols.gnd, under + 22) },
  }));

  // 버튼: 아래 칸 11 · 13번 줄. P14 칸 S → 13번 줄(j), P14 칸 G → 11번 줄(j) — 버튼을 누르면 두 줄이 이어진다
  const BTN = 11;
  const btn = button(bb, BTN);
  bb.tint(BTN, "bottom");
  bb.tint(BTN + 2, "bottom");
  const c14 = b.triple(14);
  parts.push(columnRun(c14, { G: bb.hole(BTN, "j"), S: bb.hole(BTN + 2, "j") }, {
    keys: ["G", "S"], ends: "m", dx: { G: -5, S: 5 }, turnY: { G: under + 32, S: under + 42 }, colors: { G: C.black, S: C.blue },
  }));
  used.push(c14.S, c14.G);

  // 서보: 아래 줄 P4 칸 G · V · S 에 플러그 그대로
  const sv = b.triple(4);
  parts.push(columnServo(sv, { gap: 84 }).svg);
  used.push(sv.G, sv.V, sv.S);

  // OLED: I2C 헤더 안쪽 줄. 선은 바깥 줄(UART) 핀 사이 틈으로 올라가 옆에서 꽂는다 (10장과 같은 길)
  const bus = b.i2c(0);
  const o = oled(110, Y0 + 388, { titleAt: { x: 98, y: Y0 + 444, anchor: "end" } });
  parts.push(o.svg);
  const lanes = { GND: Y0 + 362, VCC: Y0 + 354, SDA: Y0 + 338, SCL: Y0 + 346 };
  const oc = { GND: C.black, VCC: C.red, SDA: C.blue, SCL: C.teal };
  for (const k of ["GND", "VCC", "SDA", "SCL"]) {
    const p = bus[k], from = o.pins[k], seam = p.x - 9.9;
    wires.push(ffWire(from, p, oc[k], [{ x: from.x, y: lanes[k] }, { x: seam, y: lanes[k] }, { x: seam, y: p.y }], "orth"));
    used.push(p);
  }

  parts.unshift(bb.svg, ...div.svg, btn.svg, u.svg);
  const rows = [
    { color: C.red, part: "초음파 VCC", to: "위 줄 5V 칸 S" }, { color: C.yellow, part: "초음파 Trig", to: "P13 칸 S" },
    { color: C.green, part: "초음파 Echo", to: `${div.cols.echo}번 줄 → 10kΩ 두 개(나란히) → ${div.cols.mid}번 줄` },
    { color: C.purple, part: "P12 칸 S", to: `${div.cols.mid}번 줄 (나란한 10kΩ 둘과 10kΩ 하나 사이)` },
    { color: C.black, part: "초음파 GND · P12 칸 G", to: `${div.cols.gnd}번 줄 ← 10kΩ 하나 ← ${div.cols.mid}번 줄 (검정 G 는 모두 GND)` },
    { colors: [C.black, C.red], part: "OLED GND · VCC", to: "I2C 헤더 GND · VCC" },
    { colors: [C.blue, C.teal], part: "OLED SDA · SCL", to: "I2C 헤더 D21 · D22" },
    { colors: [C.brown, C.red, C.orange], part: "서보 플러그", to: "아래 줄 P4 칸 G · V · S (V 는 점퍼 5V)" },
    { color: C.blue, part: "P14 칸 S", to: `${BTN + 2}번 줄 (버튼 한쪽 다리)` },
    { color: C.black, part: "P14 칸 G", to: `${BTN}번 줄 (버튼 같은 쪽 다른 다리)` },
  ];
  const table = connectionTable(Y0 + 526, "이렇게 꽂아요 — 버튼과 저항 셋만 브레드보드, 나머지는 보드에 바로", rows, b.legend, { columns: 1 });
  const title = `확장 보드(ESP32 38핀 확장 보드 + DevKit) 복불복 랜덤 망치 배선도: 이번 수업은 JUMP 점퍼를 5V 쪽으로. 초음파 센서 VCC 는 위 줄 5V 칸 S 핀, Trig 는 P13 칸 S 핀에 F-F 듀폰선으로 바로. Echo 는 브레드보드 위 칸의 저항 셋을 거친다: Echo → ${div.cols.echo}번 줄 → 10kΩ 저항 두 개(나란히) → ${div.cols.mid}번 줄 → P12 칸 S 핀, ${div.cols.mid}번 줄 → 10kΩ 저항 하나 → ${div.cols.gnd}번 줄 ← 초음파 GND · 같은 P12 칸 G 핀(검정 G 핀은 모두 GND). OLED 화면 GND · VCC · SDA · SCL 은 I2C 헤더의 GND · VCC · D21 · D22 에. 서보 모터 플러그는 아래 줄 P4 칸에 갈색 G, 빨강 V, 주황 S 가 맞도록. 버튼은 브레드보드 가운데 홈에 걸쳐 ${BTN} · ${BTN + 2}번 줄에 꽂고, P14 칸 S 핀 → ${BTN + 2}번 줄(버튼 한쪽 다리), P14 칸 G 핀 → ${BTN}번 줄(같은 쪽 다른 다리)`;
  const btnY = (bb.hole(BTN, "e").y + bb.hole(BTN, "f").y) / 2;
  return { title, body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom, btnY };
}

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wrh", r.title, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wrhk", r.title, r.body, r.height); },
    expansion: () => { const r = expansion(); return svgDoc("wrhx", r.title, r.body, r.height); },
  },
};
