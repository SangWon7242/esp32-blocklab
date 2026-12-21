// 피지컬 AI "쾌적한 교실 AI" — DHT11 모듈(S → 13번), 조도 센서 모듈(LM393 · 4핀 VCC GND DO AO, AO → 34번, DO 는 비움),
// 130 모터(팬) 모듈(IN+ 32 · IN− 33, V 는 5V), RGB LED 모듈(R 27 · G 25 · B 26 · − GND, 저항은 모듈 기판에). OLED 없음.
// 조도 센서 모듈 안은 "VCC — 10kΩ — AO — 포토레지스터 — GND" 라 어두울수록 AO 값이 커진다(14장과 같음).
// 모듈 VCC 는 늘 3.3V 쪽에 (5V 를 주면 AO 가 3.3V 를 넘어 34번에 들어갈 수 있다).
//
// Plus: RGB LED 모듈은 보드 위 오른쪽(33장과 같음, − 는 io14 기둥 G), DHT11 은 보드 오른쪽에서 빈 띠를 지나 io13 기둥 G · V · S(15 · 26장과 같음).
//       아래 줄이 3V3 · 5V · GND · VIN · io32 · io33 · io34 차례라 팬은 보드 바로 아래(핀이 위로): G · V → 아래 줄 GND · 5V(GND 바로 왼쪽),
//       IN+ · IN− → io32 · io33. 조도 센서 모듈은 팬 아래: VCC → 아래 줄 3V3(팬 왼쪽으로), AO → io34(팬 오른쪽으로).
//       아래 줄 GND 는 팬이 써서 모듈 GND 는 보드 왼쪽 바깥으로 돌아 위 줄 GND 에. 팬 G · V 두 선, 모듈 VCC · GND 두 선이 한 번씩 엇갈린다.
// DevKit: 위 줄 VIN … D13 GND … D27 D26 D25 D33 D32 … D34 … 3V3 에 모두 위에서. 팬은 맨 위 왼쪽: V → VIN 곧게, G → 보드 왼쪽 바깥으로 돌아
//       아래 + − 줄 띠의 − 줄, IN+ · IN− 는 RGB LED 모듈 위로 지나 D32 · D33 (두 선이 팬 핀 아래에서 한 번 엇갈린다).
//       RGB LED 모듈은 그 아래(− → 위 줄 GND). 보드 아래 + − 줄 띠: 3V3 → 보드 오른쪽 바깥으로 돌아 + 줄, 아래 줄 GND → − 줄.
//       DHT11 · 조도 센서 모듈은 띠 아래(핀이 위로): V · G · VCC · GND 는 띠에, DHT11 S 는 띠와 보드 위를 곧게 지나 D13,
//       모듈 AO 는 보드 오른쪽 바깥으로 올라가 D34.
// 확장 보드(점퍼 3.3V): 모든 칸이 위 줄. DHT11 → P13 칸 G · V · S, 모듈 AO · GND · VCC → P34 칸 S · G · V(V 줄 = 3.3V, 14장과 같음),
//       RGB LED 모듈 → P27 · P25 · P26 칸 S, − → P14 칸 G. 팬 G → 전원 헤더 GND, V → 위 줄 5V 칸 S(늘 5V), IN+ · IN− → P32 · P33 칸 S
//       (팬은 맨 위 왼쪽, IN+ · IN− 는 RGB LED 모듈 위로 지나 P35 쪽에서 내려온다. 두 선이 팬 핀 아래에서 한 번 엇갈린다).
import { COLORS as C, compose, connectionTable, ffWire, mfWire, note, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, ldrModule, module, powerJack } from "../parts.mjs";
import { rgbModuleRows, rgbModuleSet } from "./rgb-module-kit.mjs";
import { columnRun } from "./33-room-climate.mjs";

/** 선 색: 팬 IN+ 노랑 · IN− 초록(7 · 33장과 같음), DHT11 S 파랑, 조도 센서 모듈 AO 보라 */
const W = { inP: C.yellow, inM: C.green, dht: C.blue, ao: C.purple };

/** DHT11 모듈. 그림을 핀 반대쪽에 두어 핀 이름을 가리지 않는다 (15장 dht11 과 같은 꼴). 핀이 위면 실물처럼 왼→오 S V G */
function dht11(x, y, { side = "bottom", pins = side === "top" ? ["S", "V", "G"] : ["G", "V", "S"], titleAt } = {}) {
  return module({
    kind: "dht",
    x, y, w: 76, h: 70, color: "#1971c2", pins, side, firstPin: 18, title: "DHT11", titleAt,
    decor: (mx, my, w) => {
      const ry = side === "top" ? my + 24 : my + 6;
      return `<rect x="${mx + 14}" y="${ry}" width="${w - 28}" height="38" rx="4" fill="#e7f5ff" stroke="#74c0fc"/>${[0, 1, 2, 3].map((k) => `<path d="M${mx + 20} ${ry + 8 + k * 8} h${w - 40}" stroke="#74c0fc" stroke-width="2"/>`).join("")}`;
    },
  });
}

/** 팬(130 모터) 모듈 (핀 G V IN+ IN−, parts.fan 과 같은 판). 핀이 위로 갈 때 날개 그림을 아래로 내려 핀 이름을 가리지 않는다 */
function fanModule(x, y, { side = "bottom", titleAt } = {}) {
  const cyOf = (my) => (side === "top" ? my + 58 : my + 34);
  return module({
    kind: "fan",
    x, y, w: 110, h: 92, color: "#1c7ed6", pins: ["G", "V", "IN+", "IN−"], side, firstPin: 25, title: "팬 모듈", titleAt,
    decor: (mx, my) => {
      const cy = cyOf(my);
      return `<circle cx="${mx + 55}" cy="${cy}" r="24" fill="#e9ecef" stroke="#495057"/>${[0, 120, 240].map((a) => `<ellipse cx="${mx + 55}" cy="${cy - 14}" rx="7" ry="14" fill="#74c0fc" stroke="none" transform="rotate(${a} ${mx + 55} ${cy})"/>`).join("")}<circle cx="${mx + 55}" cy="${cy}" r="5" fill="#495057" stroke="none"/>`;
    },
  });
}

/* ───── ESP32 Plus ───── */
function plus() {
  const b = makePlus({ x: 96, y: 280 });
  const parts = [], wires = [], used = [];

  // RGB LED 모듈: 보드 위 오른쪽, 핀이 아래(왼→오 − B G R). R · G · B → io27 · io25 · io26, − → io14 기둥 G (33장과 같음)
  const t = { R: b.gpio(27), G: b.gpio(25), B: b.gpio(26) };
  const g14 = b.triple(14).G;
  const rgb = rgbModuleSet({ x: 404, y: 30, t, gnd: { pin: g14 } });
  parts.push(rgb.svg);
  wires.push(...rgb.wires);
  used.push(t.R, t.G, t.B, g14);

  // DHT11: 보드 오른쪽, 핀이 아래로 (왼→오 G V S). io13 기둥 S · V · G 에 빈 띠를 지나 바로 (15장과 같음)
  const t13 = b.triple(13);
  const dht = dht11(548, b.bounds.y + 22, { titleAt: { x: 586, y: b.bounds.y + 8 } });
  parts.push(dht.svg);
  const lane = (k) => b.lane.top + 4 + k * 6;
  const run = (p, pin, color, dx, k) => ffWire(p, pin, color, [{ x: p.x, y: lane(k) }, { x: t13.S.x + dx, y: lane(k) }, { x: t13.S.x + dx, y: pin.y + 4 }], "orth");
  wires.push(run(dht.pins.S, t13.S, W.dht, -4, 2), run(dht.pins.V, t13.V, C.red, 0, 1), run(dht.pins.G, t13.G, C.black, 4, 0));
  used.push(t13.S, t13.V, t13.G);

  // 팬: 보드 바로 아래, 핀이 위로 (왼→오 G V IN+ IN−). 아래 줄 GND · 5V(뒤쪽 5V) · io32 · io33
  const ft = { G: b.power("GND", 1), V: b.power("5V", 2), INp: { ...b.pin("bot:io32"), label: "io32" }, INm: { ...b.pin("bot:io33"), label: "io33" } };
  const fy = 640;
  const f = fanModule(317, fy, { side: "top", titleAt: { x: 452, y: fy + 46, anchor: "start" } });
  parts.push(f.svg);
  const fp = f.pins, jog = (p, to, y) => [{ x: p.x, y }, { x: to.x, y }];
  wires.push(
    ffWire(fp.G, ft.G, C.black, jog(fp.G, ft.G, fy - 34), "orth"),
    ffWire(fp.V, ft.V, C.red, jog(fp.V, ft.V, fy - 44), "orth"),
    ffWire(fp["IN+"], ft.INp, W.inP, jog(fp["IN+"], ft.INp, fy - 48), "orth"),
    ffWire(fp["IN−"], ft.INm, W.inM, jog(fp["IN−"], ft.INm, fy - 36), "orth"),
  );
  used.push(ft.G, ft.V, ft.INp, ft.INm);

  // 조도 센서 모듈: 팬 아래, 핀이 위로 (왼→오 VCC GND DO AO). VCC → 3V3(팬 왼쪽으로), AO → io34(팬 오른쪽으로),
  // GND → 보드 왼쪽 바깥으로 돌아 위 줄 GND (아래 줄 GND 는 팬이 쓴다)
  const v33 = b.power("3V3"), gTop = b.power("GND", 0), a34 = { ...b.pin("bot:io34"), label: "io34" };
  const my = fy + 92 + 44;
  const mod = ldrModule(v33.x - 20, my, { side: "top", titleAt: { x: v33.x + 84, y: my + 80, anchor: "start" } });
  parts.push(mod.svg);
  const m = mod.pins, bottomPins = v33.y;
  wires.push(ffWire(m.VCC, v33, C.red, [{ x: m.VCC.x, y: bottomPins + 28 }, { x: v33.x, y: bottomPins + 28 }], "orth"));
  wires.push(ffWire(m.AO, a34, W.ao, [{ x: m.AO.x, y: m.AO.y - 18 }, { x: a34.x, y: m.AO.y - 18 }], "orth"));
  const outX = 20, overY = b.bounds.y + 12;
  wires.push(ffWire(m.GND, gTop, C.black, [{ x: m.GND.x, y: m.GND.y - 14 }, { x: outX, y: m.GND.y - 14 }, { x: outX, y: overY }, { x: gTop.x, y: overY }], "orth"));
  used.push(v33, gTop, a34);

  // 외부 전원 단자 + 배터리 홀더 메모 (7 · 33장과 같음: 모터 전기는 배터리로)
  parts.push(powerJack({ x: b.bounds.x - 10, y: b.bounds.y + 150, w: 24, h: 30 }));
  parts.push(note(470, b.bounds.y + 322, "배터리 홀더(AA 6개)는", "start", 13), note(470, b.bounds.y + 340, "외부 전원 단자에", "start", 13));

  const rows = [
    { colors: [C.black, C.red], part: "팬 G · V", to: "아래 줄 GND · 5V (GND 바로 왼쪽 5V)" },
    { colors: [W.inP, W.inM], part: "팬 IN+ · IN−", to: "아래 줄 io32 · io33" },
    { colors: [C.black, C.red, W.dht], part: "DHT11 G · V · S", to: "io13 기둥 G · V · S" },
    { color: W.ao, part: "조도 센서 모듈 AO", to: "아래 줄 io34 (DO 는 비워 둬요)" },
    { color: C.red, part: "조도 센서 모듈 VCC", to: "아래 줄 3V3 (5V 말고 3V3)" },
    { color: C.black, part: "조도 센서 모듈 GND", to: "위 줄 GND (보드 왼쪽 바깥으로 돌아)" },
    ...rgbModuleRows(t, (p) => p.label, "io14 기둥 G (G 는 모두 GND)"),
  ];
  const table = connectionTable(my + 150 + 30, "이렇게 꽂아요 — 모듈은 모두 보드에 바로 (F-F)", rows, "plus");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 기본 보드(DevKit 38핀) ───── */
function devkit() {
  const parts = [], wires = [], used = [];
  // 팬: 맨 위 왼쪽, 핀이 아래로. V 핀이 VIN 바로 위
  const f = fanModule(79, 40, { titleAt: { x: 134, y: 26 } });
  parts.push(f.svg);
  const fp = f.pins, fpy = fp.G.y;
  // RGB LED 모듈: 팬 선 아래 (모듈 이름이 팬 선에 가리지 않게)
  const MY = fpy + 64;
  const Yd = MY + 158 + 26 + 36 + 30;
  const b = makeDevkit({ x: 110, y: Yd });
  const bot = b.bounds.y + b.bounds.h;

  const vin = b.power("5V"), d32 = b.gpio(32), d33 = b.gpio(33);
  wires.push(ffWire(fp.V, vin, C.red));
  // IN+ · IN− : 팬 핀 아래 가로 길로 RGB LED 모듈 위를 지나 D32 · D33 에 곧게 (IN+ 가 위 길 → 팬 핀 아래에서 한 번 엇갈림)
  wires.push(ffWire(fp["IN+"], d32, W.inP, [{ x: fp["IN+"].x, y: fpy + 14 }, { x: d32.x, y: fpy + 14 }], "orth"));
  wires.push(ffWire(fp["IN−"], d33, W.inM, [{ x: fp["IN−"].x, y: fpy + 26 }, { x: d33.x, y: fpy + 26 }], "orth"));
  used.push(vin, d32, d33);

  // RGB LED 모듈: R · G · B → D27 · D25 · D26, − → 위 줄 GND
  const t = { R: b.gpio(27), G: b.gpio(25), B: b.gpio(26) };
  const gTop = b.power("GND", 0);
  const rgb = rgbModuleSet({ x: 200, y: MY, t, gnd: { pin: gTop } });
  parts.push(rgb.svg);
  wires.push(...rgb.wires);
  used.push(t.R, t.G, t.B, gTop);

  // 보드 아래 + − 줄 띠 (+ 가 위 줄). 띠를 x 85 에 두면 + − 구멍 묶음 사이 틈이 D13 바로 왼쪽(201)에 와 DHT11 S 선이 구멍을 피해 곧게 지난다
  const d13 = b.gpio(13);
  const sx = d13.x - 11; // 아래 줄 D15 · D2 사이, 위 줄 SD2 · 13 사이, 띠 구멍 묶음 사이 틈
  const strip = breadboard({ x: 85, y: bot + 18, railsOnly: true });
  const hole = (s, x) => strip.rail("top", s, strip.nearestCol(x, true));
  parts.push(strip.svg);
  const yP = hole("+", 0).y, yM = hole("-", 0).y, mid = (yP + yM) / 2;
  // 3V3 → 보드 오른쪽 바깥으로 돌아 + 줄 오른쪽 끝 (위에서 꽂는다), 아래 줄 GND → − 줄 (+ 줄 구멍 사이로)
  const v33 = b.power("3V3"), gBot = b.power("GND", 1);
  const R1 = 618, R2 = 632;
  const pEnd = hole("+", 600);
  wires.push(mfWire(v33, pEnd, C.red, [{ x: v33.x, y: Yd - 8 }, { x: R1, y: Yd - 8 }, { x: R1, y: yP - 12 }, { x: pEnd.x, y: yP - 12 }], "orth"));
  const gB = hole("-", gBot.x - 8);
  wires.push(mfWire(gBot, gB, C.black, [{ x: gBot.x, y: mid }, { x: gB.x, y: mid }], "orth"));
  used.push(v33, gBot);

  // 팬 G → 보드 왼쪽 바깥으로 돌아 띠의 − 줄 왼쪽 끝 (아래에서 꽂는다)
  const gEnd = hole("-", 0);
  wires.push(mfWire(fp.G, gEnd, C.black, [{ x: fp.G.x, y: fpy + 8 }, { x: 8, y: fpy + 8 }, { x: 8, y: yM + 14 }, { x: gEnd.x, y: yM + 14 }], "orth"));

  // DHT11: 띠 아래, 핀이 위로 (왼→오 S V G). S → 띠 구멍 사이 틈과 보드 위를 곧게 지나 D13. V · G → 띠 + · − 줄 (구멍 사이로 올라가 옆으로)
  const dhtY = yM + 46;
  const dht = dht11(sx - 14, dhtY, { side: "top", titleAt: { x: sx - 24, y: dhtY + 35, anchor: "end" } });
  parts.push(dht.svg);
  const dp = dht.pins;
  wires.push(ffWire(dp.S, d13, W.dht, [{ x: dp.S.x, y: yM + 14 }, { x: sx, y: yM + 14 }, { x: sx, y: d13.y + 14 }, { x: d13.x, y: d13.y + 14 }], "orth"));
  const pV = hole("+", dp.V.x - 8), pG = hole("-", dp.G.x + 4);
  wires.push(mfWire(dp.V, pV, C.red, [{ x: dp.V.x, y: mid }, { x: pV.x, y: mid }], "orth"));
  wires.push(mfWire(dp.G, pG, C.black, [{ x: dp.G.x, y: yM + 10 }, { x: pG.x, y: yM + 10 }], "orth"));
  used.push(d13);

  // 조도 센서 모듈: 띠 아래 오른쪽, 핀이 위로 (왼→오 VCC GND DO AO). VCC · GND → 띠, AO → 보드 오른쪽 바깥으로 올라가 D34
  const d34 = b.gpio(34);
  const mod = ldrModule(437, dhtY, { side: "top" });
  parts.push(mod.svg);
  const m = mod.pins;
  const mV = hole("+", m.VCC.x - 8), mG = hole("-", m.GND.x + 4);
  wires.push(mfWire(m.VCC, mV, C.red, [{ x: m.VCC.x, y: mid }, { x: mV.x, y: mid }], "orth"));
  wires.push(mfWire(m.GND, mG, C.black, [{ x: m.GND.x, y: yM + 10 }, { x: mG.x, y: yM + 10 }], "orth"));
  wires.push(ffWire(m.AO, d34, W.ao, [{ x: m.AO.x, y: m.AO.y - 12 }, { x: R2, y: m.AO.y - 12 }, { x: R2, y: Yd - 20 }, { x: d34.x, y: Yd - 20 }], "orth"));
  used.push(d34);

  const rows = [
    { color: C.red, part: "팬 V", to: "VIN (보드에 바로)" },
    { colors: [W.inP, W.inM], part: "팬 IN+ · IN−", to: "D32 · D33 (보드에 바로)" },
    { color: C.black, part: "팬 G", to: "보드 왼쪽 바깥으로 돌아 띠 − 줄 (M-F)" },
    ...rgbModuleRows(t, (p) => `${p.label} (보드에 바로)`, "위 줄 GND (보드에 바로)"),
    { colors: [C.red, C.black], part: "3V3 · GND(아래 줄)", to: "띠 + 줄 · − 줄 (3V3 은 보드 오른쪽으로 돌아)" },
    { color: W.dht, part: "DHT11 S", to: "D13 (보드에 바로)" },
    { colors: [C.red, C.black], part: "DHT11 V · G", to: "띠 + 줄 · − 줄" },
    { color: W.ao, part: "조도 센서 모듈 AO", to: "D34 (보드 오른쪽 바깥으로 돌아, DO 는 비워 둬요)" },
    { colors: [C.red, C.black], part: "조도 센서 모듈 VCC · GND", to: "띠 + 줄 · − 줄 (+ 줄은 3V3)" },
  ];
  const table = connectionTable(dhtY + 150 + 36, "이렇게 꽂아요 — 3V3 · GND 는 아래 + − 줄 띠로 나눠 써요", rows, "devkit");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit): 점퍼 3.3V ───── */
function expansion() {
  const Y0 = 470;
  const b = makeExpansion({ x: 22, y: Y0, jumper: "3V3" });
  const parts = [], wires = [], used = [];

  // 조도 센서 모듈: 보드 위 오른쪽, 핀이 아래로 (왼→오 AO DO GND VCC) → P34 칸 S · G · V (14장과 같은 자리)
  const t34 = b.triple(34);
  const mod = ldrModule(548, Y0 - 208, { side: "bottom", titleAt: { x: 590, y: Y0 - 224, anchor: "middle" } });
  parts.push(mod.svg);
  const m = mod.pins;
  wires.push(columnRun(t34, { S: m.AO, G: m.GND, V: m.VCC }, { turnY: { S: Y0 - 30, G: Y0 - 20, V: Y0 - 10 }, dx: { S: -7, G: 0, V: 7 }, colors: { S: W.ao, G: C.black, V: C.red } }));
  used.push(t34.S, t34.V, t34.G);

  // DHT11: P13 칸 바로 위 왼쪽, 핀이 아래로 (왼→오 G V S) → P13 칸 G · V · S
  const t13 = b.triple(13);
  const dht = dht11(t13.S.x - 55, Y0 - 106, { titleAt: { x: t13.S.x - 17, y: Y0 - 120 } });
  parts.push(dht.svg, columnRun(t13, dht.pins, { turnY: Y0 - 12, colors: { G: C.black, V: C.red, S: W.dht } }));
  used.push(t13.S, t13.V, t13.G);

  // RGB LED 모듈: DHT11 위, 핀이 아래(왼→오 − B G R). R · G · B → P27 · P25 · P26 칸 S, − → P14 칸 G (모두 F-F)
  const t = { R: b.gpio(27), G: b.gpio(25), B: b.gpio(26) };
  const g14 = b.triple(14).G;
  const RY = Y0 - 300;
  const rgb = rgbModuleSet({ x: 290, y: RY, t, gnd: { pin: g14 }, laneY: Y0 - 64 });
  parts.push(rgb.svg);
  wires.push(...rgb.wires);
  used.push(t.R, t.G, t.B, g14);

  // 팬: 맨 위 왼쪽, 핀이 아래로. G → 전원 헤더 GND, V → 위 줄 5V 칸 S (늘 5V).
  // IN+ · IN− 는 RGB LED 모듈 위 가로 길 → P35 칸 위에서 내려와 → P32 · P33 칸 S (팬 핀 아래에서 한 번 엇갈림)
  const fy = RY - 30 - 12 - 26 - 92;
  const f = fanModule(165, fy, { titleAt: { x: 153, y: fy + 46, anchor: "end" } });
  parts.push(f.svg);
  const fp = f.pins, fpy = fp.G.y;
  const ft = { G: b.power("GND", 5), V: b.power("5V"), INp: b.gpio(32), INm: b.gpio(33) };
  wires.push(ffWire(fp.G, ft.G, C.black), ffWire(fp.V, ft.V, C.red));
  const xa = 449, xb = 461; // IN− · IN+ 가 내려오는 x (RGB LED 모듈 오른쪽 끝과 P34 칸 선 사이)
  wires.push(ffWire(fp["IN+"], ft.INp, W.inP, [{ x: fp["IN+"].x, y: fpy + 12 }, { x: xb, y: fpy + 12 }, { x: xb, y: Y0 - 14 }, { x: ft.INp.x, y: Y0 - 14 }], "orth"));
  wires.push(ffWire(fp["IN−"], ft.INm, W.inM, [{ x: fp["IN−"].x, y: fpy + 22 }, { x: xa, y: fpy + 22 }, { x: xa, y: Y0 - 26 }, { x: ft.INm.x, y: Y0 - 26 }], "orth"));
  used.push(ft.G, ft.V, ft.INp, ft.INm);

  const rows = [
    { colors: [C.black, C.red], part: "팬 G · V", to: "전원 헤더 GND · 위 줄 5V 칸 S" },
    { colors: [W.inP, W.inM], part: "팬 IN+ · IN−", to: "P32 · P33 칸 S" },
    { colors: [C.black, C.red, W.dht], part: "DHT11 G · V · S", to: "위 줄 P13 칸 G · V · S" },
    { colors: [W.ao, C.black, C.red], part: "조도 센서 모듈 AO · GND · VCC", to: "위 줄 P34 칸 S · G · V (DO 는 비워 둬요)" },
    ...rgbModuleRows(t, (p) => `위 줄 ${p.label} 칸 S`, "위 줄 P14 칸 G 핀 (검정 G 는 모두 GND)"),
  ];
  const table = connectionTable(Y0 + 338 + 12, "이렇게 꽂아요 — 모듈은 모두 보드에 바로 (F-F)", rows, b.legend);
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

const T = {
  plus: "쾌적한 교실 AI 배선도(ESP32 Plus 확장 보드): 모듈은 모두 F-F 듀폰선으로 보드에 바로. RGB LED 모듈은 보드 위 오른쪽, 핀이 보드 쪽(왼→오 − B G R): R → io27, G → io25, B → io26, − → io14 기둥 G 핀. DHT11 은 보드 오른쪽, G · V · S → io13 기둥 G · V · S. 팬(130 모터) 모듈은 보드 아래, G → 아래 줄 GND, V → 아래 줄 5V(GND 바로 왼쪽), IN+ → 아래 줄 io32, IN− → 아래 줄 io33. 배터리 홀더(AA 6개)는 보드 외부 전원 단자에. 조도 센서 모듈은 팬 아래, VCC → 아래 줄 3V3, AO → 아래 줄 io34, GND → 보드 왼쪽 바깥으로 돌아 위 줄 GND. DO 핀은 비워 둔다",
  devkit: "기본 보드(ESP32 DevKit 38핀) 쾌적한 교실 AI 배선도: 팬(130 모터) 모듈은 맨 위 왼쪽, V → VIN, IN+ → D32, IN− → D33 (F-F), G → 보드 왼쪽 바깥으로 돌아 아래 띠 − 줄(M-F). RGB LED 모듈은 보드 위, 핀이 보드 쪽(왼→오 − B G R): R → D27, G → D25, B → D26, − → 위 줄 GND (F-F). 보드 아래에 + − 줄 띠: 3V3 → 보드 오른쪽 바깥으로 돌아 + 줄, 아래 줄 GND → − 줄. DHT11 은 띠 아래, V · G → 띠 + · − 줄, S → D13. 조도 센서 모듈은 띠 아래 오른쪽, VCC · GND → 띠 + · − 줄, AO → 보드 오른쪽 바깥으로 올라가 D34. DO 핀은 비워 둔다",
  expansion: "확장 보드(ESP32 38핀 확장 보드 + DevKit) 쾌적한 교실 AI 배선도: JUMP 점퍼는 3.3V 쪽(평소 자리, V 줄이 3.3V 여야 34번에 안전). 모듈은 모두 F-F 듀폰선으로 보드에 바로. 팬(130 모터) 모듈 G → 전원 헤더 GND, V → 위 줄 5V 칸 S 핀(점퍼와 상관없이 늘 5V), IN+ → P32 칸 S 핀, IN− → P33 칸 S 핀. DHT11 G · V · S → 위 줄 P13 칸 G · V · S. 조도 센서 모듈 AO → 위 줄 P34 칸 S 핀, GND → P34 칸 G 핀, VCC → P34 칸 V 핀, DO 핀은 비워 둔다. RGB LED 모듈 R → P27 칸 S 핀, G → P25 칸 S 핀, B → P26 칸 S 핀, − → 위 줄 P14 칸 G 핀(검정 G 핀은 모두 GND)",
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wca", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wcak", T.devkit, r.body, r.height); },
    expansion: () => { const r = expansion(); return svgDoc("wcax", T.expansion, r.body, r.height); },
  },
};
