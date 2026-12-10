// 센서 S10 "박수 스위치와 다이얼" — LED(26번) + 220Ω, 가변저항 가운데 다리 → 39번, 소리 센서 모듈 S → 36번.
// 가변저항 양 끝과 소리 센서 V·G 는 브레드보드 + 줄(3V3) · − 줄(GND)을 나눠 쓴다 (3V3 핀은 하나뿐).
// Plus: 39·36·3V3·GND 가 모두 아래 줄이라 브레드보드를 보드 **아래**에 둔다. 26번(위 줄)만 보드 왼쪽 바깥 길로.
// DevKit: 26·VN(39)·VP(36) 이 위 줄이라 브레드보드를 보드 **위**에 둔다. 3V3(아래 줄)만 보드 왼쪽 바깥 길로.
// 확장 보드: P26 · SVN(39) · SVP(36) 모두 위 줄 → 브레드보드를 보드 위에. + 줄은 왼쪽 전원 헤더의 3V 핀(점퍼와 상관없이 늘 3.3V).
//   GND 는 가까운 G 핀(검정 G 는 모두 GND): LED 짧은 다리 줄은 G 핀에 바로, 가변저항 끝 · 소리 센서 G 는 − 줄에 모아 G 핀 하나로.
//   가변저항 + 끝 · 소리 센서 V 는 + 줄 (V 줄을 쓰지 않아, 점퍼가 5V 에 남아 있어도 39 · 36번에 3.3V 를 넘지 않는다).
//   점퍼는 평소 자리(3.3V).
import { COLORS as C, compose, connectionTable, ffWire, mfWire, mmWire, name, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, led, potentiometer, resistor, sensor3 } from "../parts.mjs";
import { columnRun } from "./15-temp-humidity.mjs";

/* ───── ESP32 Plus ───── */
function plus() {
  const b = makePlus({ x: 96, y: 40 });
  const bb = breadboard({ x: 96, y: 470, cols: 26, rails: { top: true, bottom: false } });
  const parts = [], wires = [], used = [];
  const v33 = b.power("3V3"), gnd = b.power("GND", 1), k39 = b.gpio(39), s36 = b.gpio(36), p26 = b.gpio(26);
  used.push(v33, gnd, k39, s36, p26);
  const rail = (s, c) => bb.rail("top", s, c);
  const aY = bb.hole(1, "a").y;

  // 3V3 → + 줄, GND → − 줄 (보드 아래 줄에서 곧장 아래로)
  wires.push(mfWire(v33, rail("+", 13), C.red));
  wires.push(mfWire(gnd, rail("-", 16), C.black, [{ x: gnd.x, y: rail("-", 16).y - 8 }], "orth"));

  // 가변저항: 다리 23 · 24 · 25번 줄 (e 칸), 몸통은 홈 쪽. 24번(가운데) ← 39번, 23 → − 줄, 25 → + 줄
  [23, 24, 25].forEach((c) => bb.tint(c, "top"));
  const pot = potentiometer(bb.hole(23, "e"), bb.hole(24, "e"), bb.hole(25, "e"), { up: false, lift: 32 });
  wires.push(mfWire(k39, bb.hole(24, "a"), C.green));
  wires.push(mmWire(bb.hole(23, "b"), rail("-", 23), C.black));
  wires.push(mmWire(bb.hole(25, "b"), rail("+", 26), C.red, [], "line"));

  // LED: 26번 → (왼쪽 바깥 길) → 6번 줄 a → 220Ω (6~10번 줄 c) → 10번 줄 e 긴 다리, 11번 줄 e 짧은 다리 → − 줄
  [6, 10, 11].forEach((c) => bb.tint(c, "top"));
  const res = resistor(bb.hole(6, "c"), bb.hole(10, "c"), { label: "220Ω" });
  const ledp = led(bb.hole(10, "e"), bb.hole(11, "e"), "#e03131", { up: false, lift: 32 });
  const sig = bb.hole(6, "a");
  wires.push(mfWire(p26, sig, C.yellow, [{ x: p26.x, y: 22 }, { x: 40, y: 22 }, { x: 40, y: 452 }, { x: sig.x, y: 452 }], "orth"));
  wires.push(mmWire(bb.hole(11, "a"), rail("-", 11), C.black));

  // 소리 센서 모듈: 보드와 브레드보드 사이 (3V3·GND 선과 39번 선 사이). S → 36번(아래 줄) F-F, V·G → + − 줄 M-F
  const snd = sensor3(392, 374, "sound", { titleAt: { x: 430, y: 358 } });
  wires.push(ffWire(snd.pins.S, s36, C.blue, [{ x: snd.pins.S.x, y: 462 }, { x: s36.x, y: 462 }], "orth"));
  wires.push(mfWire(snd.pins.V, rail("+", 20), C.red));
  wires.push(mfWire(snd.pins.G, rail("-", 19), C.black, [{ x: snd.pins.G.x, y: rail("-", 19).y - 8 }], "orth"));

  parts.push(bb.svg, pot.svg, res.svg, ledp.svg, snd.svg);
  parts.push(potLabel(bb.hole(24, "g")));
  const rows = [
    { colors: [C.red, C.black], part: "3V3 · GND", to: "+ 줄 · − 줄" },
    { color: C.green, part: "39번(아래 줄 io39)", to: "24번 줄 가변저항 가운데 다리" },
    { colors: [C.red, C.black], part: "가변저항 25 · 23번 줄", to: "+ 줄 · − 줄" },
    { color: C.blue, part: "소리 센서 S", to: "36번(아래 줄 io36)" },
    { colors: [C.red, C.black], part: "소리 센서 V · G", to: "+ 줄 · − 줄" },
    { color: C.yellow, part: "26번(위 줄 io26)", to: "6번 줄 → 220Ω → 10번 줄 LED 긴 다리" },
    { color: C.black, part: "LED 짧은 다리 11번 줄", to: "− 줄" },
  ];
  const table = connectionTable(bb.y + bb.h + 16, "이렇게 꽂아요 — 3V3 · GND 는 + − 줄로 나눠 써요", rows, "plus");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 기본 보드(DevKit 38핀) ───── */
function devkit() {
  // 브레드보드(실물 30열)를 왼쪽에 붙이고, 소리 센서는 그 오른쪽 빈 자리에 (예전 작은 판 자리와 같은 x 가 되게 열 번호 +5)
  const bb = breadboard({ x: 16, y: 8 });
  const b = makeDevkit({ x: 110, y: bb.y + bb.h + 30 });
  const parts = [], wires = [], used = [];
  const v33 = b.power("3V3"), gnd = b.power("GND", 0), k39 = b.gpio(39), s36 = b.gpio(36), p26 = b.gpio(26);
  used.push(v33, gnd, k39, s36, p26);
  const rail = (s, c) => bb.rail("bottom", s, c);

  // 3V3(위 줄 끝) → 보드 왼쪽 바깥 길 → + 줄 6번 칸, GND(위 줄) → − 줄
  const top = b.bounds.y;
  wires.push(mfWire(v33, rail("+", 6), C.red, [{ x: v33.x, y: v33.y + 22 }, { x: 8, y: v33.y + 22 }, { x: 8, y: rail("+", 6).y }], "orth"));
  wires.push(mfWire(gnd, rail("-", 8), C.black));

  // LED (1장과 같은 꼴): D26 → 16번 줄 j → 220Ω(h) → 11번 줄 f 긴 다리, 10번 줄 f 짧은 다리 → − 줄
  [16, 11, 10].forEach((c) => bb.tint(c, "bottom"));
  const res = resistor(bb.hole(16, "h"), bb.hole(11, "h"), { label: "220Ω" });
  const ledp = led(bb.hole(11, "f"), bb.hole(10, "f"), "#e03131");
  wires.push(mfWire(p26, bb.hole(16, "j"), C.yellow));
  wires.push(mmWire(bb.hole(10, "j"), rail("-", 10), C.black));

  // 가변저항: 23 · 24 · 25번 줄 (f 칸). 24번(가운데) ← VN(39), 23 → + 줄, 25 → − 줄
  [23, 24, 25].forEach((c) => bb.tint(c, "bottom"));
  const pot = potentiometer(bb.hole(23, "f"), bb.hole(24, "f"), bb.hole(25, "f"));
  wires.push(mfWire(k39, bb.hole(24, "j"), C.green));
  wires.push(mmWire(bb.hole(23, "j"), rail("+", 22), C.red, [], "line"));
  wires.push(mmWire(bb.hole(25, "j"), rail("-", 26), C.black, [], "line"));

  // 소리 센서 모듈: 브레드보드 오른쪽. S → VP(36) F-F, V · G → + − 줄 오른쪽 끝 M-F (가로로)
  const snd = sensor3(552, 200, "sound", { titleAt: { x: 590, y: 184 } });
  const plusEnd = rail("+", 30), minusEnd = rail("-", 30);
  wires.push(mfWire(snd.pins.G, minusEnd, C.black, [{ x: snd.pins.G.x, y: minusEnd.y }], "orth"));
  wires.push(mfWire(snd.pins.V, plusEnd, C.red, [{ x: snd.pins.V.x, y: plusEnd.y }], "orth"));
  wires.push(ffWire(snd.pins.S, s36, C.blue, [{ x: snd.pins.S.x, y: top - 8 }, { x: s36.x, y: top - 8 }], "orth"));

  parts.push(bb.svg, res.svg, ledp.svg, pot.svg, snd.svg);
  const rows = [
    { color: C.red, part: "3V3(위 줄 끝)", to: "+ 줄" }, { color: C.black, part: "GND", to: "− 줄" },
    { color: C.green, part: k39.label, to: "24번 줄 가변저항 가운데 다리" },
    { colors: [C.red, C.black], part: "가변저항 23 · 25번 줄", to: "+ 줄 · − 줄" },
    { color: C.blue, part: "소리 센서 S", to: s36.label },
    { colors: [C.red, C.black], part: "소리 센서 V · G", to: "+ 줄 · − 줄" },
    { color: C.yellow, part: "D26", to: "16번 줄 → 220Ω → 11번 줄 LED 긴 다리" },
    { color: C.black, part: "LED 짧은 다리 10번 줄", to: "− 줄" },
  ];
  const table = connectionTable(b.bounds.y + b.bounds.h + 16, "이렇게 꽂아요 — 3V3 · GND 는 + − 줄로 나눠 써요", rows, "devkit");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit) ───── */
/** 브레드보드 위 글자 (밝은 판 위라 어두운 화면에서도 진한 글자 + 판 색 테두리) */
const potLabel = (p) =>
  `<text x="${p.x}" y="${p.y}" text-anchor="middle" dominant-baseline="central" font-size="13" font-weight="700" fill="#343a40" stroke="#f1f3f5" stroke-width="4" paint-order="stroke">가변저항</text>`;

function expansion() {
  // 검정 G 핀이 모두 GND 라 LED 짧은 다리 줄은 가까운 G 핀에 바로. + 줄은 3.3V(전원 헤더 3V) 를 가변저항 · 소리 센서 V 에 나눠 주고,
  // − 줄은 가변저항 끝과 소리 센서 G 를 모아 G 핀 하나로 (소리 센서 G 를 보드로 바로 내리면 가운데 V 선과 엇갈린다)
  // 브레드보드(실물 30열)를 왼쪽 끝에 붙여 오른쪽에 소리 센서 자리를 낸다
  const bb = breadboard({ x: 8, y: 8 });
  const b = makeExpansion({ x: 22, y: bb.y + bb.h + 30, jumper: "3V3" });
  const parts = [], wires = [], used = [];
  const rail = (sg, c) => bb.rail("bottom", sg, c);
  const v3 = b.power("3V3"), p26 = b.gpio(26), k39 = b.gpio(39), s36 = b.gpio(36);
  const top = b.bounds.y;

  // 전원 헤더 3V → (헤더 GND 핀 사이 틈으로) + 줄
  const pIn = rail("+", 7), seam = pIn.x;
  wires.push(mfWire(v3, pIn, C.red, [{ x: seam, y: v3.y }], "orth"));
  used.push(v3);

  // LED (1장과 같은 꼴): P26 칸 S 핀 → 바로 위 열 k → 220Ω → 긴 다리 k-5, 짧은 다리 k-6 → G 핀
  const k = Math.round((p26.x - (bb.x + 28)) / 16) + 1, c = { sig: k, anode: k - 5, cathode: k - 6 };
  [c.sig, c.anode, c.cathode].forEach((x) => bb.tint(x, "bottom"));
  const ledSvg = [resistor(bb.hole(c.sig, "h"), bb.hole(c.anode, "h"), { label: "220Ω" }).svg, led(bb.hole(c.anode, "f"), bb.hole(c.cathode, "f"), "#e03131").svg];
  const caHole = bb.hole(c.cathode, "j");
  const gLed = b.ground(caHole, { side: "top", avoid: [p26, k39, s36] });
  wires.push(mfWire(p26, bb.hole(c.sig, "j"), C.yellow), mfWire(gLed, caHole, C.black));
  used.push(p26, gLed);

  // 가변저항: 다리 26 · 27 · 28번 줄 (f 칸). 26 → − 줄, 27(가운데) → SVN(39) 칸 S 핀, 28 → + 줄
  const L = 26;
  [L, L + 1, L + 2].forEach((x) => bb.tint(x, "bottom"));
  const pk = potentiometer(bb.hole(L, "f"), bb.hole(L + 1, "f"), bb.hole(L + 2, "f"));
  wires.push(mmWire(bb.hole(L, "j"), rail("-", L), C.black), mmWire(bb.hole(L + 2, "j"), rail("+", L + 2), C.red));
  wires.push(columnRun(bb.hole(L + 1, "j"), k39, C.green, { lane: top - 20, x: k39.x, ends: ["m", "f"] }));
  used.push(k39);
  // − 줄 → 가변저항 아래 가까운 G 핀 하나 (소리 센서 G 도 − 줄로 와서 같이 쓴다)
  const gRail = b.ground(rail("-", L), { side: "top", avoid: [p26, k39, s36, gLed] });
  wires.push(mfWire(gRail, rail("-", bb.nearestCol(gRail.x, true)), C.black));
  used.push(gRail);

  // 소리 센서: 브레드보드 오른쪽, 핀이 아래로 (왼→오 G V S). S → SVP(36) 칸 S 핀 F-F, V · G → + − 줄 오른쪽 끝 M-F
  // (G 를 보드 G 핀으로 바로 내리면 가운데 V 선과 엇갈려 − 줄로 보낸다)
  const sm = sensor3(552, 200, "sound", { titleAt: { x: 590, y: 184 } });
  const pEnd = rail("+", 30), mEnd = rail("-", 30);
  wires.push(mfWire(sm.pins.G, mEnd, C.black, [{ x: sm.pins.G.x, y: mEnd.y }], "orth"));
  wires.push(mfWire(sm.pins.V, pEnd, C.red, [{ x: sm.pins.V.x, y: pEnd.y }], "orth"));
  wires.push(columnRun(sm.pins.S, s36, C.blue, { lane: top - 12, x: s36.x }));
  used.push(s36);

  parts.push(bb.svg, ...ledSvg, pk.svg, sm.svg, potLabel(bb.hole(L + 1, "c")));
  const rows = [
    { color: C.red, part: "전원 헤더 3V", to: "+ 줄" },
    { color: C.green, part: "SVN(39) 칸 S 핀", to: `${L + 1}번 줄 가변저항 가운데 다리` },
    { colors: [C.red, C.black], part: `가변저항 ${L + 2} · ${L}번 줄`, to: "+ 줄 · − 줄" },
    { color: C.blue, part: "소리 센서 S", to: "SVP(36) 칸 S 핀" },
    { colors: [C.red, C.black], part: "소리 센서 V · G", to: "+ 줄 · − 줄" },
    { color: C.black, part: "− 줄", to: `위 줄 ${gRail.label} 핀 (검정 G 는 모두 GND)` },
    { color: C.yellow, part: "P26 칸 S 핀", to: `${c.sig}번 줄 → 220Ω → ${c.anode}번 줄 LED 긴 다리` },
    { color: C.black, part: `LED 짧은 다리 ${c.cathode}번 줄`, to: `위 줄 ${gLed.label} 핀` },
  ];
  const table = connectionTable(b.bounds.y + b.bounds.h + 12, "이렇게 꽂아요 — 3.3V 는 전원 헤더 3V 에서 + 줄로", rows, b.legend);
  const title = `확장 보드(ESP32 38핀 확장 보드 + DevKit) 박수 스위치와 다이얼 배선도: 브레드보드는 보드 위. 왼쪽 전원 헤더의 3V 핀 → 브레드보드 + 줄, − 줄 → 위 줄 ${gRail.label} 핀. 가변저항 다리 셋은 ${L} · ${L + 1} · ${L + 2}번 줄: 가운데 ${L + 1}번 줄 → 위 줄 SVN(39) 칸 S 핀, ${L}번 → − 줄, ${L + 2}번 → + 줄. 소리 센서 모듈 S → 위 줄 SVP(36) 칸 S 핀에 바로, V → + 줄, G → − 줄. LED: 위 줄 P26 칸 S 핀 → ${c.sig}번 줄 → 220Ω 저항 → ${c.anode}번 줄 긴 다리(+), 짧은 다리(−) ${c.cathode}번 줄 → 위 줄 ${gLed.label} 핀(검정 G 핀은 모두 GND). JUMP 점퍼는 3.3V 쪽`;
  return svgDoc("wcdx", title, compose(b.draw(used), parts, wires, [table.svg]), table.bottom);
}

const T = {
  plus: "박수 스위치와 다이얼 배선도(ESP32 Plus 확장 보드): 브레드보드는 보드 아래. 아래 줄 3V3 → 브레드보드 + 줄, GND → − 줄. 가변저항 다리 셋은 23 · 24 · 25번 줄: 가운데 24번 ← 아래 줄 io39, 23번 → − 줄, 25번 → + 줄. 소리 센서 모듈 S → 아래 줄 io36, V → + 줄, G → − 줄. LED: 위 줄 io26 → 보드 바깥으로 돌아 6번 줄 → 220Ω 저항 → 10번 줄 긴 다리(+), 짧은 다리(−) 11번 줄 → − 줄",
  devkit: "기본 보드(ESP32 DevKit 38핀) 박수 스위치와 다이얼 배선도: 브레드보드는 보드 위. 3V3 → 보드 바깥으로 돌아 + 줄, GND → − 줄. 가변저항 다리 셋은 23 · 24 · 25번 줄: 가운데 24번 ← VN(39), 23번 → + 줄, 25번 → − 줄. 소리 센서 모듈 S → VP(36), V → + 줄, G → − 줄. LED: D26 → 16번 줄 → 220Ω 저항 → 11번 줄 긴 다리(+), 짧은 다리(−) 10번 줄 → − 줄",
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wcd", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wcdk", T.devkit, r.body, r.height); },
    expansion,
  },
};
