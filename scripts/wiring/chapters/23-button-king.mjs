// 센서 "버튼 왕" — 풀업 버튼(14번) + RGB LED 모듈(R G B −, 빨강 27 · 초록 25 · 파랑 26, 저항은 모듈 기판에).
// 버튼은 브레드보드(가운데 홈에 걸치고 대각선 다리 → 위 − 줄), 모듈은 브레드보드 오른쪽에 핀이 아래(왼→오 − B G R)를 보게 두고
// R · G · B 는 F-F 선으로 보드 핀에 바로.
// Plus · DevKit: 보드 GND → 아래 − 줄, 두 − 줄은 점퍼로 잇고, 모듈 − 는 M-F 선으로 아래 − 줄 오른쪽 끝.
// 확장 보드: 위 − 줄 오른쪽 끝 → 가까운 G 핀, 모듈 − 는 F-F 선으로 버튼 왼쪽 G 핀(검정 G 는 모두 GND).
import { COLORS as C, compose, connectionTable, mfWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard } from "../parts.mjs";
import { buttonPullup, railCol, railLink } from "./11-button-touch.mjs";
import { placeBoardBelow, rgbLaneY, rgbModuleRows, rgbModuleSet } from "./rgb-module-kit.mjs";

const MOD_Y = 34;
/** 모듈 선은 브레드보드 아래로(선이 브레드보드 구멍 위를 지나지 않게) */
const laneY = (bb) => rgbLaneY(MOD_Y, bb.y + bb.h);

function draw(kind, bb, btnCol) {
  const ex = kind === "expansion";
  const mk = kind === "plus" ? (y) => makePlus({ x: 60, y }) : kind === "devkit" ? (y) => makeDevkit({ x: 95, y }) : (y) => makeExpansion({ x: 22, y, jumper: "3V3" });
  const b = placeBoardBelow(mk, bb.y + bb.h + (ex ? 30 : 24), laneY(bb));
  const btn = buttonPullup(bb, btnCol);
  const s14 = b.gpio(14), t = { R: b.gpio(27), G: b.gpio(25), B: b.gpio(26) };
  const pin = (p) => (ex ? `위 줄 ${p.label} 칸 S 핀` : `${p.label} 핀`);
  const modX = bb.x + bb.w + (ex ? 26 : 16);
  let gnd, gndWires, modGnd, gndTo;
  if (ex) {
    // 위 − 줄 오른쪽 끝 → 브레드보드 오른쪽 바깥으로 곧게 내려가 가장 가까운 G 핀
    const railEnd = bb.rail("top", "-", bb.nearestCol(bb.x + bb.w, true));
    gnd = b.ground({ x: bb.x + bb.w + 10, y: b.bounds.y }, { side: "top", avoid: [s14, t.R, t.G, t.B] });
    gndWires = [mfWire(gnd, railEnd, C.black, [{ x: gnd.x, y: railEnd.y }], "orth"), btn.jumper];
    modGnd = b.ground({ x: s14.x - 40, y: s14.y }, { side: "top", avoid: [s14, t.R, t.G, t.B, gnd] });
    gndTo = `위 줄 ${modGnd.label} 핀 (검정 G 는 모두 GND)`;
  } else {
    gnd = b.power("GND");
    gndWires = [mfWire(gnd, bb.rail("bottom", "-", railCol(bb.nearestCol(gnd.x, true))), C.black), btn.jumper, railLink(bb)];
    modGnd = null;
    gndTo = "아래 − 줄 오른쪽 끝 (M-F 선)";
  }
  const railHole = ex ? null : bb.rail("bottom", "-", railCol(bb.nearestCol(bb.x + bb.w - 20, true)));
  const rgb = rgbModuleSet({ x: modX, y: MOD_Y, t, laneY: laneY(bb), gnd: ex ? { pin: modGnd } : { hole: railHole } });
  const wires = [mfWire(s14, btn.signalHole, C.purple), ...rgb.wires, ...gndWires];
  const rows = [
    ...rgbModuleRows(t, pin, gndTo),
    { color: C.purple, part: pin(s14), to: `${btn.cols.sig}번 줄 (버튼 한쪽 다리)` },
    { color: C.black, part: `버튼 대각선 다리 ${btn.cols.gnd}번 줄`, to: "위 − 줄" },
    ex
      ? { color: C.black, part: `위 줄 ${gnd.label} 핀 (검정 G 는 모두 GND)`, to: "위 − 줄 (브레드보드 오른쪽 바깥으로)" }
      : { color: C.black, part: "GND 핀", to: "아래 − 줄, 위 − 줄 ↔ 아래 − 줄 점퍼" },
  ];
  const used = [s14, t.R, t.G, t.B, gnd, ...(modGnd ? [modGnd] : [])];
  const table = connectionTable(b.bounds.y + b.bounds.h + (ex ? 12 : 16), "이렇게 꽂아요 — 버튼은 브레드보드, RGB LED 모듈은 보드에 바로", rows, b.legend);
  return { body: compose(b.draw(used), [bb.svg, ...btn.svg, rgb.svg], wires, [table.svg]), height: table.bottom, btn: btn.cols, gnd, modGnd };
}

const T = {
  plus: "버튼 왕 배선도(ESP32 Plus 확장 보드): 버튼은 브레드보드 가운데 홈에 걸쳐 11 · 13번 줄에 꽂고 io14 → 11번 줄, 대각선 반대쪽 13번 줄 → 위 − 줄. 보드 GND → 아래 − 줄, 위 − 줄과 아래 − 줄은 점퍼로 이어요. RGB LED 모듈은 브레드보드 오른쪽, 핀이 보드 쪽(왼→오 − B G R): 모듈 R → io27, G → io25, B → io26 은 F-F 선으로 보드에 바로, − → 아래 − 줄(M-F 선). 220Ω 저항은 쓰지 않는다(모듈에 들어 있다)",
  devkit: "기본 보드(ESP32 DevKit 38핀) 버튼 왕 배선도: 버튼은 브레드보드 가운데 홈에 걸쳐 5 · 7번 줄에 꽂고 D14 → 5번 줄, 대각선 반대쪽 7번 줄 → 위 − 줄. 보드 GND → 아래 − 줄, 위 − 줄과 아래 − 줄은 점퍼로 이어요. RGB LED 모듈은 브레드보드 오른쪽, 핀이 보드 쪽(왼→오 − B G R): 모듈 R → D27, G → D25, B → D26 은 F-F 선으로 보드에 바로, − → 아래 − 줄(M-F 선). 220Ω 저항은 쓰지 않는다(모듈에 들어 있다)",
};

/** 확장 보드: 위 줄 칸(P14 · P27 · P26 · P25 · G 핀)만 쓰니 브레드보드는 보드 위. 맨 부품뿐이라 점퍼는 평소 자리(3.3V). 아래 − 줄은 없다 */
const expansionTitle = ({ btn, gnd, modGnd }) =>
  `확장 보드(ESP32 38핀 확장 보드 + DevKit) 버튼 왕 배선도: 버튼은 가운데 홈에 걸쳐 ${btn.sig} · ${btn.gnd}번 줄에 꽂고 P14 칸 S 핀 → ${btn.sig}번 줄, 대각선 반대쪽 ${btn.gnd}번 줄 → 위 − 줄. 위 − 줄 → 브레드보드 오른쪽 바깥으로 곧게 내려가 위 줄 ${gnd.label} 핀(검정 G 핀은 모두 GND). RGB LED 모듈은 브레드보드 오른쪽, 핀이 보드 쪽(왼→오 − B G R): 모듈 R → 위 줄 P27 칸 S 핀, G → P25 칸 S 핀, B → P26 칸 S 핀, − → 위 줄 ${modGnd.label} 핀, 모두 F-F 선으로 바로. 220Ω 저항은 쓰지 않는다. JUMP 점퍼는 3.3V 쪽`;

const BB = () => breadboard({ x: 72, y: 8, cols: 16, rails: { top: true, bottom: true } });

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = draw("plus", BB(), 11); return svgDoc("wbk", T.plus, r.body, r.height); },
    devkit: () => { const r = draw("devkit", BB(), 5); return svgDoc("wbkk", T.devkit, r.body, r.height); },
    expansion: () => {
      const r = draw("expansion", breadboard({ x: 40, y: 8, cols: 23, rails: { top: true, bottom: false } }), 19);
      return svgDoc("wbkx", expansionTitle(r), r.body, r.height);
    },
  },
};
