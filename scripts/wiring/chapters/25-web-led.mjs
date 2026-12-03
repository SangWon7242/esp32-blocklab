// 센서 "폰으로 켜는 LED" — LED(2번) + 220Ω 저항. 1장과 같은 회로에서 핀만 2번.
// 2번 핀은 Plus 의 ANALOG 묶음 맨 아래 줄, 기본 보드의 아래 줄이라 두 보드 모두 브레드보드를 보드 **아래**에 둔다.
import { COLORS as C, compose, connectionTable, mfWire, mmWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, led, resistor } from "../parts.mjs";
import { railCol } from "./11-button-touch.mjs";

/**
 * 위에서 내려오는 LED 회로: 신호 (k, a) → 저항 (k,c)~(k+4,c) → 긴 다리 (k+4, e), 짧은 다리 (k+5, e) → (k+5, a) → 위 − 줄.
 * rail: false 면 − 줄 점퍼 없이 (확장 보드: 짧은 다리 줄 (k+5, a) = cathodeHole 에서 G 핀으로 바로)
 */
function ledFromTop(bb, k, { rail = true } = {}) {
  [k, k + 4, k + 5].forEach((c) => bb.tint(c, "top"));
  const svg = [resistor(bb.hole(k, "c"), bb.hole(k + 4, "c"), { label: "220Ω" }).svg, led(bb.hole(k + 4, "e"), bb.hole(k + 5, "e"), "#e03131", { up: false }).svg];
  const jumper = rail ? mmWire(bb.hole(k + 5, "a"), bb.rail("top", "-", railCol(k + 5)), C.black) : null;
  return { svg, jumper, signalHole: bb.hole(k, "a"), cathodeHole: bb.hole(k + 5, "a"), cols: { sig: k, anode: k + 4, cathode: k + 5 } };
}

function draw(b, k) {
  const bb = breadboard({ x: 72, y: b.bounds.y + b.bounds.h + 24, cols: 26, rails: { top: true, bottom: false } });
  const lc = ledFromTop(bb, k);
  const sig = b.gpio(2), gnd = b.power("GND", 1);
  const wires = [mfWire(sig, lc.signalHole, C.yellow), mfWire(gnd, bb.rail("top", "-", railCol(bb.nearestCol(gnd.x, true))), C.black), lc.jumper];
  const rows = [
    { color: C.yellow, part: `${sig.label}${b.id === "plus" ? "" : " 핀"}`, to: `${lc.cols.sig}번 줄 → 220Ω 저항 → ${lc.cols.anode}번 줄 LED 긴 다리(+)` },
    { color: C.black, part: `LED 짧은 다리(−) ${lc.cols.cathode}번 줄`, to: "− 줄 → GND" },
  ];
  const table = connectionTable(bb.y + bb.h + 16, "이렇게 꽂아요 — LED 는 저항과 함께 브레드보드에", rows, b.legend);
  return { body: compose(b.draw([sig, gnd]), [bb.svg, ...lc.svg], wires, [table.svg]), height: table.bottom };
}

/**
 * 확장 보드: P2 는 아래 줄 칸이라 브레드보드를 보드 아래에. 아래 줄 P2 칸 S 핀 → 신호 줄, 짧은 다리 줄 → 바로 위 G 핀 (M-F 선 둘).
 * 검정 G 줄은 모두 GND 라 − 줄 · 점퍼선은 쓰지 않는다. 맨 부품뿐이라 점퍼는 평소 자리(3.3V). 점퍼 메모는 왼쪽.
 */
function expansion() {
  const b = makeExpansion({ x: 22, y: 44, jumper: "3V3" }); // 오른쪽 위(크게 보기 자리)를 비우려고 y 44
  const sig = b.gpio(2);
  const k = 6;
  const bb = breadboard({ x: Math.round(sig.x - 28 - (k - 1) * 16), y: b.bounds.y + b.bounds.h + 22, cols: 20, rails: { top: false, bottom: false } });
  const lc = ledFromTop(bb, k, { rail: false });
  const gnd = b.ground(lc.cathodeHole, { side: "bot", avoid: [sig] });
  const wires = [mfWire(sig, lc.signalHole, C.yellow), mfWire(gnd, lc.cathodeHole, C.black)];
  const rows = [
    { color: C.yellow, part: `${sig.label} 칸 S 핀`, to: `${lc.cols.sig}번 줄 → 220Ω 저항 → ${lc.cols.anode}번 줄 LED 긴 다리(+)` },
    { color: C.black, part: `LED 짧은 다리(−) ${lc.cols.cathode}번 줄`, to: `아래 줄 ${gnd.label} 핀 (검정 G 는 모두 GND)` },
  ];
  const table = connectionTable(bb.y + bb.h + 16, "이렇게 꽂아요 — LED 는 저항과 함께 브레드보드에", rows, b.legend);
  return { body: compose(b.draw([sig, gnd], { note: "left" }), [bb.svg, ...lc.svg], wires, [table.svg]), height: table.bottom, cols: lc.cols, gnd };
}

const T = {
  plus: "폰으로 켜는 LED 배선도(ESP32 Plus 확장 보드, 브레드보드는 보드 아래): ANALOG 묶음 맨 아래 io2 의 S 핀 → 브레드보드 3번 줄 → 220Ω 저항 → 7번 줄의 LED 긴 다리(+). 짧은 다리(−)는 8번 줄 → 점퍼선 → − 줄 → 보드 아래 줄 GND. 폰은 선 없이 WiFi 로 요청을 보내요",
  devkit: "기본 보드(ESP32 DevKit 38핀) 폰으로 켜는 LED 배선도(브레드보드는 보드 아래): 아래 줄 D2 핀 → 브레드보드 6번 줄 → 220Ω 저항 → 10번 줄의 LED 긴 다리(+). 짧은 다리(−)는 11번 줄 → 점퍼선 → − 줄 → 아래 줄 GND. 폰은 선 없이 WiFi 로 요청을 보내요",
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = draw(makePlus({ x: 60, y: 8 }), 3); return svgDoc("wbw", T.plus, r.body, r.height); },
    devkit: () => { const r = draw(makeDevkit({ x: 80, y: 8 }), 6); return svgDoc("wbwk", T.devkit, r.body, r.height); },
    expansion: () => {
      const r = expansion(), c = r.cols, g = r.gnd;
      const title = `확장 보드(ESP32 38핀 확장 보드 + DevKit) 폰으로 켜는 LED 배선도(브레드보드는 보드 아래): 아래 줄 P2 칸 S 핀 → 브레드보드 ${c.sig}번 줄 → 220Ω 저항 → ${c.anode}번 줄의 LED 긴 다리(+). 짧은 다리(−)는 ${c.cathode}번 줄 → 아래 줄 ${g.label} 핀(검정 G 핀은 모두 GND). JUMP 점퍼는 3.3V 쪽. 폰은 선 없이 WiFi 로 요청을 보내요`;
      return svgDoc("wbwx", title, r.body, r.height);
    },
  },
};
