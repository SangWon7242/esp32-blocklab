// 센서 S11 "밝기 센서" — 조도 센서 모듈(LM393 · 4핀 VCC GND DO AO) AO → 34번, LED(26번) + 220Ω.
// 모듈 안에 "VCC — 10kΩ — AO — 포토레지스터 — GND" 가 들어 있어 어두울수록 AO 값이 커진다 (이 챕터 코드의 기준: value > 2500 이면 어둡다).
// DO · 파란 가변저항은 쓰지 않는다. 모듈 VCC 는 늘 3.3V 쪽에 (5V 를 주면 AO 가 3.3V 를 넘어 34번에 들어갈 수 있다).
// 모듈은 보드 핀에 F-F 듀폰선 세 가닥으로 바로, 브레드보드에는 LED 와 220Ω 만 (+ − 줄 없음).
// Plus: 3V3 · GND · io34 는 아래 줄 → 모듈은 보드 아래(핀이 위로). LED 는 io26 기둥의 S · G 에 → 브레드보드는 보드 위.
// DevKit: D34 · D26 · 3V3 은 위 줄 → 모듈 · 브레드보드 모두 보드 위. 위 줄 GND 는 LED 가 쓰고, 모듈 GND 는 보드 오른쪽 바깥으로 돌아 아래 줄 GND.
// 확장 보드: 모듈 AO · VCC · GND → P34 칸의 S · V · G (3핀 센서처럼 한 칸에). V 줄은 JUMP 점퍼를 따르므로 점퍼는 3.3V 쪽 그대로.
import { COLORS as C, compose, connectionTable, ffWire, mfWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, ldrModule, led, resistor } from "../parts.mjs";
import { columnRun } from "./33-room-climate.mjs";

/** 브레드보드 아래 칸(f~j) 띠에 LED: sig 줄 → 220Ω(h) → an 줄 긴 다리 · ca 줄 짧은 다리(f). 반환 svg 와 꽂을 구멍 */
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
  // LED: io26 기둥 S → 바로 위 줄, 짧은 다리 줄 → 같은 기둥 G (오른쪽으로 비켜 올라감)
  const t26 = b.triple(26);
  const k = colAt(bb, t26.S.x), L = ledStrip(bb, k, k + 4, k + 5);
  wires.push(mfWire(t26.S, L.sigHole, C.yellow));
  // G 는 S 아래라 바로 오른쪽으로 비켜 올라가 보드 위에서 짧은 다리 줄로 (오른쪽 TX · RX 헤더는 피한다)
  const gx = t26.G.x + 13, gy = bb.y + bb.h + 10;
  wires.push(mfWire(t26.G, L.caHole, C.black, [{ x: gx, y: t26.G.y }, { x: gx, y: gy }, { x: L.caHole.x, y: gy }], "orth"));
  used.push(t26.S, t26.G);

  // 조도 센서 모듈: 보드 아래, 핀이 위로 (왼→오 VCC GND DO AO). VCC 를 3V3 바로 아래에
  const v33 = b.power("3V3"), gnd = b.power("GND", 1), a34 = { ...b.pin("bot:io34"), label: "io34" };
  const bottom = b.bounds.y + b.bounds.h;
  const mod = ldrModule(v33.x - 12, bottom + 56, { side: "top", titleAt: { x: v33.x - 24, y: bottom + 120, anchor: "end" } });
  const m = mod.pins;
  wires.push(ffWire(m.VCC, v33, C.red));
  wires.push(ffWire(m.GND, gnd, C.black, [{ x: m.GND.x, y: bottom + 24 }, { x: gnd.x, y: bottom + 24 }], "orth"));
  wires.push(ffWire(m.AO, a34, C.green, [{ x: m.AO.x, y: bottom + 12 }, { x: a34.x, y: bottom + 12 }], "orth"));
  used.push(v33, gnd, a34);

  const rows = [
    { color: C.green, part: "조도 센서 모듈 AO", to: "34번(아래 줄 io34)" },
    { colors: [C.red, C.black], part: "조도 센서 모듈 VCC · GND", to: "아래 줄 3V3 · GND (5V 말고 3V3)" },
    { color: C.yellow, part: "io26 기둥 S", to: `${k}번 줄 → 220Ω → ${k + 4}번 줄 LED 긴 다리` },
    { color: C.black, part: `LED 짧은 다리 ${k + 5}번 줄`, to: "io26 기둥 G" },
  ];
  const table = connectionTable(m.VCC.y + 12 + 150 + 16, "이렇게 꽂아요 — 모듈은 보드에 바로, DO 핀은 비워 둬요", rows, "plus");
  return { body: compose(b.draw(used), [bb.svg, ...L.svg, mod.svg], wires, [table.svg]), height: table.bottom };
}

/* ───── 기본 보드(DevKit 38핀) ───── */
function devkit() {
  // 브레드보드(실물 30열)를 왼쪽 끝에 붙이고, 조도 센서 모듈은 그 오른쪽 빈 자리에
  const bb = breadboard({ x: 8, y: 8 });
  const b = makeDevkit({ x: 110, y: bb.y + bb.h + 40 });
  const wires = [], used = [];
  const v33 = b.power("3V3"), gTop = b.power("GND", 0), gBot = b.power("GND", 1), a34 = b.gpio(34), p26 = b.gpio(26);

  // LED: D26 → 바로 위 줄, 짧은 다리 줄 → 위 줄 GND (LED 를 왼쪽으로 놓아 GND 쪽에)
  const k = colAt(bb, p26.x), L = ledStrip(bb, k, k - 4, k - 5);
  wires.push(mfWire(p26, L.sigHole, C.yellow));
  wires.push(mfWire(gTop, L.caHole, C.black, [{ x: gTop.x, y: gTop.y - 28 }, { x: L.caHole.x, y: gTop.y - 28 }], "orth"));
  used.push(p26, gTop);

  // 조도 센서 모듈: 브레드보드 오른쪽, 핀이 아래로 (왼→오 AO DO GND VCC)
  const mod = ldrModule(548, 170, { side: "bottom", titleAt: { x: 590, y: 154, anchor: "middle" } });
  const m = mod.pins, top = b.bounds.y, R = b.bounds.x + b.bounds.w + 22;
  wires.push(ffWire(m.AO, a34, C.green, [{ x: m.AO.x, y: top - 34 }, { x: a34.x, y: top - 34 }], "orth"));
  wires.push(ffWire(m.VCC, v33, C.red, [{ x: m.VCC.x, y: top - 22 }, { x: v33.x, y: top - 22 }], "orth"));
  // GND: 보드 오른쪽 바깥으로 돌아 아래 줄 GND
  const below = b.bounds.y + b.bounds.h + 14;
  wires.push(ffWire(m.GND, gBot, C.black, [{ x: m.GND.x, y: top - 10 }, { x: R, y: top - 10 }, { x: R, y: below }, { x: gBot.x, y: below }], "orth"));
  used.push(a34, v33, gBot);

  const rows = [
    { color: C.green, part: "조도 센서 모듈 AO", to: "D34" },
    { color: C.red, part: "조도 센서 모듈 VCC", to: "3V3 (5V 말고 3V3)" },
    { color: C.black, part: "조도 센서 모듈 GND", to: "아래 줄 GND (보드 오른쪽으로 돌아)" },
    { color: C.yellow, part: "D26", to: `${k}번 줄 → 220Ω → ${k - 4}번 줄 LED 긴 다리` },
    { color: C.black, part: `LED 짧은 다리 ${k - 5}번 줄`, to: "위 줄 GND" },
  ];
  const table = connectionTable(below + 24, "이렇게 꽂아요 — 모듈은 보드에 바로, DO 핀은 비워 둬요", rows, "devkit");
  return { body: compose(b.draw(used), [bb.svg, ...L.svg, mod.svg], wires, [table.svg]), height: table.bottom };
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit) ───── */
function expansion() {
  // 브레드보드(실물 30열)를 왼쪽 끝에 붙이고, 조도 센서 모듈은 그 오른쪽 빈 자리에
  const bb = breadboard({ x: 8, y: 8 });
  const b = makeExpansion({ x: 22, y: bb.y + bb.h + 50, jumper: "3V3" });
  const wires = [], used = [];
  const p26 = b.gpio(26), t34 = b.triple(34);

  // LED: P26 칸 S → 바로 위 줄, LED 는 왼쪽으로, 짧은 다리 줄 → 가까운 G 핀
  const k = colAt(bb, p26.x), L = ledStrip(bb, k, k - 4, k - 5);
  const gLed = b.ground(L.caHole, { side: "top", avoid: [p26, t34.S] });
  wires.push(mfWire(p26, L.sigHole, C.yellow), mfWire(gLed, L.caHole, C.black));
  used.push(p26, gLed);

  // 조도 센서 모듈: P34 칸 오른쪽 위, 핀이 아래로 (왼→오 AO DO GND VCC) → P34 칸 S · G · V.
  // 칸에 들어가는 자리를 모듈 핀 차례(AO · GND · VCC)와 같게 S · G · V 로 두면 세 선이 엇갈리지 않는다
  const mod = ldrModule(548, 200, { side: "bottom", titleAt: { x: 590, y: 184, anchor: "middle" } });
  // 세 선은 보드 위 가장자리보다 위(칸 이름 글자를 가리지 않게)에서 꺾는다
  const m = mod.pins, top = b.bounds.y;
  wires.push(columnRun(t34, { S: m.AO, G: m.GND, V: m.VCC }, { turnY: { S: top - 30, G: top - 20, V: top - 10 }, dx: { S: -7, G: 0, V: 7 }, colors: { S: C.green, G: C.black, V: C.red } }));
  used.push(t34.S, t34.V, t34.G);

  const rows = [
    { colors: [C.green, C.black, C.red], part: "조도 센서 모듈 AO · GND · VCC", to: "위 줄 P34 칸 S · G · V" },
    { color: C.yellow, part: "P26 칸 S 핀", to: `${k}번 줄 → 220Ω 저항 → ${k - 4}번 줄 LED 긴 다리(+)` },
    { color: C.black, part: `LED 짧은 다리(−) ${k - 5}번 줄`, to: `위 줄 ${gLed.label} 핀 (검정 G 는 모두 GND)` },
  ];
  const table = connectionTable(b.bounds.y + b.bounds.h + 12, "이렇게 꽂아요 — 모듈은 P34 칸에 바로, DO 핀은 비워 둬요", rows, b.legend);
  const title = `확장 보드(ESP32 38핀 확장 보드 + DevKit) 밝기 센서 배선도: 조도 센서 모듈은 보드 위 오른쪽. 모듈 AO → 위 줄 P34 칸 S 핀, GND → P34 칸 G 핀, VCC → P34 칸 V 핀(F-F 듀폰선 세 가닥). DO 핀은 비워 둔다. LED: 위 줄 P26 칸 S 핀 → 브레드보드 ${k}번 줄 → 220Ω 저항 → ${k - 4}번 줄 긴 다리(+), 짧은 다리(−) ${k - 5}번 줄 → 위 줄 ${gLed.label} 핀(검정 G 핀은 모두 GND). JUMP 점퍼는 3.3V 쪽(V 줄이 3.3V 여야 34번에 안전)`;
  return svgDoc("wlsx", title, compose(b.draw(used), [bb.svg, ...L.svg, mod.svg], wires, [table.svg]), table.bottom);
}

const T = {
  plus: "밝기 센서 배선도(ESP32 Plus 확장 보드): 조도 센서 모듈은 보드 아래. 모듈 VCC → 아래 줄 3V3, GND → 아래 줄 GND, AO → 아래 줄 io34 (F-F 듀폰선 세 가닥). DO 핀은 비워 둔다. LED: 브레드보드는 보드 위. io26 기둥 S → 브레드보드 → 220Ω 저항 → LED 긴 다리(+), 짧은 다리(−) → io26 기둥 G",
  devkit: "기본 보드(ESP32 DevKit 38핀) 밝기 센서 배선도: 조도 센서 모듈과 브레드보드는 보드 위. 모듈 AO → D34, VCC → 3V3, GND → 보드 오른쪽 바깥으로 돌아 아래 줄 GND (F-F 듀폰선 세 가닥). DO 핀은 비워 둔다. LED: D26 → 브레드보드 → 220Ω 저항 → LED 긴 다리(+), 짧은 다리(−) → 위 줄 GND",
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wls", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wlsk", T.devkit, r.body, r.height); },
    expansion,
  },
};
