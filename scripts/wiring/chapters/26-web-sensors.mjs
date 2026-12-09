// 센서 S23 "폰에서 보는 센서 값" — DHT11 모듈(G V S) S → 13번, 조도 센서 모듈(LM393 · 4핀 VCC GND DO AO) AO → 34번.
// 조도 센서 모듈 안에 "VCC — 10kΩ — AO — 포토레지스터 — GND" 가 들어 있어 어두울수록 AO 값이 커진다 (WiFi 를 켜도 읽히는 ADC1 핀 34번).
// DO · 파란 가변저항은 쓰지 않는다. 모듈 VCC 는 늘 3.3V 쪽에 (5V 를 주면 AO 가 3.3V 를 넘어 34번에 들어갈 수 있다).
// Plus: DHT11 은 F-F 3가닥으로 io13 기둥 S · V · G 에 바로 (세 선은 기둥 아래 빈 띠를 지나 보드 오른쪽 모듈로).
//       조도 센서 모듈은 보드 아래(핀이 위로): VCC · GND · AO → 아래 줄 3V3 · GND · io34 에 F-F 로 바로 (14장과 같은 꼴). 브레드보드 없음.
// DevKit: 3V3 핀이 하나라 DHT11 과 모듈이 보드 위 + − 줄 띠를 나눠 쓴다(3V3 → + 줄, 위 줄 GND → − 줄).
//       DHT11 은 띠 왼쪽 위(V · G 는 띠 왼쪽 끝으로, S 는 띠의 구멍 사이를 지나 D13 에 곧게), 모듈은 띠 오른쪽 위(AO 는 띠를 지나 D34 에 곧게,
//       GND 는 + 줄의 빈 칸(18번 칸)을 지나 − 줄, VCC → + 줄). 3V3 은 띠 오른쪽 바깥으로 올라가 + 줄 오른쪽 끝에.
// 확장 보드: DHT11 은 P13 칸 G · V · S, 모듈 AO · GND · VCC 는 P34 칸 S · G · V 에 F-F 로 바로 (V 줄은 JUMP 점퍼를 따르므로 점퍼는 3.3V 쪽).
import { COLORS as C, compose, connectionTable, ffWire, mfWire, svgDoc, wire } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, ldrModule, module } from "../parts.mjs";
import { columnRun } from "./33-room-climate.mjs";

/** DHT11 모듈 (핀 G V S, 아래쪽). 핀 이름이 가리지 않게 그림을 위쪽에 둔다 */
const dht11 = (x, y, titleAt) =>
  module({
    kind: "dht",
    x, y, w: 76, h: 70, color: "#1971c2", pins: ["G", "V", "S"], side: "bottom", firstPin: 18, title: "DHT11", titleAt,
    decor: (mx, my, w) => `<rect x="${mx + 14}" y="${my + 6}" width="${w - 28}" height="38" rx="4" fill="#e7f5ff" stroke="#74c0fc"/>${[0, 1, 2, 3].map((k) => `<path d="M${mx + 20} ${my + 14 + k * 8} h${w - 40}" stroke="#74c0fc" stroke-width="2"/>`).join("")}`,
  });

/**
 * 확장 보드 S · V · G 기둥 한 칸에 DHT11 선을 꽂는 길: from 에서 세로로 lane 까지, 가로로 x 까지, 다시 세로로 핀에.
 * G → V → S 차례로 그리면 바깥 핀(S)의 선 머리가 안쪽 핀으로 가는 선을 덮어, 세 선이 기둥에 묶여 꽂힌 모습이 된다.
 */
const dhtRun = (from, pin, color, { lane, x }) => wire(from, pin, color, { via: [{ x: from.x, y: lane }, { x, y: lane }, { x, y: pin.y }], style: "orth", ends: ["f", "f"] });

/* ───── ESP32 Plus ───── */
function plus() {
  const b = makePlus({ x: 96, y: 30 });
  const parts = [], wires = [], used = [];

  // DHT11: 보드 오른쪽, 핀이 아래로. io13 기둥 S · V · G 에 F-F 로 바로
  const t = b.triple(13);
  const dht = dht11(548, b.bounds.y + 22, { x: 586, y: b.bounds.y + 8 });
  const lane = (k) => b.lane.top + 4 + k * 6;
  const run = (p, pin, color, dx, k) => ffWire(p, pin, color, [{ x: p.x, y: lane(k) }, { x: t.S.x + dx, y: lane(k) }, { x: t.S.x + dx, y: pin.y + 4 }], "orth");
  wires.push(run(dht.pins.S, t.S, C.blue, -4, 2), run(dht.pins.V, t.V, C.red, 0, 1), run(dht.pins.G, t.G, C.black, 4, 0));
  used.push(t.S, t.V, t.G);

  // 조도 센서 모듈: 보드 아래, 핀이 위로 (왼→오 VCC GND DO AO). VCC 를 3V3 바로 아래에 (14장과 같은 꼴)
  const v33 = b.power("3V3"), gnd = b.power("GND", 1), a34 = { ...b.pin("bot:io34"), label: "io34" };
  const bottom = b.bounds.y + b.bounds.h;
  const mod = ldrModule(v33.x - 12, bottom + 56, { side: "top", titleAt: { x: v33.x - 24, y: bottom + 120, anchor: "end" } });
  const m = mod.pins;
  wires.push(ffWire(m.VCC, v33, C.red));
  wires.push(ffWire(m.GND, gnd, C.black, [{ x: m.GND.x, y: bottom + 24 }, { x: gnd.x, y: bottom + 24 }], "orth"));
  wires.push(ffWire(m.AO, a34, C.green, [{ x: m.AO.x, y: bottom + 12 }, { x: a34.x, y: bottom + 12 }], "orth"));
  used.push(v33, gnd, a34);

  parts.push(dht.svg, mod.svg);
  const rows = [
    { colors: [C.black, C.red, C.blue], part: "DHT11 G · V · S", to: "io13 기둥 G · V · S" },
    { color: C.green, part: "조도 센서 모듈 AO", to: "34번(아래 줄 io34)" },
    { colors: [C.red, C.black], part: "조도 센서 모듈 VCC · GND", to: "아래 줄 3V3 · GND (5V 말고 3V3)" },
  ];
  const table = connectionTable(m.VCC.y + 12 + 150 + 16, "이렇게 꽂아요 — 두 센서 모두 보드에 바로, DO 핀은 비워 둬요", rows, "plus");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 기본 보드(DevKit 38핀) ─────
 * 3V3 핀이 하나라 DHT11 V 와 모듈 VCC 가 + − 줄 띠를 나눠 쓴다. 띠는 보드 위, 두 센서는 띠 위.
 * 띠 구멍은 x0 + 16k: x0 = 204 로 두면 D13(212) 과 D34(432) 위를 지나는 선이 구멍 사이로 지나간다.
 */
function devkit() {
  const b = makeDevkit({ x: 110, y: 284 });
  const wires = [], used = [];
  const d13 = b.gpio(13), gTop = b.power("GND", 0), a34 = b.gpio(34), v33 = b.power("3V3");
  const strip = breadboard({ x: 176, y: 212, cols: 20, railsOnly: true });
  const R = (s, c) => strip.rail("top", s, c);

  // + − 줄 띠 ← 3V3 · GND: 3V3 은 띠 오른쪽 바깥으로 올라가 + 줄 오른쪽 끝(20번 칸)에 위에서, 위 줄 GND 는 바로 위 − 줄 3번 칸
  const top = b.bounds.y, pEnd = R("+", 20), lane = strip.y - 10;
  wires.push(mfWire(v33, pEnd, C.red, [{ x: v33.x, y: top - 10 }, { x: pEnd.x + 44, y: top - 10 }, { x: pEnd.x + 44, y: lane }, { x: pEnd.x, y: lane }], "orth"));
  wires.push(mfWire(gTop, R("-", 3), C.black));
  used.push(v33, gTop);

  // DHT11: 띠 왼쪽 위, 핀이 아래로 (G V S). S 는 D13 에 곧게, V · G 는 띠 왼쪽 끝 + − 줄 첫 칸으로
  const dht = dht11(d13.x - 58, 110, { x: d13.x - 20, y: 96 });
  const dp = dht.pins;
  wires.push(ffWire(dp.S, d13, C.blue));
  wires.push(mfWire(dp.V, R("+", 1), C.red, [{ x: dp.V.x, y: R("+", 1).y }], "orth"));
  wires.push(mfWire(dp.G, R("-", 1), C.black, [{ x: dp.G.x, y: R("-", 1).y }], "orth"));
  used.push(d13);

  // 조도 센서 모듈: 띠 오른쪽 위, 핀이 아래로 (왼→오 AO DO GND VCC). AO 는 D34 로 곧게,
  // GND 는 + 줄 빈 칸(18번)을 지나 − 줄 19번 칸, VCC → + 줄 19번 칸
  const mod = ldrModule(a34.x - 8, 30, { side: "bottom" });
  const m = mod.pins, mg = R("-", 19);
  wires.push(ffWire(m.AO, a34, C.green));
  wires.push(mfWire(m.GND, mg, C.black, [{ x: R("+", 18).x, y: m.GND.y + 8 }, { x: R("+", 18).x, y: mg.y }], "orth"));
  wires.push(mfWire(m.VCC, R("+", 19), C.red));
  used.push(a34);

  const rows = [
    { colors: [C.red, C.black], part: "3V3 · 위 줄 GND", to: "+ 줄 · − 줄 (보드 위 띠)" },
    { color: C.blue, part: "DHT11 S", to: "D13 (보드에 바로)" },
    { colors: [C.red, C.black], part: "DHT11 V · G", to: "+ 줄 · − 줄" },
    { color: C.green, part: "조도 센서 모듈 AO", to: "D34 (보드에 바로)" },
    { colors: [C.red, C.black], part: "조도 센서 모듈 VCC · GND", to: "+ 줄 · − 줄 (+ 줄은 3V3)" },
  ];
  const table = connectionTable(b.bounds.y + b.bounds.h + 16, "이렇게 꽂아요 — 3V3 · GND 는 + − 줄로 나눠 써요, DO 핀은 비워 둬요", rows, "devkit");
  return { body: compose(b.draw(used), [strip.svg, dht.svg, mod.svg], wires, [table.svg]), height: table.bottom };
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit): 점퍼 3.3V (DHT11 과 모듈이 P13 · P34 칸 V 줄을 쓴다) ─────
 * 브레드보드는 없다. DHT11 은 P13 칸 위, 조도 센서 모듈은 P34 칸 오른쪽 위에서 각각 한 칸의 S · V · G 에 F-F 세 가닥.
 */
function expansion() {
  const b = makeExpansion({ x: 22, y: 210, jumper: "3V3" });
  const wires = [], used = [];
  const top = b.bounds.y;

  // DHT11: P13 칸 위, 핀이 아래로 (G V S). 왼쪽 핀(G)일수록 높은 길로 꺾어 P13 칸으로
  const t = b.triple(13);
  const dht = dht11(t.S.x - 2, top - 128, { x: t.S.x - 12, y: top - 110, anchor: "end" });
  wires.push(
    dhtRun(dht.pins.G, t.G, C.black, { lane: top - 24, x: t.G.x - 4 }),
    dhtRun(dht.pins.V, t.V, C.red, { lane: top - 16, x: t.V.x }),
    dhtRun(dht.pins.S, t.S, C.blue, { lane: top - 8, x: t.S.x + 4 }),
  );
  used.push(t.S, t.V, t.G);

  // 조도 센서 모듈: P34 칸 오른쪽 위, 핀이 아래로 (왼→오 AO DO GND VCC) → P34 칸 S · G · V (14장과 같은 꼴)
  const t34 = b.triple(34);
  const mod = ldrModule(t34.S.x + 30, 30, { side: "bottom", titleAt: { x: t34.S.x + 72, y: 16, anchor: "middle" } });
  const m = mod.pins, edge = Math.min(t34.S.y, t34.G.y) - 11;
  wires.push(columnRun(t34, { S: m.AO, G: m.GND, V: m.VCC }, { turnY: { S: edge - 34, G: edge - 24, V: edge - 14 }, dx: { S: -7, G: 0, V: 7 }, colors: { S: C.green, G: C.black, V: C.red } }));
  used.push(t34.S, t34.V, t34.G);

  const rows = [
    { colors: [C.black, C.red, C.blue], part: "DHT11 G · V · S", to: "위 줄 P13 칸 G · V · S" },
    { colors: [C.green, C.black, C.red], part: "조도 센서 모듈 AO · GND · VCC", to: "위 줄 P34 칸 S · G · V" },
  ];
  const table = connectionTable(b.bounds.y + b.bounds.h + 12, "이렇게 꽂아요 — 두 센서 모두 보드에 바로, DO 핀은 비워 둬요", rows, b.legend);
  const title = `확장 보드(ESP32 38핀 확장 보드 + DevKit) 폰에서 보는 센서 값 배선도: 브레드보드 없이 두 센서를 F-F 듀폰선으로 보드에 바로. DHT11 모듈의 G · V · S → 위 줄 P13 칸 G · V · S 핀. 조도 센서 모듈(보드 위 오른쪽) AO → 위 줄 P34 칸 S 핀, GND → P34 칸 G 핀, VCC → P34 칸 V 핀. DO 핀은 비워 둔다. JUMP 점퍼는 3.3V 쪽(V 줄이 3.3V 여야 34번에 안전)`;
  return svgDoc("wwsx", title, compose(b.draw(used), [dht.svg, mod.svg], wires, [table.svg]), table.bottom);
}

const T = {
  plus: "폰에서 보는 센서 값 배선도(ESP32 Plus 확장 보드): 브레드보드 없이 두 센서를 F-F 듀폰선으로 보드에 바로. DHT11 모듈의 G · V · S → 보드 위쪽 io13 기둥의 G · V · S. 조도 센서 모듈은 보드 아래: VCC → 아래 줄 3V3, GND → 아래 줄 GND, AO → 아래 줄 io34. DO 핀은 비워 둔다",
  devkit: "기본 보드(ESP32 DevKit 38핀) 폰에서 보는 센서 값 배선도: 보드 위에 + − 줄 띠. 3V3 → 띠 오른쪽 바깥으로 올라가 + 줄, 위 줄 GND → − 줄. DHT11 모듈 S → D13 에 바로, V → + 줄, G → − 줄. 조도 센서 모듈 AO → D34 에 바로, VCC → + 줄, GND → − 줄. DO 핀은 비워 둔다",
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wws", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wwsk", T.devkit, r.body, r.height); },
    expansion,
  },
};
