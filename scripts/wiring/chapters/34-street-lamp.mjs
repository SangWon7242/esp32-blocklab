// 융합 F7 "밝기 단계 가로등" — 조도 센서 모듈(LM393 · 4핀 VCC GND DO AO) AO → 36번, LED(26번, PWM) + 220Ω, OLED(I2C 22 · 21).
// 모듈 안에 "VCC — 10kΩ — AO — 포토레지스터 — GND" 가 들어 있어 어두울수록 AO 값이 커진다
// (코드 기준: 가렸을 때 3500, 비췄을 때 500 — 14장과 같다). DO · 파란 가변저항은 쓰지 않는다.
// 모듈 VCC 는 늘 3.3V 쪽에 (5V 를 주면 AO 가 3.3V 를 넘어 36번에 들어갈 수 있다). 모듈은 보드 핀에 F-F 듀폰선 세 가닥으로 바로,
// 브레드보드에는 LED 와 220Ω 만 (+ − 줄 없음). 모듈 자리는 14장과 같고 AO 선만 34번 대신 36번으로 간다.
// Plus: 3V3 · GND · io36 은 아래 줄 → 모듈은 보드 아래(핀이 위로, 14장과 같은 자리). LED 는 io26 기둥 S · G → 브레드보드는 보드 위.
//   OLED 는 보드 오른쪽, I2C 묶음에 바로(10장과 같은 꼴).
// DevKit: VP(36) · D26 · 3V3 은 위 줄 → 모듈 · 브레드보드 모두 보드 위(브레드보드는 왼쪽, 모듈은 그 오른쪽 끝).
//   위 줄 GND 는 LED, 아래 줄 가운데 GND 는 OLED 가 써서 모듈 GND 는 보드 오른쪽 바깥으로 돌아 아래 줄 오른쪽 끝 GND.
//   모듈 핀 차례(AO DO GND VCC)와 VP · 3V3 자리 때문에 GND 선이 VCC 선과 한 번 겹친다(14장과 같다).
//   OLED 는 보드 아래, SDA · SCL 은 아래 줄 D21 · D22, VCC 는 보드 바깥 길로 VIN.
// 확장 보드: 모듈 AO · GND · VCC → SVP(36) 칸 S · G · V (3핀 센서처럼 한 칸에). V 줄은 JUMP 점퍼를 따르므로 점퍼는 3.3V 쪽 그대로.
//   LED 는 P26 칸 S → 브레드보드, 짧은 다리 줄 → 가까운 G 핀. OLED 는 I2C 헤더(10장과 같은 길, VCC 도 점퍼를 따라 3.3V — OLED 는 3.3V 로 된다).
import { COLORS as C, compose, connectionTable, ffWire, mfWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, ldrModule, led, oled, resistor } from "../parts.mjs";
import { columnRun } from "./33-room-climate.mjs";

/** 브레드보드 아래 칸(f~j) 띠에 LED: sig 줄 → 220Ω(h) → an 줄 긴 다리 · ca 줄 짧은 다리(f). 반환 svg 와 꽂을 구멍 (14장과 같음) */
function ledStrip(bb, sig, an, ca) {
  [sig, an, ca].forEach((x) => bb.tint(x, "bottom"));
  return {
    svg: [resistor(bb.hole(sig, "h"), bb.hole(an, "h"), { label: "220Ω" }).svg, led(bb.hole(an, "f"), bb.hole(ca, "f"), "#e03131").svg],
    sigHole: bb.hole(sig, "j"), caHole: bb.hole(ca, "j"),
  };
}
const colAt = (bb, px) => Math.round((px - (bb.x + 28)) / 16) + 1;

/* ───── ESP32 Plus ───── */
function plus() {
  const bb = breadboard({ x: 96, y: 30, cols: 27, half: "bottom" });
  const b = makePlus({ x: 96, y: bb.y + bb.h + 24 });
  const wires = [], used = [];
  // LED: io26 기둥 S → 바로 위 줄, 짧은 다리 줄 → 같은 기둥 G (오른쪽으로 비켜 올라감, 14장과 같음)
  const t26 = b.triple(26);
  const k = colAt(bb, t26.S.x), L = ledStrip(bb, k, k + 4, k + 5);
  wires.push(mfWire(t26.S, L.sigHole, C.yellow));
  const gx = t26.G.x + 13, gy = bb.y + bb.h + 10;
  wires.push(mfWire(t26.G, L.caHole, C.black, [{ x: gx, y: t26.G.y }, { x: gx, y: gy }, { x: L.caHole.x, y: gy }], "orth"));
  used.push(t26.S, t26.G);

  // 조도 센서 모듈: 보드 아래, 핀이 위로 (왼→오 VCC GND DO AO). VCC 를 3V3 바로 아래에 (14장과 같은 자리), AO 만 io36 으로
  const v33 = b.power("3V3"), gnd = b.power("GND", 1), a36 = { ...b.pin("bot:io36"), label: "io36" };
  const bottom = b.bounds.y + b.bounds.h;
  const mod = ldrModule(v33.x - 12, bottom + 56, { side: "top", titleAt: { x: v33.x - 24, y: bottom + 120, anchor: "end" } });
  const m = mod.pins;
  wires.push(ffWire(m.VCC, v33, C.red));
  wires.push(ffWire(m.GND, gnd, C.black, [{ x: m.GND.x, y: bottom + 24 }, { x: gnd.x, y: bottom + 24 }], "orth"));
  wires.push(ffWire(m.AO, a36, C.green, [{ x: m.AO.x, y: bottom + 12 }, { x: a36.x, y: bottom + 12 }], "orth"));
  used.push(v33, gnd, a36);

  // OLED: 보드 오른쪽 → 빈 띠 → I2C 묶음 첫 줄 (10장과 같은 꼴)
  const o = oled(528, b.lane.bottom + 18, { titleAt: { x: 582, y: b.lane.bottom + 148 } });
  const bus = b.i2c(0);
  const lane = { GND: b.lane.top + 3, VCC: b.lane.top + 8, SDA: b.lane.top + 13, SCL: b.lane.top + 18 };
  const via = (key) => [{ x: o.pins[key].x, y: lane[key] }, { x: bus[key].x, y: lane[key] }];
  wires.push(ffWire(o.pins.GND, bus.GND, C.black, via("GND"), "orth"), ffWire(o.pins.VCC, bus.VCC, C.red, via("VCC"), "orth"), ffWire(o.pins.SDA, bus.SDA, C.blue, via("SDA"), "orth"), ffWire(o.pins.SCL, bus.SCL, C.purple, via("SCL"), "orth"));
  used.push(bus.GND, bus.VCC, bus.SDA, bus.SCL);

  const rows = [
    { color: C.green, part: "조도 센서 모듈 AO", to: "36번(아래 줄 io36)" },
    { colors: [C.red, C.black], part: "조도 센서 모듈 VCC · GND", to: "아래 줄 3V3 · GND (5V 말고 3V3)" },
    { color: C.yellow, part: "io26 기둥 S", to: `${k}번 줄 → 220Ω → ${k + 4}번 줄 LED 긴 다리` },
    { color: C.black, part: `LED 짧은 다리 ${k + 5}번 줄`, to: "io26 기둥 G" },
    { colors: [C.black, C.red], part: "OLED GND · VCC", to: "I2C GND · 5V (보드에 바로)" },
    { colors: [C.blue, C.purple], part: "OLED SDA · SCL", to: "I2C SDA · SCL (보드에 바로)" },
  ];
  const table = connectionTable(m.VCC.y + 12 + 150 + 16, "이렇게 꽂아요 — 모듈은 보드에 바로, DO 핀은 비워 둬요", rows, "plus");
  return { body: compose(b.draw(used), [bb.svg, ...L.svg, mod.svg, o.svg], wires, [table.svg]), height: table.bottom, k };
}

/* ───── 기본 보드(DevKit 38핀) ───── */
function devkit() {
  // 400칸 브레드보드는 보드 위 왼쪽, 조도 센서 모듈은 그 오른쪽(보드 위 오른쪽 끝)
  const bb = breadboard({ x: 8, y: 8, cols: 30 });
  const b = makeDevkit({ x: 110, y: bb.y + bb.h + 48 });
  const wires = [], used = [], marks = [];
  const top = b.bounds.y, bot = b.bounds.y + b.bounds.h;
  const v33 = b.power("3V3"), gTop = b.power("GND", 0), vp = b.gpio(36), p26 = b.gpio(26);

  // LED: D26 → 바로 위 줄, 짧은 다리 줄 → 위 줄 GND (14장과 같음)
  const k = colAt(bb, p26.x), L = ledStrip(bb, k, k - 4, k - 5);
  wires.push(mfWire(p26, L.sigHole, C.yellow));
  wires.push(mfWire(gTop, L.caHole, C.black, [{ x: gTop.x, y: gTop.y - 28 }, { x: L.caHole.x, y: gTop.y - 28 }], "orth"));
  used.push(p26, gTop);

  // 조도 센서 모듈: 브레드보드 오른쪽(보드 위 오른쪽 끝), 핀이 아래로 (왼→오 AO DO GND VCC). AO 는 왼쪽으로 꺾어 VP(36) 위에서 내려간다
  const mod = ldrModule(bb.x + bb.w + 12, top - 52 - 162, { side: "bottom" });
  const m = mod.pins, R = b.bounds.x + b.bounds.w + 22;
  wires.push(ffWire(m.AO, vp, C.green, [{ x: m.AO.x, y: top - 34 }, { x: vp.x, y: top - 34 }], "orth"));
  wires.push(ffWire(m.VCC, v33, C.red, [{ x: m.VCC.x, y: top - 22 }, { x: v33.x, y: top - 22 }], "orth"));
  // GND: 보드 오른쪽 바깥으로 돌아 아래 줄 오른쪽 끝 GND (3V3 바로 아래). 아래 줄 가운데 GND 는 OLED 가 쓴다
  // (아래 줄 GND 두 개는 이름이 같아 pin("bot:GND") 은 가운데 것을 준다 → 오른쪽 끝은 D23 옆 자리로 만들고 노란 테두리를 따로 그린다)
  const gEnd = { ...b.pin("bot:GND"), x: b.pin("bot:D23").x + 22, label: "GND" };
  const below = bot + 14;
  wires.push(ffWire(m.GND, gEnd, C.black, [{ x: m.GND.x, y: top - 10 }, { x: R, y: top - 10 }, { x: R, y: below }, { x: gEnd.x, y: below }], "orth"));
  marks.push(`<rect x="${gEnd.x - 10}" y="${gEnd.y - 10}" width="20" height="20" rx="4" fill="none" stroke="#ffd43b" stroke-width="3"/>`);
  used.push(vp, v33, gEnd);

  // OLED: 보드 아래(핀이 위로). SDA → D21 · SCL → D22(아래 줄), GND → 아래 줄 가운데 GND, VCC → VIN(보드 왼쪽 바깥 길)
  const o = oled(330, bot + 76, { titleAt: { x: 384, y: bot + 206 } });
  const sda = b.gpio(21), scl = b.gpio(22), gBot = b.power("GND", 1), vin = b.power("5V");
  wires.push(ffWire(o.pins.SDA, sda, C.blue, [{ x: o.pins.SDA.x, y: bot + 50 }, { x: sda.x, y: bot + 50 }], "orth"));
  wires.push(ffWire(o.pins.SCL, scl, C.purple, [{ x: o.pins.SCL.x, y: bot + 42 }, { x: scl.x, y: bot + 42 }], "orth"));
  wires.push(ffWire(o.pins.GND, gBot, C.black, [{ x: o.pins.GND.x, y: bot + 28 }, { x: gBot.x, y: bot + 28 }], "orth"));
  wires.push(ffWire(o.pins.VCC, vin, C.red, [{ x: o.pins.VCC.x, y: bot + 36 }, { x: 28, y: bot + 36 }, { x: 28, y: top - 10 }, { x: vin.x, y: top - 10 }], "orth"));
  used.push(sda, scl, gBot, vin);

  const rows = [
    { color: C.green, part: "조도 센서 모듈 AO", to: "VP(36)" },
    { color: C.red, part: "조도 센서 모듈 VCC", to: "3V3 (5V 말고 3V3)" },
    { color: C.black, part: "조도 센서 모듈 GND", to: "아래 줄 오른쪽 끝 GND (보드 오른쪽으로 돌아)" },
    { color: C.yellow, part: "D26", to: `${k}번 줄 → 220Ω → ${k - 4}번 줄 LED 긴 다리` },
    { color: C.black, part: `LED 짧은 다리 ${k - 5}번 줄`, to: "위 줄 GND" },
    { colors: [C.black, C.red], part: "OLED GND · VCC", to: "아래 줄 가운데 GND · VIN (보드에 바로)" },
    { colors: [C.blue, C.purple], part: "OLED SDA · SCL", to: "D21 · D22 (보드에 바로)" },
  ];
  const table = connectionTable(o.pins.GND.y + 150, "이렇게 꽂아요 — 모듈 · OLED 는 보드에 바로, DO 핀은 비워 둬요", rows, "devkit", { columns: 1 });
  return { body: compose(b.draw(used), [bb.svg, ...L.svg, mod.svg, o.svg], wires, [marks.join(""), table.svg]), height: table.bottom, k };
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit): 점퍼 3.3V ───── */
function expansion() {
  // 400칸 브레드보드는 보드 위 왼쪽(오른쪽 끝을 비워 조도 센서 모듈 자리로)
  const bb = breadboard({ x: 8, y: 8, cols: 30 });
  const b = makeExpansion({ x: 22, y: bb.y + bb.h + 70, jumper: "3V3" });
  const Y0 = b.bounds.y;
  const wires = [], used = [], parts = [];
  const p26 = b.gpio(26), t36 = b.triple(36);

  // LED: P26 칸 S → 바로 위 줄, LED 는 왼쪽으로, 짧은 다리 줄 → 가까운 G 핀 (14장과 같음)
  const k = colAt(bb, p26.x), L = ledStrip(bb, k, k - 4, k - 5);
  const gLed = b.ground(L.caHole, { side: "top", avoid: [p26, t36.S] });
  wires.push(mfWire(p26, L.sigHole, C.yellow), mfWire(gLed, L.caHole, C.black));
  used.push(p26, gLed);

  // 조도 센서 모듈: SVP(36) 칸 오른쪽 위, 핀이 아래로 (왼→오 AO DO GND VCC) → SVP 칸 S · G · V (14장의 P34 칸과 같은 꼴)
  const edge = Math.min(t36.S.y, t36.G.y) - 11;
  const mx = Math.min(t36.S.x + 30, 640 - 84 - 4);
  const mod = ldrModule(mx, edge - 34 - 12 - 8 - 150 - 26, { side: "bottom", titleAt: { x: mx - 8, y: bb.y + bb.h + 22, anchor: "end" } });
  const m = mod.pins;
  wires.push(columnRun(t36, { S: m.AO, G: m.GND, V: m.VCC }, { turnY: { S: edge - 34, G: edge - 24, V: edge - 14 }, dx: { S: -7, G: 0, V: 7 }, colors: { S: C.green, G: C.black, V: C.red } }));
  used.push(t36.S, t36.V, t36.G);

  // OLED: I2C 헤더 안쪽 줄. 선은 바깥 줄(UART) 핀 사이 틈으로 올라가 옆에서 꽂는다 (10장과 같은 길)
  const bus = b.i2c(0);
  const o = oled(110, Y0 + 388, { titleAt: { x: 98, y: Y0 + 444, anchor: "end" } });
  parts.push(o.svg);
  const lanes = { GND: Y0 + 362, VCC: Y0 + 354, SDA: Y0 + 338, SCL: Y0 + 346 };
  const oc = { GND: C.black, VCC: C.red, SDA: C.blue, SCL: C.purple };
  for (const key of ["GND", "VCC", "SDA", "SCL"]) {
    const p = bus[key], from = o.pins[key], seam = p.x - 9.9;
    wires.push(ffWire(from, p, oc[key], [{ x: from.x, y: lanes[key] }, { x: seam, y: lanes[key] }, { x: seam, y: p.y }], "orth"));
    used.push(p);
  }

  const rows = [
    { colors: [C.green, C.black, C.red], part: "조도 센서 모듈 AO · GND · VCC", to: "위 줄 SVP(36) 칸 S · G · V" },
    { color: C.yellow, part: "P26 칸 S 핀", to: `${k}번 줄 → 220Ω 저항 → ${k - 4}번 줄 LED 긴 다리(+)` },
    { color: C.black, part: `LED 짧은 다리(−) ${k - 5}번 줄`, to: `위 줄 ${gLed.label} 핀 (검정 G 는 모두 GND)` },
    { colors: [C.black, C.red], part: "OLED GND · VCC", to: "I2C 헤더 GND · VCC (보드에 바로)" },
    { colors: [C.blue, C.purple], part: "OLED SDA · SCL", to: "I2C 헤더 D21 · D22 (보드에 바로)" },
  ];
  const table = connectionTable(Y0 + 512, "이렇게 꽂아요 — 모듈은 SVP 칸에 바로, DO 핀은 비워 둬요", rows, b.legend);
  const title = `확장 보드(ESP32 38핀 확장 보드 + DevKit) 밝기 단계 가로등 배선도: JUMP 점퍼는 3.3V 쪽(평소 자리 — V 줄이 3.3V 여야 36번에 안전). 조도 센서 모듈은 보드 위 오른쪽: 모듈 AO → 위 줄 SVP(36) 칸 S 핀, GND → SVP 칸 G 핀, VCC → SVP 칸 V 핀(F-F 듀폰선 세 가닥). DO 핀은 비워 둔다. LED: 위 줄 P26 칸 S 핀 → 브레드보드 ${k}번 줄 → 220Ω 저항 → ${k - 4}번 줄 긴 다리(+), 짧은 다리(−) ${k - 5}번 줄 → 위 줄 ${gLed.label} 핀(검정 G 핀은 모두 GND). OLED 화면 GND · VCC · SDA · SCL 은 I2C 헤더의 GND · VCC · D21 · D22 에 F-F 듀폰선으로 바로`;
  return { body: compose(b.draw(used), [bb.svg, ...L.svg, mod.svg, ...parts], wires, [table.svg]), height: table.bottom, title };
}

export default {
  "wiring-breadboard.svg": {
    plus: () => {
      const r = plus();
      const t = `밝기 단계 가로등 배선도(ESP32 Plus 확장 보드): 조도 센서 모듈은 보드 아래. 모듈 VCC → 아래 줄 3V3, GND → 아래 줄 GND, AO → 아래 줄 io36 (F-F 듀폰선 세 가닥). DO 핀은 비워 둔다. LED: 브레드보드는 보드 위. io26 기둥 S → ${r.k}번 줄 → 220Ω 저항 → ${r.k + 4}번 줄 긴 다리(+), 짧은 다리(−) ${r.k + 5}번 줄 → io26 기둥 G. OLED 화면 GND · VCC · SDA · SCL 은 보드 I2C 묶음 첫 줄의 GND · 5V · SDA · SCL 에 F-F 듀폰선으로 바로`;
      return svgDoc("wsl", t, r.body, r.height);
    },
    devkit: () => {
      const r = devkit();
      const t = `기본 보드(ESP32 DevKit 38핀) 밝기 단계 가로등 배선도: 브레드보드는 보드 위, 조도 센서 모듈은 그 오른쪽(보드 위 오른쪽 끝). 모듈 AO → VP(36), VCC → 3V3, GND → 보드 오른쪽 바깥으로 돌아 아래 줄 오른쪽 끝 GND (F-F 듀폰선 세 가닥). DO 핀은 비워 둔다. LED: D26 → ${r.k}번 줄 → 220Ω 저항 → ${r.k - 4}번 줄 긴 다리(+), 짧은 다리(−) ${r.k - 5}번 줄 → 위 줄 GND. OLED 화면은 보드 아래: SDA → D21, SCL → D22, GND → 아래 줄 가운데 GND, VCC → 보드 바깥으로 돌아 VIN 에 F-F 듀폰선으로 바로`;
      return svgDoc("wslk", t, r.body, r.height);
    },
    expansion: () => { const r = expansion(); return svgDoc("wslx", r.title, r.body, r.height); },
  },
};
