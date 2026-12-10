// 융합 F10 "감성 스마트 무드등" — RGB LED 모듈(R G B −: 빨강 27 · 초록 25 · 파랑 26, 저항은 모듈 기판에), 가변저항(가운데 → 39),
// 모드 버튼(14, 풀업). 버튼 · 가변저항은 보드 위 브레드보드(+ − 줄은 위 · 아래 둘, 두 − 줄은 오른쪽 끝 바깥 점퍼로 잇는다),
// RGB LED 모듈은 브레드보드와 보드 사이 오른쪽에 핀이 아래(왼→오 − B G R)를 보게 두고 R · G · B 는 F-F 선으로 보드 핀에 바로(23장 버튼 왕과 같은 꼴).
// 모듈 − 는 Plus · DevKit 은 아래 − 줄(M-F), 확장 보드는 위 − 줄 오른쪽 끝(M-F, 브레드보드 오른쪽 바깥으로).
// 버튼은 대각선: 한쪽 다리 줄(j 칸) ← 14번, 반대쪽 다리 줄(a 칸) → 위 − 줄.
// Plus: 39 · 3V3 이 아래 줄이라 두 선만 보드 왼쪽 바깥 길로 올라와 가변저항 다리에 바로 (+ 줄 없이).
// DevKit: VN(39) 이 위 줄이라 가변저항은 아래 + − 줄에서 3V3 · GND 를 받는다. 3V3(아래 줄)만 보드 왼쪽 바깥 길로 + 줄에.
// 확장 보드: P14 · P27 · P26 · P25 · SVN(39) · GND 가 모두 위 줄 → 브레드보드는 보드 위(DevKit 과 같은 꼴). 아래 + 줄은 전원 헤더 3V
//   (점퍼와 상관없이 3.3V — 가변저항이 39번에 3.3V 넘게 주지 않게). 위 − 줄(버튼 · RGB)은 브레드보드 왼쪽 바깥으로 내려와 전원 헤더 GND,
//   가변저항 − 다리 줄은 아래 − 줄 없이 바로 아래 위 줄 G 핀(검정 G 핀은 모두 GND). 점퍼는 평소 자리(3.3V).
import { COLORS as C, compose, connectionTable, mfWire, mmWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, button, potentiometer } from "../parts.mjs";
import { railCol } from "./35-random-hammer.mjs";
import { placeBoardBelow, rgbLaneY, rgbModuleRows, rgbModuleSet } from "./rgb-module-kit.mjs";

/** 브레드보드는 위에 넓게(y 30, "크게 보기" 자리 비움), RGB LED 모듈은 브레드보드와 보드 사이 오른쪽 빈자리 */
const BB_Y = 30;
const modYOf = (bb) => bb.y + bb.h + 34;

/** 풀업 버튼: 다리 (c,e)(c+2,e)(c,f)(c+2,f). 신호 = (c+2, j), 대각선 (c, a) → 위 − 줄 */
function buttonUp(bb, c) {
  const b = button(bb, c);
  bb.tint(c, "top");
  bb.tint(c + 2, "bottom");
  return { svg: b.svg, jumper: mmWire(bb.hole(c, "a"), bb.rail("top", "-", railCol(c)), C.black), sigHole: bb.hole(c + 2, "j"), cols: { gnd: c, sig: c + 2 } };
}

/** 위 − 줄과 아래 − 줄을 브레드보드 오른쪽 끝 바깥으로 잇는 점퍼 */
function railLinkRight(bb, col) {
  const t = bb.rail("top", "-", col), u = bb.rail("bottom", "-", col);
  const x = bb.x + bb.w + 10;
  return mmWire(t, u, C.black, [{ x, y: t.y }, { x, y: u.y }], "orth");
}

/* ───── ESP32 Plus ───── */
function plus() {
  const bb = breadboard({ x: 60, y: BB_Y, cols: 19, rails: { top: true, bottom: true } });
  const MOD_Y = modYOf(bb), mx = 470;
  const lY = rgbLaneY(MOD_Y, bb.y + bb.h);
  const b = placeBoardBelow((y) => makePlus({ x: 96, y }), bb.y + bb.h + 34, lY);
  const parts = [bb.svg], wires = [], used = [];

  // RGB LED 모듈: 브레드보드와 보드 사이 오른쪽. R · G · B → io27 · io25 · io26 (F-F), − → 모듈 왼쪽 위 아래 − 줄 (M-F)
  const t = { R: b.gpio(27), G: b.gpio(25), B: b.gpio(26) };
  const mHole = bb.rail("bottom", "-", railCol(bb.nearestCol(mx - 16, true)));
  const rgb = rgbModuleSet({ x: mx, y: MOD_Y, t, laneY: lY, gnd: { hole: mHole } });
  wires.push(...rgb.wires);
  const [sR, sG, sB] = [t.R, t.G, t.B];
  // 버튼: 15 · 17번 줄. io14 → (17, j), (15, a) → 위 − 줄
  const btn = buttonUp(bb, 15);
  const s14 = b.gpio(14);
  wires.push(mfWire(s14, btn.sigHole, C.purple), btn.jumper);
  // GND(위 한 줄) → 아래 − 줄, 두 − 줄 잇기
  const gnd = b.power("GND");
  wires.push(mfWire(gnd, bb.rail("bottom", "-", railCol(bb.nearestCol(gnd.x, true))), C.black), railLinkRight(bb, 19));
  used.push(sR, sG, sB, s14, gnd);

  // 가변저항: 2 · 3 · 4번 줄 (f 칸). 2 → 아래 − 줄, 3(가운데) ← io39, 4 ← 3V3. 39 · 3V3 은 아래 줄이라 보드 왼쪽 바깥 길로
  [2, 3, 4].forEach((c) => bb.tint(c, "bottom"));
  parts.push(potentiometer(bb.hole(2, "f"), bb.hole(3, "f"), bb.hole(4, "f")).svg);
  wires.push(mmWire(bb.hole(2, "j"), bb.rail("bottom", "-", 2), C.black));
  const k39 = b.gpio(39), v33 = b.power("3V3");
  const bot = b.bounds.y + b.bounds.h, corr = bb.y + bb.h + 10;
  wires.push(mfWire(k39, bb.hole(3, "j"), C.teal, [{ x: k39.x, y: bot + 22 }, { x: 24, y: bot + 22 }, { x: 24, y: corr }, { x: bb.hole(3, "j").x, y: corr }], "orth"));
  wires.push(mfWire(v33, bb.hole(4, "j"), C.red, [{ x: v33.x, y: bot + 12 }, { x: 38, y: bot + 12 }, { x: 38, y: corr + 12 }, { x: bb.hole(4, "j").x, y: corr + 12 }], "orth"));
  used.push(k39, v33);

  parts.push(rgb.svg, btn.svg);
  const rows = [
    ...rgbModuleRows(t, (p) => p.label, "아래 − 줄 (M-F 선, 모듈 왼쪽 위)"),
    { color: C.purple, part: "io14", to: "17번 줄 (버튼 한쪽 다리)" },
    { color: C.black, part: "버튼 대각선 다리 15번 줄", to: "위 − 줄" },
    { color: C.black, part: "GND (위 한 줄)", to: "아래 − 줄, 위 − 줄 ↔ 아래 − 줄 점퍼" },
    { color: C.teal, part: "io39 (아래 줄)", to: "3번 줄 가변저항 가운데 다리 (보드 바깥으로)" },
    { color: C.red, part: "3V3 (아래 줄)", to: "4번 줄 가변저항 다리 (보드 바깥으로)" },
    { color: C.black, part: "가변저항 2번 줄 다리", to: "아래 − 줄" },
  ];
  const table = connectionTable(bot + 44, "이렇게 꽂아요 — 버튼 · 가변저항은 브레드보드, RGB LED 모듈은 보드에 바로", rows, "plus", { columns: 1 });
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 기본 보드(DevKit 38핀) ───── */
function devkit() {
  const bb = breadboard({ x: 96, y: BB_Y, cols: 16, rails: { top: true, bottom: true } });
  const MOD_Y = modYOf(bb), mx = 476;
  const lY = rgbLaneY(MOD_Y, bb.y + bb.h);
  const b = placeBoardBelow((y) => makeDevkit({ x: 110, y }), bb.y + bb.h + 40, lY);
  const parts = [bb.svg], wires = [], used = [];
  const R = (s, c) => bb.rail("bottom", s, c);

  // RGB LED 모듈: 브레드보드와 보드 사이 오른쪽. R · G · B → D27 · D25 · D26 (F-F), − → 모듈 왼쪽 위 아래 − 줄 (M-F)
  const t = { R: b.gpio(27), G: b.gpio(25), B: b.gpio(26) };
  const rgb = rgbModuleSet({ x: mx, y: MOD_Y, t, laneY: lY, gnd: { hole: R("-", railCol(bb.nearestCol(mx - 16, true))) } });
  wires.push(...rgb.wires);
  const [sR, sG, sB] = [t.R, t.G, t.B];
  // 버튼: 6 · 8번 줄. D14 → (8, j), (6, a) → 위 − 줄
  const btn = buttonUp(bb, 6);
  const s14 = b.gpio(14);
  wires.push(mfWire(s14, btn.sigHole, C.purple), btn.jumper);
  // GND → 아래 − 줄, 3V3(위 줄 끝) → 보드 왼쪽 바깥 길 → 아래 + 줄, 두 − 줄 잇기
  const gnd = b.power("GND", 0), v33 = b.power("3V3");
  wires.push(mfWire(gnd, R("-", 3), C.black));
  wires.push(mfWire(v33, R("+", 1), C.red, [{ x: v33.x, y: v33.y + 22 }, { x: 44, y: v33.y + 22 }, { x: 44, y: R("+", 1).y }], "orth"));
  wires.push(railLinkRight(bb, 16));
  used.push(sR, sG, sB, s14, gnd, v33);

  // 가변저항: 11 · 12 · 13번 줄 (f 칸). 12(가운데) ← VN(39), 11 → + 줄(10번 칸으로 비스듬히, − 줄 구멍을 피해), 13 → − 줄
  [11, 12, 13].forEach((c) => bb.tint(c, "bottom"));
  parts.push(potentiometer(bb.hole(11, "f"), bb.hole(12, "f"), bb.hole(13, "f")).svg);
  const k39 = b.gpio(39);
  wires.push(mfWire(k39, bb.hole(12, "j"), C.teal));
  wires.push(mmWire(bb.hole(11, "j"), R("+", 10), C.red, [], "line"));
  wires.push(mmWire(bb.hole(13, "j"), R("-", 13), C.black));
  used.push(k39);

  parts.push(rgb.svg, btn.svg);
  const rows = [
    ...rgbModuleRows(t, (p) => p.label, "아래 − 줄 (M-F 선, 모듈 왼쪽 위)"),
    { color: C.purple, part: "D14", to: "8번 줄 (버튼 한쪽 다리)" },
    { color: C.black, part: "버튼 대각선 다리 6번 줄", to: "위 − 줄" },
    { color: C.red, part: "3V3 (위 줄 끝)", to: "아래 + 줄 (보드 바깥으로)" },
    { color: C.black, part: "GND", to: "아래 − 줄, 위 − 줄 ↔ 아래 − 줄 점퍼" },
    { color: C.teal, part: k39.label, to: "12번 줄 가변저항 가운데 다리" },
    { colors: [C.red, C.black], part: "가변저항 11 · 13번 줄", to: "아래 + 줄 · − 줄" },
  ];
  const table = connectionTable(b.bounds.y + b.bounds.h + 34, "이렇게 꽂아요 — 버튼 · 가변저항은 브레드보드, RGB LED 모듈은 보드에 바로", rows, "devkit", { columns: 1 });
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit): 점퍼 3.3V ───── */
function expansion() {
  const bb = breadboard({ x: 72, y: BB_Y, cols: 20, rails: { top: true, bottom: true } });
  const MOD_Y = modYOf(bb);
  const lane = (k) => bb.y + bb.h + 10 + k * 8;
  const lY = rgbLaneY(MOD_Y, lane(2));
  const b = placeBoardBelow((y) => makeExpansion({ x: 22, y, jumper: "3V3" }), bb.y + bb.h + 46, lY + 12); // 모듈 − 선이 R 길 아래로 한 줄 더
  const parts = [bb.svg], wires = [], used = [];
  const R = (s, c) => bb.rail("bottom", s, c);

  // 버튼: 12 · 14번 줄. P14 → (14, j), (12, a) → 위 − 줄
  const btn = buttonUp(bb, 12);
  const s14 = b.gpio(14);
  wires.push(mfWire(s14, btn.sigHole, C.purple, [{ x: s14.x, y: lane(2) }, { x: btn.sigHole.x, y: lane(2) }], "orth"), btn.jumper);
  // RGB LED 모듈: 브레드보드와 보드 사이 오른쪽. R · G · B → P27 · P25 · P26 칸 S (F-F),
  //   − → 모듈 오른쪽 · 브레드보드 오른쪽 바깥으로 올라가 위 − 줄 오른쪽 끝 (M-F, 위 − 줄은 전원 헤더 GND 에 이어져 있다)
  const t = { R: b.gpio(27), G: b.gpio(25), B: b.gpio(26) };
  const [sR, sG, sB] = [t.R, t.G, t.B];
  const mx = 474, gHole = bb.rail("top", "-", railCol(30));
  const mMinus = { x: mx + 43, y: MOD_Y + 158 };
  const gx = mx + 146 + 10, gy = lY + 3 * 12 + 10; // − 는 B · G · R 길 아래로 지나 오른쪽 바깥으로
  const rgb = rgbModuleSet({ x: mx, y: MOD_Y, t, laneY: lY, gnd: { hole: gHole }, gndVia: [{ x: mMinus.x, y: gy }, { x: gx, y: gy }, { x: gx, y: gHole.y }] });
  wires.push(...rgb.wires);
  used.push(s14, sR, sG, sB);

  // 전원: 전원 헤더 3V → 헤더 GND 핀 사이로 올라가 아래 + 줄. 위 − 줄 1번 칸 → 브레드보드 왼쪽 바깥으로 내려와 전원 헤더 GND
  //   (위 − 줄에서 가장 가까운 GND — 위 줄 G 핀은 보드 가운데라 더 멀다)
  const gnd = b.power("GND", 2), v33 = b.power("3V3", 1);
  const p5 = R("+", 5);
  wires.push(mfWire(v33, p5, C.red, [{ x: p5.x, y: v33.y }], "orth"));
  { const t = bb.rail("top", "-", 1), x = bb.x - 10, y = b.bounds.y - 14; wires.push(mfWire(gnd, t, C.black, [{ x: gnd.x, y }, { x, y }, { x, y: t.y }], "orth")); }
  used.push(gnd, v33);

  // 가변저항: 17 · 18 · 19번 줄 (f 칸). 18(가운데) ← SVN(39), 17 → − 줄, 19 → + 줄
  [17, 18, 19].forEach((c) => bb.tint(c, "bottom"));
  parts.push(potentiometer(bb.hole(17, "f"), bb.hole(18, "f"), bb.hole(19, "f")).svg);
  const k39 = b.gpio(39), hM = bb.hole(18, "j");
  wires.push(mfWire(k39, hM, C.teal, [], "line")); // 곧은 선: 모듈 왼쪽 아래 모서리를 비켜 간다
  // 17번 줄 → 가까운 G 핀 (SVN 선 · 모듈 선과 엇갈리지 않는 칸)
  const h17 = bb.hole(17, "j");
  const gPot = b.ground(h17, { side: "top", avoid: [...used, k39, b.gpio(36)] });
  wires.push(mfWire(gPot, h17, C.black));
  wires.push(mmWire(bb.hole(19, "j"), R("+", 19), C.red, [], "line"));
  used.push(k39, gPot);

  parts.push(rgb.svg, btn.svg);
  const rows = [
    ...rgbModuleRows(t, (p) => `${p.label} 칸 S`, "위 − 줄 오른쪽 끝 (M-F 선, 브레드보드 오른쪽 바깥으로)"),
    { color: C.purple, part: "P14 칸 S", to: "14번 줄 (버튼 한쪽 다리)" },
    { color: C.black, part: "버튼 대각선 다리 12번 줄", to: "위 − 줄" },
    { color: C.red, part: "전원 헤더 3V", to: "아래 + 줄 (헤더 GND 핀 사이로)" },
    { color: C.black, part: "전원 헤더 GND", to: "위 − 줄 (브레드보드 왼쪽 바깥으로)" },
    { color: C.teal, part: "SVN(39) 칸 S", to: "18번 줄 가변저항 가운데 다리" },
    { colors: [C.black, C.red], part: "가변저항 17 · 19번 줄", to: `위 줄 ${gPot.label} 핀 · 아래 + 줄 (검정 G 는 모두 GND)` },
  ];
  const table = connectionTable(b.bounds.y + b.bounds.h + 40, "이렇게 꽂아요 — 버튼 · 가변저항은 브레드보드, RGB LED 모듈은 보드에 바로", rows, b.legend, { columns: 1 });
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom, gPot };
}

const T = {
  plus: "감성 스마트 무드등 배선도(ESP32 Plus 확장 보드): 브레드보드는 보드 위, RGB LED 모듈은 브레드보드와 보드 사이 오른쪽에 핀이 보드 쪽(왼→오 − B G R). 모듈 R → io27, G → io25, B → io26 은 F-F 선으로 보드에 바로, − → 모듈 왼쪽 위 아래 − 줄(M-F 선). 버튼은 가운데 홈에 걸쳐 15 · 17번 줄: io14 → 17번 줄, 대각선 15번 줄 → 위 − 줄. 위쪽 GND → 아래 − 줄, 두 − 줄은 점퍼로. 가변저항은 2 · 3 · 4번 줄: 가운데 3번 줄 ← 아래 줄 io39, 4번 줄 ← 아래 줄 3V3 (두 선은 보드 바깥으로 돌아), 2번 줄 → 아래 − 줄. 220Ω 저항은 쓰지 않는다(모듈에 들어 있다)",
  expansion: "확장 보드(ESP32 38핀 확장 보드 + DevKit) 감성 스마트 무드등 배선도: JUMP 점퍼는 3.3V 쪽(평소 자리). 브레드보드는 보드 위, RGB LED 모듈은 브레드보드와 보드 사이 오른쪽에 핀이 보드 쪽(왼→오 − B G R). 모듈 R → P27 칸 S 핀, G → P25 칸 S 핀, B → P26 칸 S 핀은 F-F 선으로 바로, − → 모듈 오른쪽 · 브레드보드 오른쪽 바깥으로 올라가 위 − 줄 오른쪽 끝(M-F 선). 버튼은 가운데 홈에 걸쳐 12 · 14번 줄: P14 칸 S 핀 → 14번 줄, 대각선 12번 줄 → 위 − 줄. 전원 헤더 GND → 브레드보드 왼쪽 바깥으로 올라가 위 − 줄, 전원 헤더 3V → 헤더 GND 핀 사이로 올라가 아래 + 줄. 가변저항은 17 · 18 · 19번 줄: 가운데 18번 줄 ← SVN(39) 칸 S 핀, 17번 줄 → 위 줄 P12 칸 G 핀(검정 G 핀은 모두 GND), 19번 줄 → 아래 + 줄",
  devkit: "기본 보드(ESP32 DevKit 38핀) 감성 스마트 무드등 배선도: 브레드보드는 보드 위, RGB LED 모듈은 브레드보드와 보드 사이 오른쪽에 핀이 보드 쪽(왼→오 − B G R). 모듈 R → D27, G → D25, B → D26 은 F-F 선으로 보드에 바로, − → 모듈 왼쪽 위 아래 − 줄(M-F 선). 버튼은 가운데 홈에 걸쳐 6 · 8번 줄: D14 → 8번 줄, 대각선 6번 줄 → 위 − 줄. GND → 아래 − 줄, 3V3 → 보드 바깥으로 돌아 아래 + 줄, 두 − 줄은 점퍼로. 가변저항은 11 · 12 · 13번 줄: 가운데 12번 줄 ← VN(39), 11번 줄 → + 줄, 13번 줄 → − 줄. 220Ω 저항은 쓰지 않는다(모듈에 들어 있다)",
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wml", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wmlk", T.devkit, r.body, r.height); },
    expansion: () => { const r = expansion(); return svgDoc("wmlx", T.expansion, r.body, r.height); },
  },
};
