// 피지컬 AI P6 "쓰레기 분류기" — 서보(갈림길, 신호 4, 5V) + RGB LED 모듈(R 27 · G 25 · B 26 · − GND, 5장과 같은 모듈).
// RGB 는 5장처럼 보드 위쪽에 핀이 아래(왼→오 − B G R)를 보게 두고 F-F 선 네 가닥으로 바로, 서보는 55장(18장)과 같은 자리.
// Plus: 서보 플러그는 ANALOG io4 줄에 바로, RGB → io27 · io25 · io26 기둥 S, − → 위 줄 GND.
// DevKit: RGB → 위 줄 D27 · D25 · D26 · GND. 서보는 보드 아래(플러그에 M-F): 주황 → D4, 갈색 → 아래 줄 GND, 빨강 → VIN(5V, 보드 왼쪽 바깥 길).
// 확장 보드(점퍼 5V — 서보 플러그가 P4 칸 V 줄을 쓴다): RGB → 위 줄 P27 · P25 · P26 칸 S, − → 가까운 G 핀. 서보 플러그는 아래 줄 P4 칸에 바로.
import { COLORS as C, compose, connectionTable, mfWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { columnServo, makeExpansion } from "../boards/expansion.mjs";
import { servo, servoWithPlug } from "../parts.mjs";
import { RGBMOD, rgbModuleRows, rgbModuleSet, rgbModuleXFor, RGB_LANE_GAP, RGB_LANE_STEP } from "./rgb-module-kit.mjs";

const MOD_Y = 34;
const BOARD_Y = MOD_Y + RGBMOD.h + RGB_LANE_GAP + RGB_LANE_STEP * 3 + 22;
const TITLE = "이렇게 꽂아요 — RGB LED 모듈은 F-F 선 네 가닥, 서보는 플러그로";

function rgbFor(b, t, gnd) {
  const xs = [t.R.x, t.G.x, t.B.x];
  const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
  return rgbModuleSet({ x: rgbModuleXFor(mid), y: MOD_Y, t, gnd });
}

function plus() {
  const b = makePlus({ x: 96, y: BOARD_Y });
  const t = { R: b.triple(27).S, G: b.triple(25).S, B: b.triple(26).S };
  const gnd = b.power("GND");
  const rgb = rgbFor(b, t, { pin: gnd });
  const sv = b.triple(4);
  const s = servo(14, sv.G.y - 22, [sv.G, sv.V, sv.S]);
  const rows = [
    ...rgbModuleRows(t, (p) => `${p.label.replace(/ S$/, "")} 기둥 S 핀`, "위 줄 GND"),
    { colors: [C.brown, C.red, C.orange], part: "서보 플러그", to: "ANALOG io4 줄 G·V·S (갈색 G · 빨강 V · 주황 S)" },
  ];
  const table = connectionTable(b.bounds.y + b.bounds.h + 20, TITLE, rows, "plus");
  const used = [t.R, t.G, t.B, gnd, sv.G, sv.V, sv.S];
  return svgDoc("wsg", T.plus, compose(b.draw(used), [rgb.svg, s.svg], rgb.wires, [table.svg]), table.bottom);
}

function devkit() {
  const b = makeDevkit({ x: 110, y: BOARD_Y });
  const t = { R: b.gpio(27), G: b.gpio(25), B: b.gpio(26) };
  const gnd = b.power("GND", 0);
  const rgb = rgbFor(b, t, { pin: gnd });
  const vin = b.power("5V"), gndBot = b.power("GND", 1), d4 = b.gpio(4);
  const under = b.bounds.y + b.bounds.h + 20;
  const s = servoWithPlug(360, under + 30, { plugSide: "left", order: ["S", "V", "G"], titleAt: { x: 394, y: under + 98 } });
  const wires = [
    ...rgb.wires,
    mfWire(d4, s.pins.S, C.orange, [{ x: d4.x, y: s.pins.S.y }], "orth"),
    mfWire(gndBot, s.pins.G, C.black, [{ x: gndBot.x, y: s.pins.G.y }], "orth"),
    mfWire(vin, s.pins.V, C.red, [{ x: vin.x, y: b.bounds.y - 10 }, { x: 44, y: b.bounds.y - 10 }, { x: 44, y: s.pins.V.y }], "orth"),
  ];
  const rows = [
    ...rgbModuleRows(t, (p) => p.label, "위 줄 GND"),
    { color: C.orange, part: "서보 주황(신호)", to: d4.label },
    { color: C.red, part: "서보 빨강", to: "VIN(5V, 보드 왼쪽을 돌아서)" },
    { color: C.black, part: "서보 갈색", to: "GND (아래 줄)" },
  ];
  const table = connectionTable(s.pins.V.y + 70, "이렇게 꽂아요 — RGB LED 모듈은 F-F 선, 서보 플러그에는 M-F 선", rows, "devkit");
  const used = [t.R, t.G, t.B, gnd, gndBot, vin, d4];
  return svgDoc("wsgk", T.devkit, compose(b.draw(used), [rgb.svg, s.svg], wires, [table.svg]), table.bottom);
}

function expansion() {
  const b = makeExpansion({ x: 22, y: BOARD_Y, jumper: "5V" });
  const t = { R: b.gpio(27), G: b.gpio(25), B: b.gpio(26) };
  const used = [t.R, t.G, t.B];
  const xs = [t.R.x, t.G.x, t.B.x];
  const modX = rgbModuleXFor((Math.min(...xs) + Math.max(...xs)) / 2);
  const gnd = b.ground({ x: modX + 10, y: t.R.y }, { side: "top", avoid: used });
  used.push(gnd);
  const rgb = rgbModuleSet({ x: modX, y: MOD_Y, t, gnd: { pin: gnd } });
  const sv = b.triple(4);
  const s = columnServo(sv, { gap: 70 });
  used.push(sv.G, sv.V, sv.S);
  const rows = [
    ...rgbModuleRows(t, (p) => `위 줄 ${p.label.replace(/ S$/, "")} 칸 S 핀`, `위 줄 ${gnd.label} 핀 (검정 G 는 모두 GND)`),
    { colors: [C.brown, C.red, C.orange], part: "서보 플러그", to: "아래 줄 P4 칸 G · V · S (V 는 점퍼 5V)" },
  ];
  const table = connectionTable(sv.S.y + 70 + 44 + 24, TITLE, rows, b.legend);
  return svgDoc("wsgx", T.expansion(gnd.label), compose(b.draw(used), [rgb.svg, s.svg], rgb.wires, [table.svg]), table.bottom);
}

const T = {
  plus: "쓰레기 분류기 배선도(ESP32 Plus 확장 보드): RGB LED 모듈은 보드 위쪽, 핀이 보드 쪽(왼→오 − B G R). 모듈 R → io27 기둥 S, G → io25 기둥 S, B → io26 기둥 S, − → 위 줄 GND 에 F-F 듀폰선으로 바로. 갈림길 서보 플러그는 ANALOG 묶음 io4 줄에 갈색 G, 빨강 V, 주황 S 가 맞도록 그대로",
  devkit: "기본 보드(ESP32 DevKit 38핀) 쓰레기 분류기 배선도: RGB LED 모듈은 보드 위쪽, 핀이 보드 쪽(왼→오 − B G R). 모듈 R → D27, G → D25, B → D26, − → 위 줄 GND 에 F-F 듀폰선으로. 갈림길 서보는 보드 아래, 플러그 주황 → D4, 갈색 → 아래 줄 GND, 빨강 → VIN(5V) 에 M-F 듀폰선으로",
  expansion: (g) => `확장 보드(ESP32 38핀 확장 보드 + DevKit) 쓰레기 분류기 배선도: 이번 수업은 JUMP 점퍼를 5V 쪽으로. RGB LED 모듈은 보드 위쪽, 핀이 보드 쪽(왼→오 − B G R). 모듈 R → 위 줄 P27 칸 S 핀, G → P25 칸 S 핀, B → P26 칸 S 핀, − → 위 줄 ${g} 핀(검정 G 핀은 모두 GND). 갈림길 서보 플러그는 아래 줄 P4 칸에 갈색 G, 빨강 V, 주황 S 가 맞도록 그대로`,
};

export default {
  "wiring-gate.svg": { plus, devkit, expansion },
};
