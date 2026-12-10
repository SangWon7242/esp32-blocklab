// 센서 "인터럽트" — 풀업 버튼(14번) + LED(2번, 220Ω). 버튼 · LED 자리는 S8(11장)과 같은 꼴, LED 핀만 2번.
// 2번 핀은 Plus 에서는 ANALOG 묶음 맨 아래 줄 S, 기본 보드에서는 아래 줄 D2 라서 선이 보드 안 빈 길(또는 보드 바깥)로 돌아온다.
import { COLORS as C, compose, connectionTable, mfWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, led, resistor } from "../parts.mjs";
import { buttonPullup, ledLeft, ledRight, railCol, railLink } from "./11-button-touch.mjs";

/** Plus: io2(ANALOG S) 에서 보드 안 빈 길로 — 아래로 나가 오른쪽 빈 세로 길, 가운데 가로 빈 띠, 위 핀 두 묶음 사이 틈으로 올라간다 */
function plusIo2Route(b, hole) {
  const { x, y } = b.bounds;
  const p = b.gpio(2);
  const gapX = x + 233, laneY = b.lane.top + 7, colX = x + 122, lowY = y + 293;
  return mfWire(p, hole, C.yellow, [{ x: p.x, y: lowY }, { x: colX, y: lowY }, { x: colX, y: laneY }, { x: gapX, y: laneY }, { x: gapX, y: hole.y + 30 }, { x: hole.x, y: hole.y + 30 }], "orth");
}

function plus() {
  const bb = breadboard({ x: 72, y: 30, cols: 26, rails: { top: true, bottom: true } });
  const b = makePlus({ x: 60, y: bb.y + bb.h + 24 });
  const btn = buttonPullup(bb, 15), lc = ledLeft(bb, 13);
  const s14 = b.gpio(14), s2 = b.gpio(2), gnd = b.power("GND");
  const wires = [
    mfWire(s14, btn.signalHole, C.green), plusIo2Route(b, lc.signalHole),
    mfWire(gnd, bb.rail("bottom", "-", railCol(bb.nearestCol(gnd.x, true))), C.black),
    btn.jumper, lc.jumper, railLink(bb),
  ];
  const rows = [
    { color: C.green, part: `${s14.label} 핀`, to: `${btn.cols.sig}번 줄 (버튼 한쪽 다리)` },
    { color: C.black, part: `버튼 대각선 다리 ${btn.cols.gnd}번 줄`, to: "위 − 줄" },
    { color: C.yellow, part: `${s2.label}`, to: `${lc.cols.sig}번 줄 → 220Ω 저항 → ${lc.cols.anode}번 줄 LED 긴 다리(+)` },
    { color: C.black, part: `LED 짧은 다리(−) ${lc.cols.cathode}번 줄`, to: "아래 − 줄" },
    { color: C.black, part: "GND 핀", to: "아래 − 줄, 위 − 줄 ↔ 아래 − 줄 점퍼" },
  ];
  const table = connectionTable(b.bounds.y + b.bounds.h + 16, "이렇게 꽂아요 — 버튼 · LED 는 브레드보드에", rows, b.legend);
  return { body: compose(b.draw([s14, s2, gnd]), [bb.svg, ...btn.svg, ...lc.svg], wires, [table.svg]), height: table.bottom };
}

function devkit() {
  const bb = breadboard({ x: 72, y: 30, cols: 26, rails: { top: true, bottom: true } });
  const b = makeDevkit({ x: 95, y: bb.y + bb.h + 24 });
  const btn = buttonPullup(bb, 7), lc = ledRight(bb, 11);
  const s14 = b.gpio(14), s2 = b.gpio(2), gnd = b.power("GND", 0);
  const { x, y, w, h } = b.bounds;
  // D2(아래 줄) → 보드 아래로 나가 보드 오른쪽 바깥으로 돌아 브레드보드로 (다른 선과 겹치지 않게)
  const outX = x + w + 18, gapY = y - 12;
  const wires = [
    mfWire(s14, btn.signalHole, C.green),
    mfWire(s2, lc.signalHole, C.yellow, [{ x: s2.x, y: y + h + 14 }, { x: outX, y: y + h + 14 }, { x: outX, y: gapY }, { x: lc.signalHole.x, y: gapY }], "orth"),
    mfWire(gnd, bb.rail("bottom", "-", railCol(bb.nearestCol(gnd.x, true))), C.black),
    btn.jumper, lc.jumper, railLink(bb),
  ];
  const rows = [
    { color: C.green, part: `${s14.label} 핀`, to: `${btn.cols.sig}번 줄 (버튼 한쪽 다리)` },
    { color: C.black, part: `버튼 대각선 다리 ${btn.cols.gnd}번 줄`, to: "위 − 줄" },
    { color: C.yellow, part: `${s2.label} 핀`, to: `${lc.cols.sig}번 줄 → 220Ω 저항 → ${lc.cols.anode}번 줄 LED 긴 다리(+)` },
    { color: C.black, part: `LED 짧은 다리(−) ${lc.cols.cathode}번 줄`, to: "아래 − 줄" },
    { color: C.black, part: "GND 핀", to: "아래 − 줄, 위 − 줄 ↔ 아래 − 줄 점퍼" },
  ];
  const table = connectionTable(y + h + 36, "이렇게 꽂아요 — 버튼 · LED 는 브레드보드에", rows, b.legend);
  return { body: compose(b.draw([s14, s2, gnd]), [bb.svg, ...btn.svg, ...lc.svg], wires, [table.svg]), height: table.bottom };
}

/**
 * 확장 보드: 브레드보드는 보드 위. 버튼 → 위 줄 P14 칸 S 핀 (P14 칸 바로 위 줄에 버튼 신호 다리가 오게 브레드보드를 둔다).
 * 검정 G 줄은 모두 GND 라 아래 − 줄 · 두 − 줄 잇는 점퍼가 없다: 버튼 대각선 다리는 위 − 줄 → 브레드보드 왼쪽 바깥으로 돌아 P13 칸 G 핀,
 * LED 짧은 다리 줄은 바로 아래 G 핀으로 곧게. LED 는 신호 줄 왼쪽으로 (짧은 다리 GND 선이 P2 선과 엇갈리지 않게).
 * LED 의 P2 는 아래 줄 칸이라 선이 보드 아래로 나가 보드 오른쪽 바깥으로 돌아 올라온다 (보드를 x 18 로 조금 왼쪽에 두어 길을 낸다).
 * 맨 부품뿐이라 점퍼는 평소 자리(3.3V). 점퍼 메모는 왼쪽(오른쪽 메모 자리를 P2 선이 지나가서).
 */
/** LED 회로(왼쪽으로, − 줄 점퍼 없이): 신호 (k, j) → 저항 (k,h)~(k-5,h) → 긴 다리 (k-5, f), 짧은 다리 (k-6, f) · GND 선은 (k-6, j) */
function ledLeftNoRail(bb, k, color = "#e03131") {
  [k, k - 5, k - 6].forEach((c) => bb.tint(c, "bottom"));
  const svg = [resistor(bb.hole(k, "h"), bb.hole(k - 5, "h"), { label: "220Ω" }).svg, led(bb.hole(k - 5, "f"), bb.hole(k - 6, "f"), color).svg];
  return { svg, signalHole: bb.hole(k, "j"), cathodeHole: bb.hole(k - 6, "j"), cols: { sig: k, anode: k - 5, cathode: k - 6 } };
}

function expansion() {
  const bb = breadboard({ x: 53, y: 30, cols: 28, rails: { top: true, bottom: false } });
  const b = makeExpansion({ x: 18, y: bb.y + bb.h + 30, jumper: "3V3" });
  const btn = buttonPullup(bb, 17), lc = ledLeftNoRail(bb, 27);
  const s14 = b.gpio(14), s2 = b.gpio(2);
  const { x, y, w, h } = b.bounds;
  const outX = x + w + 6, lowY = y + 314 + 12, gapY = y - 12;
  // 위 − 줄 왼쪽 끝 → 브레드보드 왼쪽 바깥 → 보드 바로 위 → 가까운 G 핀 (5V 칸은 헷갈리지 않게 건너뛴다)
  const railStart = bb.rail("top", "-", 1), sideX = bb.x - 10;
  const gBtn = b.ground({ x: sideX, y }, { side: "top", avoid: [s14, "top:5V:S"] });
  const gLed = b.ground(lc.cathodeHole, { side: "top", avoid: [s14, gBtn] });
  const wires = [
    mfWire(s14, btn.signalHole, C.green),
    mfWire(s2, lc.signalHole, C.yellow, [{ x: s2.x, y: lowY }, { x: outX, y: lowY }, { x: outX, y: gapY }, { x: lc.signalHole.x, y: gapY }], "orth"),
    mfWire(gBtn, railStart, C.black, [{ x: gBtn.x, y: gapY }, { x: sideX, y: gapY }, { x: sideX, y: railStart.y }], "orth"),
    btn.jumper,
    mfWire(gLed, lc.cathodeHole, C.black),
  ];
  const rows = [
    { color: C.green, part: `${s14.label} 칸 S 핀`, to: `${btn.cols.sig}번 줄 (버튼 한쪽 다리)` },
    { color: C.black, part: `버튼 대각선 다리 ${btn.cols.gnd}번 줄`, to: "위 − 줄" },
    { color: C.black, part: `위 줄 ${gBtn.label} 핀 (검정 G 는 모두 GND)`, to: "위 − 줄 (브레드보드 왼쪽 바깥으로)" },
    { color: C.yellow, part: `${s2.label} 칸 S 핀 (아래 줄)`, to: `${lc.cols.sig}번 줄 → 220Ω 저항 → ${lc.cols.anode}번 줄 LED 긴 다리(+)` },
    { color: C.black, part: `LED 짧은 다리(−) ${lc.cols.cathode}번 줄`, to: `위 줄 ${gLed.label} 핀` },
  ];
  const table = connectionTable(y + h + 16, "이렇게 꽂아요 — 버튼 · LED 는 브레드보드에", rows, b.legend);
  return { body: compose(b.draw([s14, s2, gBtn, gLed], { note: "left" }), [bb.svg, ...btn.svg, ...lc.svg], wires, [table.svg]), height: table.bottom, btn: btn.cols, led: lc.cols, gBtn, gLed };
}

const T = {
  plus: "인터럽트 배선도(ESP32 Plus 확장 보드): 버튼은 브레드보드 가운데 홈에 걸쳐 15 · 17번 줄에 꽂고, 보드 위쪽 io14 핀 → 15번 줄(버튼 한쪽 다리), 대각선 반대쪽 17번 줄 → 위 − 줄. LED 는 ANALOG 묶음 맨 아래 io2 의 S 핀 → 13번 줄 → 220Ω 저항 → 8번 줄의 긴 다리(+), 짧은 다리(−) 7번 줄 → 아래 − 줄. 보드 GND → 아래 − 줄, 위 − 줄과 아래 − 줄은 점퍼로 이어요",
  devkit: "기본 보드(ESP32 DevKit 38핀) 인터럽트 배선도: 버튼은 브레드보드 가운데 홈에 걸쳐 7 · 9번 줄에 꽂고, D14 핀 → 7번 줄(버튼 한쪽 다리), 대각선 반대쪽 9번 줄 → 위 − 줄. LED 는 아래 줄 D2 핀 → 보드 바깥으로 돌아 11번 줄 → 220Ω 저항 → 15번 줄의 긴 다리(+), 짧은 다리(−) 16번 줄 → 아래 − 줄. 보드 위 줄 GND → 아래 − 줄, 위 − 줄과 아래 − 줄은 점퍼로 이어요",
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wbi", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wbik", T.devkit, r.body, r.height); },
    expansion: () => {
      const r = expansion(), { btn, led, gBtn, gLed } = r;
      const title = `확장 보드(ESP32 38핀 확장 보드 + DevKit) 인터럽트 배선도: 버튼은 브레드보드 가운데 홈에 걸쳐 ${btn.sig} · ${btn.gnd}번 줄에 꽂고, 위 줄 P14 칸 S 핀 → ${btn.sig}번 줄(버튼 한쪽 다리), 대각선 반대쪽 ${btn.gnd}번 줄 → 위 − 줄 → 브레드보드 왼쪽 바깥으로 돌아 위 줄 ${gBtn.label} 핀(검정 G 핀은 모두 GND). LED 는 아래 줄 P2 칸 S 핀 → 보드 오른쪽 바깥으로 돌아 ${led.sig}번 줄 → 220Ω 저항 → ${led.anode}번 줄의 긴 다리(+), 짧은 다리(−) ${led.cathode}번 줄 → 바로 아래 위 줄 ${gLed.label} 핀. 아래 − 줄은 안 써요. JUMP 점퍼는 3.3V 쪽`;
      return svgDoc("wbix", title, r.body, r.height);
    },
  },
};
