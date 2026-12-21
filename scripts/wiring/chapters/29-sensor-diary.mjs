// 센서 S26 "센서 일기장" — DHT11 모듈(G V S) S → 13번, 조도 센서 모듈(LM393 · 4핀 VCC GND DO AO) AO → 34번, OLED(I2C SCL 22 · SDA 21).
// 모두 모듈이라 F-F 듀폰선으로 보드에 바로 꽂는다. 조도 센서 모듈 VCC 는 늘 3.3V 쪽(5V 를 주면 AO 가 3.3V 를 넘어 34번에 들어갈 수 있다, 14장과 같음).
// DO · 파란 가변저항은 쓰지 않는다. 어두울수록 AO 값이 커진다.
// Plus: OLED 는 보드 위에서 위 한 줄 SCL · SDA · 5V · GND 로(39장과 같은 꼴), DHT11 은 io13 기둥 G · V · S 에 빈 띠로(15장과 같음),
//   조도 센서 모듈은 보드 아래(핀이 위로): VCC → 아래 줄 3V3, GND → 아래 줄 GND, AO → 아래 줄 io34 (14장과 같음).
// DevKit: 3V3 핀이 하나뿐이라 세 모듈이 + − 줄 띠(3V3 · GND)를 나눠 쓴다. 띠는 맨 위, DHT11 · 조도 센서 모듈은 띠와 보드 사이(핀이 아래로):
//   DHT11 S → D13 곧게, 조도 센서 AO → D34 곧게, V · G 는 모듈 옆으로 돌아 띠로. OLED 는 보드 아래: SDA · SCL · GND 는 아래 줄에 바로,
//   VCC 는 보드 왼쪽 바깥 길로 띠의 + 줄.
// 확장 보드: DHT11 은 위 줄 P13 칸, 조도 센서 모듈은 위 줄 P34 칸 G · V · S 기둥에 F-F 셋씩(보드 위), OLED 는 I2C 헤더(10장과 같은 길).
//   5V 부품이 없어 점퍼는 평소 자리(3.3V) — 조도 센서 모듈 VCC 가 V 줄이라 꼭 3.3V.
import { COLORS as C, compose, connectionTable, ffWire, mfWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, ldrModule, module, oled } from "../parts.mjs";
import { columnRun } from "./33-room-climate.mjs";

/** DHT11 모듈(15장 dht11 과 같은 그림 — 핀 이름이 가리지 않게 그림을 핀 반대쪽에) */
function dht11(x, y, { side = "bottom", pins = ["G", "V", "S"], titleAt } = {}) {
  return module({
    kind: "dht",
    x, y, w: 76, h: 70, color: "#1971c2", pins, side, firstPin: 18, title: "DHT11", titleAt,
    decor: (mx, my, w) => {
      const ry = side === "top" ? my + 24 : my + 6;
      return `<rect x="${mx + 14}" y="${ry}" width="${w - 28}" height="38" rx="4" fill="#e7f5ff" stroke="#74c0fc"/>${[0, 1, 2, 3].map((k) => `<path d="M${mx + 20} ${ry + 8 + k * 8} h${w - 40}" stroke="#74c0fc" stroke-width="2"/>`).join("")}`;
    },
  });
}

/* ───── ESP32 Plus ───── */
function plus() {
  const b = makePlus({ x: 56, y: 200 });
  const top = b.bounds.y, bottom = b.bounds.y + b.bounds.h;
  const parts = [], wires = [], used = [];

  // OLED: 보드 위(핀이 위로). 선은 위로 올라가 왼쪽으로 돌아 위 한 줄 SCL · SDA · 5V · GND 로 내려온다 (39장과 같은 꼴)
  const o = oled(214, 58, { titleAt: { x: 332, y: 112, anchor: "start" } });
  parts.push(o.svg);
  const t = { SCL: b.pin("top:SCL"), SDA: b.pin("top:SDA"), VCC: b.pin("top:5V"), GND: b.pin("top:GND") };
  const level = { GND: o.pins.GND.y - 8, VCC: o.pins.GND.y - 16, SCL: o.pins.GND.y - 24, SDA: o.pins.GND.y - 32 };
  const oc = { GND: C.black, VCC: C.red, SCL: C.purple, SDA: C.blue };
  for (const k of ["GND", "VCC", "SCL", "SDA"]) wires.push(ffWire(o.pins[k], t[k], oc[k], [{ x: o.pins[k].x, y: level[k] }, { x: t[k].x, y: level[k] }], "orth"));
  used.push(t.SCL, t.SDA, t.VCC, t.GND);

  // DHT11: 보드 오른쪽, 핀이 아래로. io13 기둥 S · V · G 에 F-F 로 바로 (15장과 같은 빈 띠 길)
  const t13 = b.triple(13);
  const dht = dht11(508, top + 22, { titleAt: { x: 546, y: top + 8 } });
  parts.push(dht.svg);
  const lane = (k) => b.lane.top + 4 + k * 6;
  const run = (p, pin, color, dx, k) => ffWire(p, pin, color, [{ x: p.x, y: lane(k) }, { x: t13.S.x + dx, y: lane(k) }, { x: t13.S.x + dx, y: pin.y + 4 }], "orth");
  wires.push(run(dht.pins.S, t13.S, C.blue, -4, 2), run(dht.pins.V, t13.V, C.red, 0, 1), run(dht.pins.G, t13.G, C.black, 4, 0));
  used.push(t13.S, t13.V, t13.G);

  // 조도 센서 모듈: 보드 아래, 핀이 위로 (왼→오 VCC GND DO AO). VCC 를 3V3 바로 아래에 (14장과 같음)
  const v33 = b.power("3V3"), gnd = b.power("GND", 1), a34 = { ...b.pin("bot:io34"), label: "io34" };
  const mod = ldrModule(v33.x - 12, bottom + 56, { side: "top", titleAt: { x: v33.x - 24, y: bottom + 120, anchor: "end" } });
  const m = mod.pins;
  parts.push(mod.svg);
  wires.push(ffWire(m.VCC, v33, C.red));
  wires.push(ffWire(m.GND, gnd, C.black, [{ x: m.GND.x, y: bottom + 24 }, { x: gnd.x, y: bottom + 24 }], "orth"));
  wires.push(ffWire(m.AO, a34, C.green, [{ x: m.AO.x, y: bottom + 12 }, { x: a34.x, y: bottom + 12 }], "orth"));
  used.push(v33, gnd, a34);

  const rows = [
    { colors: [C.black, C.red], part: "OLED GND · VCC", to: "위 한 줄 GND · 5V" },
    { colors: [C.purple, C.blue], part: "OLED SCL · SDA", to: "위 한 줄 SCL · SDA" },
    { colors: [C.black, C.red, C.blue], part: "DHT11 G · V · S", to: "io13 기둥 G · V · S" },
    { color: C.green, part: "조도 센서 모듈 AO", to: "아래 줄 io34" },
    { colors: [C.red, C.black], part: "조도 센서 모듈 VCC · GND", to: "아래 줄 3V3 · GND (5V 말고 3V3)" },
  ];
  const table = connectionTable(m.VCC.y + 150 + 26, "이렇게 꽂아요 — 모듈 셋 모두 보드에 바로, DO 핀은 비워 둬요", rows, "plus");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 기본 보드(DevKit 38핀) ───── */
function devkit() {
  // 맨 위 + − 줄 띠(3V3 · GND). 아래 + − 줄 모양: + 가 안쪽(위), − 가 바깥(아래)
  const strip = breadboard({ x: 24, y: 8, railsOnly: true });
  const r = (s, c) => strip.rail("bottom", s, c);
  const plusY = r("+", 1).y, minusY = r("-", 1).y;
  const stripB = Math.max(plusY, minusY) + 10;
  const modY = stripB + 60; // 모듈 판 위 끝
  const b = makeDevkit({ x: 110, y: modY + 150 + 40 });
  const top = b.bounds.y, bot = b.bounds.y + b.bounds.h;
  const parts = [strip.svg], wires = [], used = [];
  /** 아래에서 + 줄 구멍에: x 에서 곧게 올라와(− 줄 구멍 사이) + 줄 높이에서 옆으로 */
  const upToPlus = (x) => [{ x, y: plusY }];

  // DHT11: D13 바로 위(핀이 아래로, 왼→오 G V S). S → D13 곧게, G · V → 모듈 왼쪽으로 돌아 띠의 − · + 줄
  const d13 = b.gpio(13);
  const dy = modY + 80;
  const dht = dht11(d13.x - 58, dy, { titleAt: { x: d13.x - 20, y: dy - 14 } });
  parts.push(dht.svg);
  wires.push(ffWire(dht.pins.S, d13, C.blue, [], "line"));
  const left = dht.pins.G.x - 30;
  const dG = r("-", 3), dV = r("+", 2);
  wires.push(mfWire(dht.pins.G, dG, C.black, [{ x: dht.pins.G.x, y: dht.pins.G.y + 10 }, { x: left, y: dht.pins.G.y + 10 }, { x: left, y: minusY }], "orth"));
  wires.push(mfWire(dht.pins.V, dV, C.red, [{ x: dht.pins.V.x, y: dht.pins.V.y + 18 }, { x: left - 10, y: dht.pins.V.y + 18 }, ...upToPlus(left - 10)], "orth"));
  used.push(d13);

  // 3V3(위 줄 오른쪽 끝) · 위 줄 GND → 띠 (보드 위에서 곧게 올라간다)
  const v33 = b.power("3V3"), gTop = b.power("GND", 0);
  wires.push(mfWire(v33, r("+", 30), C.red, [{ x: v33.x, y: top - 16 }, { x: 622, y: top - 16 }, ...upToPlus(622)], "orth"));
  // 위 줄 GND 는 옆 D12 핀 사이로 비켜 곧게 올라간다 (DHT11 모듈 오른쪽)
  const gx = gTop.x + 11, gHole = r("-", strip.nearestCol(gx, true));
  wires.push(mfWire(gTop, gHole, C.black, [{ x: gTop.x, y: top - 10 }, { x: gx, y: top - 10 }, { x: gx, y: minusY + 12 }, { x: gHole.x, y: minusY + 12 }], "orth"));
  used.push(v33, gTop);

  // 조도 센서 모듈: D34 위(핀이 아래로, 왼→오 AO DO GND VCC). AO → D34 곧게, GND · VCC → 모듈 오른쪽으로 돌아 띠
  const d34 = b.gpio(34);
  const mod = ldrModule(d34.x - 12, modY, { side: "bottom", titleAt: { x: d34.x + 30, y: modY - 12, anchor: "middle" } });
  const m = mod.pins;
  parts.push(mod.svg);
  wires.push(ffWire(m.AO, d34, C.green, [], "line"));
  const right = m.VCC.x + 26;
  wires.push(mfWire(m.GND, r("-", 27), C.black, [{ x: m.GND.x, y: m.GND.y + 10 }, { x: right, y: m.GND.y + 10 }, { x: right, y: minusY }], "orth"));
  wires.push(mfWire(m.VCC, r("+", 29), C.red, [{ x: m.VCC.x, y: m.VCC.y + 18 }, { x: right + 10, y: m.VCC.y + 18 }, ...upToPlus(right + 10)], "orth"));
  used.push(d34);

  // OLED: 보드 아래(핀이 위로). GND → 아래 줄 GND, SDA → D21, SCL → D22 에 바로, VCC → 보드 왼쪽 바깥 길로 띠의 + 줄 1번 칸
  const gBot = b.power("GND", 1), sda = b.gpio(21), scl = b.gpio(22);
  const o = oled(gBot.x - 24, bot + 70, { titleAt: { x: gBot.x + 30, y: bot + 200 } });
  parts.push(o.svg);
  wires.push(ffWire(o.pins.GND, gBot, C.black));
  wires.push(ffWire(o.pins.SDA, sda, C.blue, [{ x: o.pins.SDA.x, y: bot + 30 }, { x: sda.x, y: bot + 30 }], "orth"));
  wires.push(ffWire(o.pins.SCL, scl, C.purple, [{ x: o.pins.SCL.x, y: bot + 40 }, { x: scl.x, y: bot + 40 }], "orth"));
  const p1 = r("+", 1);
  wires.push(mfWire(o.pins.VCC, p1, C.red, [{ x: o.pins.VCC.x, y: bot + 20 }, { x: 14, y: bot + 20 }, { x: 14, y: plusY }], "orth"));
  used.push(gBot, sda, scl);

  const rows = [
    { colors: [C.red, C.black], part: "3V3(위 줄 끝) · 위 줄 GND", to: "맨 위 띠 + 줄 · − 줄" },
    { color: C.blue, part: "DHT11 S", to: "D13 (보드에 바로)" },
    { colors: [C.black, C.red], part: "DHT11 G · V", to: "띠 − 줄 · + 줄" },
    { color: C.green, part: "조도 센서 모듈 AO", to: "D34 (보드에 바로)" },
    { colors: [C.black, C.red], part: "조도 센서 모듈 GND · VCC", to: "띠 − 줄 · + 줄 (3.3V)" },
    { colors: [C.black, C.blue, C.purple], part: "OLED GND · SDA · SCL", to: "아래 줄 GND · D21 · D22" },
    { color: C.red, part: "OLED VCC", to: "보드 왼쪽 바깥으로 돌아 띠 + 줄" },
  ];
  const table = connectionTable(o.pins.GND.y + 150, "이렇게 꽂아요 — 3V3 · GND 는 맨 위 + − 줄 띠로 나눠 써요", rows, "devkit");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit): 점퍼 3.3V ───── */
function expansion() {
  const b = makeExpansion({ x: 22, y: 270, jumper: "3V3" });
  const Y0 = b.bounds.y;
  const parts = [], wires = [], used = [];

  // DHT11: P13 칸 바로 위(핀이 아래로, 왼→오 G V S). V 핀이 기둥 바로 위라 세 선이 엇갈리지 않는다
  const t13 = b.triple(13);
  const my = Y0 - 130;
  const dht = dht11(t13.S.x - 38, my, { titleAt: { x: t13.S.x - 48, y: my + 35, anchor: "end" } });
  parts.push(dht.svg, columnRun(t13, dht.pins, { turnY: Y0 - 14 }));
  used.push(t13.G, t13.V, t13.S);

  // 조도 센서 모듈: P34 칸 오른쪽 위, 핀이 아래로 (왼→오 AO DO GND VCC) → P34 칸 S · G · V (14장과 같은 길)
  const t34 = b.triple(34);
  const mod = ldrModule(548, Y0 - 216, { side: "bottom", titleAt: { x: 538, y: Y0 - 150, anchor: "end" } });
  const m = mod.pins;
  parts.push(mod.svg);
  wires.push(columnRun(t34, { S: m.AO, G: m.GND, V: m.VCC }, { turnY: { S: Y0 - 30, G: Y0 - 20, V: Y0 - 10 }, dx: { S: -7, G: 0, V: 7 }, colors: { S: C.green, G: C.black, V: C.red } }));
  used.push(t34.S, t34.V, t34.G);

  // OLED: I2C 헤더 안쪽 줄. 선은 바깥 줄(UART) 핀 사이 틈으로 올라가 옆에서 꽂는다 (10장과 같은 길)
  const bus = b.i2c(0);
  const o = oled(110, Y0 + 388, { titleAt: { x: 98, y: Y0 + 444, anchor: "end" } });
  parts.push(o.svg);
  const lanes = { GND: Y0 + 362, VCC: Y0 + 354, SDA: Y0 + 338, SCL: Y0 + 346 };
  const oc = { GND: C.black, VCC: C.red, SDA: C.blue, SCL: C.purple };
  for (const k of ["GND", "VCC", "SDA", "SCL"]) {
    const p = bus[k], from = o.pins[k], seam = p.x - 9.9;
    wires.push(ffWire(from, p, oc[k], [{ x: from.x, y: lanes[k] }, { x: seam, y: lanes[k] }, { x: seam, y: p.y }], "orth"));
    used.push(p);
  }

  const rows = [
    { colors: [C.black, C.red, C.blue], part: "DHT11 G · V · S", to: "위 줄 P13 칸 G · V · S" },
    { colors: [C.green, C.black, C.red], part: "조도 센서 모듈 AO · GND · VCC", to: "위 줄 P34 칸 S · G · V" },
    { colors: [C.black, C.red], part: "OLED GND · VCC", to: "I2C 헤더 GND · VCC (점퍼 3.3V)" },
    { colors: [C.blue, C.purple], part: "OLED SDA · SCL", to: "I2C 헤더 D21 · D22" },
  ];
  const table = connectionTable(Y0 + 512, "이렇게 꽂아요 — 모듈 셋 모두 보드에 바로, DO 핀은 비워 둬요", rows, b.legend);
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

const T = {
  plus: "센서 일기장 배선도(ESP32 Plus 확장 보드): OLED 화면 GND · VCC · SCL · SDA 는 보드 위쪽 한 줄 GND · 5V · SCL · SDA 에, DHT11 G · V · S 는 io13 기둥 G · V · S 에 F-F 듀폰선으로 바로. 조도 센서 모듈은 보드 아래(핀이 위로): VCC → 아래 줄 3V3, GND → 아래 줄 GND, AO → 아래 줄 io34 에 F-F 듀폰선으로 바로. DO 핀은 비워 둔다",
  devkit: "기본 보드(ESP32 DevKit 38핀) 센서 일기장 배선도: 맨 위에 + − 줄 띠. 3V3(위 줄 오른쪽 끝) → 띠 + 줄, 위 줄 GND → 띠 − 줄. DHT11 은 D13 위(핀이 아래로): S → D13 에 F-F 듀폰선으로 바로, G · V → 띠 − · + 줄. 조도 센서 모듈은 D34 위(핀이 아래로): AO → D34 에 바로, GND · VCC → 띠 − · + 줄(3.3V). DO 핀은 비워 둔다. OLED 는 보드 아래: GND → 아래 줄 GND, SDA → D21, SCL → D22 에 바로, VCC → 보드 왼쪽 바깥으로 돌아 띠 + 줄",
  expansion: "확장 보드(ESP32 38핀 확장 보드 + DevKit) 센서 일기장 배선도: JUMP 점퍼는 3.3V 쪽(평소 자리). DHT11 G · V · S 는 위 줄 P13 칸 G · V · S 에, 조도 센서 모듈 AO · GND · VCC 는 위 줄 P34 칸 S · G · V 에 F-F 듀폰선으로 바로(DO 핀은 비워 둔다). OLED 화면 GND · VCC · SDA · SCL 은 I2C 헤더의 GND · VCC · D21 · D22 에",
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wsd", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wsdk", T.devkit, r.body, r.height); },
    expansion: () => { const r = expansion(); return svgDoc("wsdx", T.expansion, r.body, r.height); },
  },
};
