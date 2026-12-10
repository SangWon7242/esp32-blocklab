// 센서 S14 "초음파 거리" — 초음파(Trig 13 · Echo 12, 5V), 경고 LED(26) + 220Ω 저항.
// Echo 는 5V 신호라 브레드보드의 전압 나누기(10kΩ 세 개, echo-divider.mjs)를 거쳐 12번으로. VCC · Trig 는 보드에 바로.
// Plus: LED 는 보드 위 브레드보드 — 짧은 다리는 io26 기둥의 G 로.
// DevKit: 초음파는 보드에 바로(F-F), LED 는 보드 위 브레드보드 — 짧은 다리는 아래 줄 GND 로.
// 확장 보드: 10장 본보기와 같은 초음파 + 전압 나누기(작은 브레드보드 띠), LED 는 같은 띠 오른쪽 — 짧은 다리 줄은 점퍼선으로 GND 줄에.
//   GND 줄은 가까운 위 기둥 G 핀으로 (검정 G 줄은 모두 GND).
//   초음파 수업이라 점퍼 5V (선생님 방침).
import { COLORS as C, compose, connectionTable, ffWire, mfWire, mmWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, led, resistor, ultrasonic } from "../parts.mjs";
import { echoDivider, echoRows } from "../echo-divider.mjs";

/** LED 회로(오른쪽으로): 신호 열 k(j 칸) → 저항 (k,h)~(k+n,h) → LED 긴 다리 (k+n,f), 짧은 다리 (k+n+1,f) */
function ledRight(bb, k, n) {
  const a = k + n, c = a + 1;
  [k, a, c].forEach((col) => bb.tint(col, "bottom"));
  const svg = [resistor(bb.hole(k, "h"), bb.hole(a, "h"), { label: "220Ω" }).svg, led(bb.hole(a, "f"), bb.hole(c, "f"), "#e03131").svg];
  return { svg, signal: bb.hole(k, "j"), cathode: bb.hole(c, "j"), cols: { sig: k, anode: a, cathode: c } };
}

/**
 * 브레드보드 아래 · 보드 위 사이에 핀이 아래로 놓인 초음파 센서의 Echo · GND 선 (전압 나누기 줄에 아래에서 꽂는다).
 * GND 는 센서 바로 아래 첫 가로 길(l1)로 GND 줄 i 칸에(보드 GND 선이 꽂힌 j 칸을 비켜 x + gdx(기본 −5) 로 올라감),
 * Echo 는 그 아래 길(l2)로 Echo 줄 j 칸에. VCC · Trig 은 부르는 쪽이 더 아래 길로 보드 핀에.
 */
function sensorToDivider(u, div, { l1, l2, gdx = -5 }) {
  const g = u.pins.GND, e = u.pins.Echo, gs = div.holes.gndSensor, eh = div.holes.echo;
  return [
    mfWire(g, gs, C.black, [{ x: g.x, y: l1 }, { x: gs.x + gdx, y: l1 }, { x: gs.x + gdx, y: gs.y + 8 }], "orth"),
    mfWire(e, eh, C.green, [{ x: e.x, y: l2 }, { x: eh.x, y: l2 }], "orth"),
  ];
}

function plus() {
  // 브레드보드(실물 30열)는 맨 위, 초음파 센서는 브레드보드와 보드 사이 왼쪽 (핀이 아래로: VCC · Trig 은 보드 위 줄로, Echo · GND 는 브레드보드로)
  const bb = breadboard({ x: 96, y: 8 });
  const circ = ledRight(bb, 22, 6);
  const div = echoDivider(bb, 7);
  const uy = bb.y + bb.h + 34;
  const u = ultrasonic(40, uy, { titleAt: { x: 116, y: uy - 12, anchor: "middle" } });
  const pinY = u.pins.VCC.y;
  const b = makePlus({ x: 96, y: pinY + 52 });
  const t = { VCC: b.power("5V"), GND: b.power("GND"), Trig: b.gpio(13), Echo: b.gpio(12) };
  const sig = b.gpio(26), g = b.triple(26).G;
  const laneY = (b.lane.top + b.lane.bottom) / 2;
  const gap = bb.y + bb.h + 12;
  const wires = [
    ffWire(u.pins.VCC, t.VCC, C.red, [{ x: u.pins.VCC.x, y: pinY + 44 }, { x: t.VCC.x, y: pinY + 44 }], "orth"),
    ffWire(u.pins.Trig, t.Trig, C.yellow, [{ x: u.pins.Trig.x, y: pinY + 34 }, { x: t.Trig.x, y: pinY + 34 }], "orth"),
    ...sensorToDivider(u, div, { l1: pinY + 10, l2: pinY + 20 }),
    mfWire(t.Echo, div.holes.pin, C.purple), mfWire(t.GND, div.holes.gndBoard, C.black),
    mfWire(sig, circ.signal, C.blue),
    // 짧은 다리 줄 → 보드 가운데 빈 띠 → 보드 오른쪽 바깥 → 브레드보드 아래 → io26 기둥 G (아래에서)
    mfWire(g, circ.cathode, C.black, [{ x: g.x, y: laneY }, { x: 614, y: laneY }, { x: 614, y: gap }, { x: circ.cathode.x, y: gap }], "orth"),
  ];
  const rows = [
    { color: C.red, part: "초음파 VCC", to: "5V" }, { color: C.yellow, part: "초음파 Trig", to: "io13" },
    ...echoRows(div, { echoColor: C.green, pinColor: C.purple, gndColor: C.black, pinLabel: "io12", gndLabel: "보드 GND" }),
    { color: C.blue, part: "io26", to: `${circ.cols.sig}번 줄 → 220Ω 저항 → ${circ.cols.anode}번 줄 LED 긴 다리(+)` },
    { color: C.black, part: `LED 짧은 다리(−) ${circ.cols.cathode}번 줄`, to: "io26 기둥 맨 아래 G" },
  ];
  const table = connectionTable(b.bounds.y + b.bounds.h + 16, "이렇게 꽂아요 — Echo 는 저항 셋을 거쳐 보드로", rows, "plus");
  const used = [t.VCC, t.GND, t.Trig, t.Echo, sig, g];
  return svgDoc("wbu", T.plus(div.cols, circ.cols), compose(b.draw(used), [bb.svg, ...circ.svg, ...div.svg, u.svg], wires, [table.svg]), table.bottom);
}

function devkit() {
  // 브레드보드(실물 30열)는 맨 위, 초음파 센서는 브레드보드와 보드 사이 왼쪽 (핀이 아래로)
  const bb = breadboard({ x: 96, y: 8 });
  const circ = ledRight(bb, 14, 5);
  const div = echoDivider(bb, 5);
  const uy = bb.y + bb.h + 34;
  const u = ultrasonic(12, uy, { titleAt: { x: 88, y: uy - 12, anchor: "middle" } });
  const pinY = u.pins.VCC.y;
  const b = makeDevkit({ x: 110, y: pinY + 52 });
  const vin = b.power("5V"), gndTop = b.power("GND", 0), gndBot = b.power("GND", 1), trig = b.gpio(13), echo = b.gpio(12), sig = b.gpio(26);
  const gap = bb.y + bb.h + 12;
  const below = b.bounds.y + b.bounds.h + 18;
  const wires = [
    ffWire(u.pins.VCC, vin, C.red, [{ x: u.pins.VCC.x, y: pinY + 44 }, { x: vin.x, y: pinY + 44 }], "orth"),
    ffWire(u.pins.Trig, trig, C.yellow, [{ x: u.pins.Trig.x, y: pinY + 34 }, { x: trig.x, y: pinY + 34 }], "orth"),
    ...sensorToDivider(u, div, { l1: pinY + 10, l2: pinY + 20 }),
    mfWire(echo, div.holes.pin, C.purple), mfWire(gndTop, div.holes.gndBoard, C.black),
    mfWire(sig, circ.signal, C.blue),
    // 짧은 다리 줄 → 보드 오른쪽 바깥 → 보드 아래 → 아래 줄 GND
    mfWire(gndBot, circ.cathode, C.black, [{ x: gndBot.x, y: below }, { x: 604, y: below }, { x: 604, y: gap }, { x: circ.cathode.x, y: gap }], "orth"),
  ];
  const rows = [
    { color: C.red, part: "초음파 VCC", to: vin.label }, { color: C.yellow, part: "초음파 Trig", to: trig.label },
    ...echoRows(div, { echoColor: C.green, pinColor: C.purple, gndColor: C.black, pinLabel: echo.label, gndLabel: "GND (위 줄)" }),
    { color: C.blue, part: sig.label, to: `${circ.cols.sig}번 줄 → 220Ω 저항 → ${circ.cols.anode}번 줄 LED 긴 다리(+)` },
    { color: C.black, part: `LED 짧은 다리(−) ${circ.cols.cathode}번 줄`, to: "GND (아래 줄)" },
  ];
  const table = connectionTable(below + 18, "이렇게 꽂아요 — Echo 는 저항 셋을 거쳐 보드로", rows, "devkit");
  const used = [vin, gndTop, gndBot, trig, echo, sig];
  return svgDoc("wbuk", T.devkit(div.cols, circ.cols), compose(b.draw(used), [bb.svg, ...circ.svg, ...div.svg, u.svg], wires, [table.svg]), table.bottom);
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit): 점퍼는 평소대로 3.3V — 초음파 VCC 는 점퍼와 상관없는 5V 칸 S, 빨강 V 줄은 쓰지 않는다 ───── */
function expansion() {
  // 브레드보드(실물 30열)는 맨 위, 초음파 센서는 브레드보드와 보드 사이 왼쪽 (핀이 아래로: VCC · Trig 은 보드 위 줄로, Echo · GND 는 브레드보드로)
  const bb = breadboard({ x: 96, y: 8 });
  const div = echoDivider(bb, 10, { order: "echo-first" });
  const uy = bb.y + bb.h + 34;
  const u = ultrasonic(30, uy, { titleAt: { x: 106, y: uy - 12, anchor: "middle" } });
  const pinY = u.pins.VCC.y;
  const b = makeExpansion({ x: 22, y: pinY + 52 });
  // LED: 짧은 다리 17번 줄 · 긴 다리 18번 줄(f 칸), 220Ω 은 18번 줄 ~ 21번 줄(h 칸). 17번 줄 h → 점퍼선 → 16번 줄 h(GND 줄)
  const L = { cathode: div.cols.gnd + 1, anode: div.cols.gnd + 2, sig: div.cols.gnd + 5 };
  [L.cathode, L.anode, L.sig].forEach((col) => bb.tint(col, "bottom"));
  const ledSvg = [resistor(bb.hole(L.anode, "h"), bb.hole(L.sig, "h"), { label: "220Ω" }).svg, led(bb.hole(L.anode, "f"), bb.hole(L.cathode, "f"), "#e03131").svg];
  const t = { VCC: b.power("5V"), Trig: b.gpio(13), Echo: b.gpio(12) };
  const sig = b.gpio(26);
  // GND 줄(10kΩ 하나의 끝) → 가장 가까운 G 핀 (검정 G 줄은 모두 GND). 쓰는 칸(5V · P13 · P12 · P26)은 건너뛴다
  t.GND = b.ground(div.holes.gndBoard, { side: "top", avoid: [t.VCC, t.Trig, t.Echo, sig] });
  const wires = [
    ffWire(u.pins.VCC, t.VCC, C.red, [{ x: u.pins.VCC.x, y: pinY + 44 }, { x: t.VCC.x, y: pinY + 44 }], "orth"),
    ffWire(u.pins.Trig, t.Trig, C.yellow, [{ x: u.pins.Trig.x, y: pinY + 34 }, { x: t.Trig.x, y: pinY + 34 }], "orth"),
    // 보드 G 핀 선이 GND 줄 왼쪽 아래에서 오므로 센서 GND 는 오른쪽으로 비켜 올라간다
    ...sensorToDivider(u, div, { l1: pinY + 10, l2: pinY + 20, gdx: 8 }),
    mfWire(t.Echo, div.holes.pin, C.purple), mfWire(t.GND, div.holes.gndBoard, C.black),
    mfWire(sig, bb.hole(L.sig, "j"), C.blue),
    mmWire(bb.hole(L.cathode, "h"), bb.hole(div.cols.gnd, "h"), C.black, [], "line"),
  ];
  const rows = [
    { color: C.red, part: "초음파 VCC", to: "위 줄 5V 칸 S (점퍼와 상관없이 늘 5V)" }, { color: C.yellow, part: "초음파 Trig", to: `${t.Trig.label} 칸 S` },
    ...echoRows(div, { echoColor: C.green, pinColor: C.purple, gndColor: C.black, pinLabel: `${t.Echo.label} 칸 S`, gndLabel: `위 줄 ${t.GND.label} 핀` }),
    { color: C.blue, part: `${sig.label} 칸 S`, to: `${L.sig}번 줄 → 220Ω 저항 → ${L.anode}번 줄 LED 긴 다리(+)` },
    { color: C.black, part: `LED 짧은 다리(−) ${L.cathode}번 줄`, to: `점퍼선 → ${div.cols.gnd}번 줄 (GND 줄)` },
  ];
  const table = connectionTable(b.bounds.y + b.bounds.h + 12, "이렇게 꽂아요 — Echo 는 저항 셋을 거쳐 보드로", rows, b.legend);
  const used = [t.VCC, t.GND, t.Trig, t.Echo, sig];
  const extra = [table.svg];
  return svgDoc("wbux", T.expansion(div.cols, L, t.GND), compose(b.draw(used), [bb.svg, ...div.svg, ...ledSvg, u.svg], wires, extra), table.bottom);
}

const T = {
  expansion: (d, L, g) => `확장 보드(ESP32 38핀 확장 보드 + DevKit) 초음파 거리 배선도: JUMP 점퍼는 평소대로 3.3V. 초음파 센서 VCC 는 점퍼와 상관없이 늘 5V 인 위 줄 5V 칸 S 핀, Trig 는 P13 칸 S 핀에 F-F 듀폰선으로 바로. Echo → 브레드보드 ${d.echo}번 줄 → 10kΩ 저항 두 개(나란히) → ${d.mid}번 줄 → P12 칸 S 핀, ${d.mid}번 줄 → 10kΩ 저항 하나 → ${d.gnd}번 줄 ← 초음파 GND · 위 줄 ${g.label} 핀(검정 G 핀은 모두 GND). 경고 LED 는 같은 브레드보드에: P26 칸 S 핀 → ${L.sig}번 줄 → 220Ω 저항 → ${L.anode}번 줄 LED 긴 다리(+), 짧은 다리(−) ${L.cathode}번 줄 → 점퍼선 → ${d.gnd}번 줄`,
  plus: (d, L) => `초음파 거리 배선도(ESP32 Plus 확장 보드): 초음파 센서 VCC 는 보드 위쪽 5V, Trig 는 io13 에 F-F 듀폰선으로 바로. Echo 는 브레드보드 ${d.echo}번 줄 → 10kΩ 저항 두 개(나란히) → ${d.mid}번 줄 → io12, ${d.mid}번 줄 → 10kΩ 저항 하나 → ${d.gnd}번 줄 ← 초음파 GND · 보드 GND. 경고 LED 는 보드 위 브레드보드에: io26 → ${L.sig}번 줄 → 220Ω 저항 → ${L.anode}번 줄 LED 긴 다리(+), 짧은 다리(−) ${L.cathode}번 줄 → io26 기둥 맨 아래 G 핀`,
  devkit: (d, L) => `기본 보드(ESP32 DevKit 38핀) 초음파 거리 배선도: 초음파 센서 VCC 는 VIN(5V), Trig 는 D13 에 F-F 듀폰선으로 바로. Echo 는 브레드보드 ${d.echo}번 줄 → 10kΩ 저항 두 개(나란히) → ${d.mid}번 줄 → D12, ${d.mid}번 줄 → 10kΩ 저항 하나 → ${d.gnd}번 줄 ← 초음파 GND · GND(위 줄). 경고 LED 는 보드 위 브레드보드에: D26 → ${L.sig}번 줄 → 220Ω 저항 → ${L.anode}번 줄 LED 긴 다리(+), 짧은 다리(−) ${L.cathode}번 줄 → 아래 줄 GND`,
};

export default {
  "wiring-breadboard.svg": { plus, devkit, expansion },
};
