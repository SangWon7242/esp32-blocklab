// 피지컬 AI P5 "따라 하는 로봇 팔" — 서보 하나(신호 4, 5V). 18장 서보 배선에서 가변저항을 뺀 것.
// Plus: 서보 플러그는 ANALOG io4 줄에 바로.
// DevKit: 서보는 보드 아래(플러그에 M-F): 주황 → D4, 갈색 → 아래 줄 GND, 빨강 → VIN(5V, 보드 왼쪽 바깥 길).
// 확장 보드: 서보 플러그는 아래 줄 P4 칸에 바로(V 줄을 쓰므로 점퍼 5V).
import { COLORS as C, compose, connectionTable, mfWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { columnServo, makeExpansion } from "../boards/expansion.mjs";
import { servo, servoWithPlug } from "../parts.mjs";

const TITLE = "이렇게 꽂아요 — 서보 플러그를 보드에";

function plus() {
  const b = makePlus({ x: 96, y: 30 });
  const sv = b.triple(4);
  const s = servo(14, sv.G.y - 22, [sv.G, sv.V, sv.S]);
  const rows = [{ colors: [C.brown, C.red, C.orange], part: "서보 플러그", to: "ANALOG io4 줄 G·V·S (갈색 G · 빨강 V · 주황 S)" }];
  const table = connectionTable(b.bounds.y + b.bounds.h + 20, TITLE, rows, "plus");
  const used = [sv.G, sv.V, sv.S];
  return svgDoc("wma", T.plus, compose(b.draw(used), [s.svg], [], [table.svg]), table.bottom);
}

function devkit() {
  const b = makeDevkit({ x: 110, y: 40 });
  const vin = b.power("5V"), gndBot = b.power("GND", 1), d4 = b.gpio(4);
  const under = b.bounds.y + b.bounds.h + 20;
  const s = servoWithPlug(360, under + 30, { plugSide: "left", order: ["S", "V", "G"], titleAt: { x: 394, y: under + 98 } });
  const wires = [
    mfWire(d4, s.pins.S, C.orange, [{ x: d4.x, y: s.pins.S.y }], "orth"),
    mfWire(gndBot, s.pins.G, C.black, [{ x: gndBot.x, y: s.pins.G.y }], "orth"),
    mfWire(vin, s.pins.V, C.red, [{ x: vin.x, y: b.bounds.y - 14 }, { x: 44, y: b.bounds.y - 14 }, { x: 44, y: s.pins.V.y }], "orth"),
  ];
  const rows = [
    { color: C.orange, part: "서보 주황(신호)", to: d4.label },
    { color: C.red, part: "서보 빨강", to: "VIN(5V)" },
    { color: C.black, part: "서보 갈색", to: "GND (아래 줄)" },
  ];
  const table = connectionTable(s.pins.V.y + 70, "이렇게 꽂아요 — 서보 플러그에 M-F 선 세 가닥", rows, "devkit");
  const used = [gndBot, vin, d4];
  return svgDoc("wmak", T.devkit, compose(b.draw(used), [s.svg], wires, [table.svg]), table.bottom);
}

function expansion() {
  const b = makeExpansion({ x: 22, y: 30, jumper: "5V" });
  const sv = b.triple(4);
  const s = columnServo(sv, { gap: 70 });
  const rows = [{ colors: [C.brown, C.red, C.orange], part: "서보 플러그", to: "아래 줄 P4 칸 G · V · S (V 는 점퍼 5V)" }];
  const table = connectionTable(sv.S.y + 70 + 44 + 24, TITLE, rows, b.legend);
  const used = [sv.G, sv.V, sv.S];
  return svgDoc("wmax", T.expansion, compose(b.draw(used), [s.svg], [], [table.svg]), table.bottom);
}

const T = {
  plus: "따라 하는 로봇 팔 배선도(ESP32 Plus 확장 보드): 18장과 같은 서보 배선이에요. 서보 플러그는 ANALOG 묶음 io4 줄에 갈색 G, 빨강 V, 주황 S 가 맞도록 그대로 꽂아요",
  devkit: "기본 보드(ESP32 DevKit 38핀) 따라 하는 로봇 팔 배선도: 18장과 같은 서보 배선이에요. 서보 플러그 주황은 D4, 갈색은 아래 줄 GND, 빨강은 VIN(5V) 에 M-F 듀폰선으로 꽂아요",
  expansion: "확장 보드(ESP32 38핀 확장 보드 + DevKit) 따라 하는 로봇 팔 배선도: 이번 수업은 JUMP 점퍼를 5V 쪽으로. 서보 플러그는 아래 줄 P4 칸에 갈색 G, 빨강 V, 주황 S 가 맞도록 그대로 꽂아요",
};

export default {
  "wiring-servo.svg": { plus, devkit, expansion },
};
