// 센서 S5 "RGB LED" — RGB LED 모듈(공통 음극 · 4핀 R G B −): 빨강 27번 · 초록 25번 · 파랑 26번, − 는 GND.
// 모듈 기판에 색마다 저항이 들어 있어 브레드보드 · 220Ω 없이 보드 핀에 F-F 듀폰선 네 가닥으로 바로 꽂는다.
// 모듈은 세 보드 모두 보드 위쪽에, 핀이 아래(보드 쪽)를 보게 둔다 → 실물 핀 순서가 왼→오 − B G R.
// 보드 핀은 왼쪽에 27(R)이 먼저라 색 선(R · G · B)은 모듈 바로 아래에서 서로 엇갈린다. 꺾는 높이를 선마다 달리 해 따라가기 쉽게 한다.
// − 는 모듈 왼쪽 끝이라 왼쪽에 있는 GND 핀으로 엇갈림 없이 간다.
// Plus: io27 · io25 · io26 기둥 S 핀, − 는 위 줄 GND.
// DevKit: 위 줄 D27 · D26 · D25 · GND.
// 확장 보드: 위 줄 P27 · P25 · P26 칸 S 핀, − 는 가까운 검정 G 핀(검정 G 는 모두 GND). V 줄을 쓰지 않으니 JUMP 점퍼는 평소 자리(3.3V) 그대로.
import { COLORS as C, compose, connectionTable, ffWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { RGBMOD, rgbModule } from "../parts.mjs";

const LEGS = [
  { key: "R", gpio: 27, wire: C.red, name: "빨강" },
  { key: "G", gpio: 25, wire: C.green, name: "초록" },
  { key: "B", gpio: 26, wire: C.blue, name: "파랑" },
];

const MOD_Y = 34;
/** 모듈 핀 끝 아래 첫 꺾는 높이, 꺾는 높이 간격 */
const LANE0 = MOD_Y + RGBMOD.h + 12 + 14, STEP = 13;

function draw(kind) {
  const isPlus = kind === "plus", isX = kind === "expansion";
  const boardY = LANE0 + STEP * 4 + 8;
  const b = isPlus ? makePlus({ x: 56, y: boardY }) : isX ? makeExpansion({ x: 22, y: boardY, jumper: "3V3" }) : makeDevkit({ x: 110, y: boardY });
  const target = (g) => (isPlus ? b.triple(g).S : b.gpio(g));
  const t = Object.fromEntries(LEGS.map((l) => [l.key, target(l.gpio)]));
  // 모듈: 세 색 핀(B · G · R)의 가운데가 세 보드 핀의 가운데 위에 오게 (엇갈리는 선이 짧게)
  const xs = [t.R.x, t.G.x, t.B.x];
  const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
  const mod = rgbModule(Math.round(mid - (RGBMOD.firstPin + 40)), MOD_Y);
  const m = mod.pins;
  const used = [t.R, t.G, t.B];
  const gnd = isX ? b.ground({ x: m["-"].x - 30, y: t.R.y }, { side: "top", avoid: used }) : b.power("GND");
  used.push(gnd);
  // 꺾는 높이: − 가 맨 위(왼쪽으로 곧장), 그 아래로 B · G · R
  const lane = { "-": LANE0, B: LANE0 + STEP, G: LANE0 + STEP * 2, R: LANE0 + STEP * 3 };
  const jog = (from, to, color, y) => ffWire(from, to, color, [{ x: from.x, y }, { x: to.x, y }], "orth");
  const wires = [
    jog(m["-"], gnd, C.black, lane["-"]),
    ...LEGS.map((l) => jog(m[l.key], t[l.key], l.wire, lane[l.key])),
  ];
  const where = (p) => (isPlus ? `${p.label.replace(/ S$/, "")} 기둥 S 핀` : isX ? `위 줄 ${p.label.replace(/ S$/, "")} 칸 S 핀` : p.label);
  const rows = [
    ...LEGS.map((l) => ({ color: l.wire, part: `모듈 ${l.key} (${l.name})`, to: where(t[l.key]) })),
    { color: C.black, part: "모듈 − (GND)", to: isX ? `위 줄 ${gnd.label} 핀 (검정 G 는 모두 GND)` : "위 줄 GND" },
  ];
  const table = connectionTable(b.bounds.y + b.bounds.h + (isX ? 12 : 16), "이렇게 꽂아요 — 모듈 핀에서 보드 핀으로 F-F 선 네 가닥", rows, b.legend ?? kind);
  return { body: compose(b.draw(used), [mod.svg], wires, [table.svg]), height: table.bottom, gnd };
}

const T = {
  plus: "RGB LED 모듈 배선도(ESP32 Plus 확장 보드): 모듈은 보드 위쪽, 핀이 보드 쪽(왼→오 − B G R). 모듈 R → io27 기둥 S, G → io25 기둥 S, B → io26 기둥 S, − → 위 줄 GND. 모두 F-F 듀폰선으로 보드에 바로 꽂고, 브레드보드와 220Ω 저항은 쓰지 않는다(모듈에 저항이 들어 있다)",
  devkit: "기본 보드(ESP32 DevKit 38핀) RGB LED 모듈 배선도: 모듈은 보드 위쪽, 핀이 보드 쪽(왼→오 − B G R). 모듈 R → D27, G → D25, B → D26, − → 위 줄 GND. 모두 F-F 듀폰선으로 보드에 바로 꽂고, 브레드보드와 220Ω 저항은 쓰지 않는다(모듈에 저항이 들어 있다)",
  expansion: (g) => `확장 보드(ESP32 38핀 확장 보드 + DevKit) RGB LED 모듈 배선도: 모듈은 보드 위쪽, 핀이 보드 쪽(왼→오 − B G R). 모듈 R → 위 줄 P27 칸 S 핀, G → P25 칸 S 핀, B → P26 칸 S 핀, − → 위 줄 ${g} 핀(검정 G 핀은 모두 GND). 모두 F-F 듀폰선으로 바로 꽂고, 브레드보드와 220Ω 저항은 쓰지 않는다. JUMP 점퍼는 평소 자리(3.3V) 그대로`,
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = draw("plus"); return svgDoc("wr", T.plus, r.body, r.height); },
    devkit: () => { const r = draw("devkit"); return svgDoc("wrk", T.devkit, r.body, r.height); },
    expansion: () => { const r = draw("expansion"); return svgDoc("wrx", T.expansion(r.gnd.label), r.body, r.height); },
  },
};
