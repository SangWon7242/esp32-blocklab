// 센서 S28 "저항은 왜 필요할까" — 버튼(14번) 하나를 세 가지로 읽는다: 저항 없이 · 10kΩ 풀다운 · 안쪽 풀업. LED(26번) + 220Ω.
// 그림 둘:
//   wiring-pulldown — 1부 회로(10kΩ 풀다운): 버튼 한쪽 다리 → 14번, 대각선 다리 → 3.3V, 14번 줄 ↔ 10kΩ ↔ GND. 누르면 1.
//     (1부 처음 「저항 없이」 실험은 이 그림에서 10kΩ 만 빼 둔 채로 한다.)
//   wiring-pullup   — 2부 회로(안쪽 풀업): 10kΩ 와 그 GND 선을 빼고, 대각선 다리 선을 3.3V 에서 GND 로 옮긴다. 누르면 0.
// 버튼 · LED 는 11장(S8)과 같은 자리 · 같은 꼴 (Plus 15 · 17번 줄 / DevKit 7 · 9번 줄 / 확장 보드 P14 칸 위).
// Plus · DevKit: 위 + 줄 = 3.3V, 아래 − 줄 = GND, 위 − 줄 ↔ 아래 − 줄 점퍼를 1부부터 꽂아 두어 2부는 점퍼 한 가닥만 옮긴다.
//   Plus 3V3 은 아래 줄이라 보드 오른쪽 바깥 길로(왼쪽은 USB-C 글자), DevKit 3V3 은 위 줄 오른쪽 끝이라 브레드보드 오른쪽 바깥 길로 위 + 줄에.
// 확장 보드(점퍼 3.3V): − 줄 없이 GND 는 가까운 G 핀에 바로, 3.3V 는 전원 헤더 3V 에서 바로 (16장과 같은 길).
import { COLORS as C, compose, connectionTable, mfWire, mmWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, button, led, resistor } from "../parts.mjs";
import { ledRight, railCol, railLink } from "./11-button-touch.mjs";

const TEN_K = ["#8b5a2b", "#212529", "#f76707"]; // 갈 검 주
const TITLE = {
  pulldown: "이렇게 꽂아요 — 1부: 10kΩ 로 아래(GND)로 끌어내리기",
  pullup: "이렇게 꽂아요 — 2부: 10kΩ 를 빼고 안쪽 풀업으로",
};

/**
 * 브레드보드 회로 (Plus · DevKit 공통). 버튼 다리 (sig,e)(sig+2,e)(sig,f)(sig+2,f): 신호 (sig, j) ← 14번,
 * 대각선 (sig+2, a) → 위 + 줄(풀다운) 또는 위 − 줄(풀업). 풀다운이면 10kΩ (sig,h)~(pd,h), (pd, j) → 아래 − 줄.
 */
function bbCircuit(bb, { sig, pd, k }, mode) {
  const down = mode === "pulldown";
  const svg = [button(bb, sig).svg], jumpers = [];
  bb.tint(sig, "bottom");
  bb.tint(sig + 2, "top");
  jumpers.push(mmWire(bb.hole(sig + 2, "a"), bb.rail("top", down ? "+" : "-", railCol(sig + 2)), down ? C.red : C.black));
  if (down) {
    bb.tint(pd, "bottom");
    svg.push(resistor(bb.hole(sig, "h"), bb.hole(pd, "h"), { bands: TEN_K, label: "10kΩ" }).svg);
    jumpers.push(mmWire(bb.hole(pd, "j"), bb.rail("bottom", "-", railCol(pd)), C.black));
  }
  const L = ledRight(bb, k);
  svg.push(...L.svg);
  jumpers.push(L.jumper, railLink(bb));
  return { svg, jumpers, signalHole: bb.hole(sig, "j"), led: L };
}

function bbRows(mode, { s14, s26, v33, gnd }, cols, L, v33Where) {
  const down = mode === "pulldown";
  return [
    { color: C.green, part: `${s14.label} 핀`, to: `${cols.sig}번 줄 (버튼 한쪽 다리)` },
    down
      ? { color: C.brown, part: `10kΩ 저항 (갈 검 주)`, to: `${cols.sig}번 줄 ↔ ${cols.pd}번 줄, ${cols.pd}번 줄 → 아래 − 줄` }
      : { color: C.brown, part: "10kΩ 저항", to: `빼요 (${cols.pd}번 줄 검정 점퍼도 빼요)` },
    down
      ? { color: C.red, part: `버튼 대각선 다리 ${cols.sig + 2}번 줄`, to: "위 + 줄 (3.3V)" }
      : { color: C.black, part: `버튼 대각선 다리 ${cols.sig + 2}번 줄`, to: "위 − 줄 (GND) 로 옮겨요" },
    { color: C.red, part: `${v33.label} 핀`, to: `위 + 줄 (${v33Where})${down ? "" : " — 그대로 둬요"}` },
    { color: C.yellow, part: `${s26.label} 핀`, to: `${L.cols.sig}번 줄 → 220Ω 저항 → ${L.cols.anode}번 줄 LED 긴 다리(+)` },
    { color: C.black, part: `LED 짧은 다리(−) ${L.cols.cathode}번 줄`, to: "아래 − 줄" },
    { color: C.black, part: `${gnd.label} 핀`, to: "아래 − 줄, 위 − 줄 ↔ 아래 − 줄 점퍼" },
  ];
}

/* ───── ESP32 Plus ───── */
function plus(mode) {
  const bb = breadboard({ x: 72, y: 30 });
  const b = makePlus({ x: 60, y: bb.y + bb.h + 24 });
  const cols = { sig: 15, pd: 11, k: 21 };
  const c = bbCircuit(bb, cols, mode);
  const p = { s14: b.gpio(14), s26: b.gpio(26), gnd: b.power("GND"), v33: b.power("3V3") };
  const bot = b.bounds.y + b.bounds.h;
  const end = bb.rail("top", "+", 30), right = bb.x + bb.w + 14;
  const wires = [
    mfWire(p.s14, c.signalHole, C.green), mfWire(p.s26, c.led.signalHole, C.yellow),
    mfWire(p.gnd, bb.rail("bottom", "-", railCol(bb.nearestCol(p.gnd.x, true))), C.black),
    // 3V3(아래 줄): 아래로 나와 보드 · 브레드보드 오른쪽 바깥을 따라 올라가 위 + 줄 끝 칸 (왼쪽은 USB-C 글자 자리)
    mfWire(p.v33, end, C.red, [{ x: p.v33.x, y: bot + 14 }, { x: right, y: bot + 14 }, { x: right, y: end.y }], "orth"),
    ...c.jumpers,
  ];
  const rows = bbRows(mode, p, cols, c.led, "아래 줄, 보드 오른쪽 바깥으로");
  const table = connectionTable(bot + 30, TITLE[mode], rows, "plus");
  return { body: compose(b.draw(Object.values(p)), [bb.svg, ...c.svg], wires, [table.svg]), height: table.bottom };
}

/* ───── 기본 보드(DevKit 38핀) ───── */
function devkit(mode) {
  // 위 + 줄 오른쪽 끝이 「크게 보기」 자리(오른쪽 위)에 들지 않게 판을 조금 내린다
  const bb = breadboard({ x: 72, y: 50 });
  const b = makeDevkit({ x: 95, y: bb.y + bb.h + 30 });
  const cols = { sig: 7, pd: 3, k: 11 };
  const c = bbCircuit(bb, cols, mode);
  const p = { s14: b.gpio(14), s26: b.gpio(26), gnd: b.power("GND", 0), v33: b.power("3V3") };
  const end = bb.rail("top", "+", 30), right = bb.x + bb.w + 14, gap = b.bounds.y - 12;
  const wires = [
    mfWire(p.s14, c.signalHole, C.green), mfWire(p.s26, c.led.signalHole, C.yellow),
    mfWire(p.gnd, bb.rail("bottom", "-", railCol(bb.nearestCol(p.gnd.x, true))), C.black),
    // 3V3(위 줄 오른쪽 끝): 위로 나와 브레드보드 오른쪽 바깥을 따라 올라가 위 + 줄 끝 칸
    mfWire(p.v33, end, C.red, [{ x: p.v33.x, y: gap }, { x: right, y: gap }, { x: right, y: end.y }], "orth"),
    ...c.jumpers,
  ];
  const rows = bbRows(mode, p, cols, c.led, "위 줄 오른쪽 끝, 브레드보드 오른쪽 바깥으로");
  const table = connectionTable(b.bounds.y + b.bounds.h + 16, TITLE[mode], rows, "devkit");
  return { body: compose(b.draw(Object.values(p)), [bb.svg, ...c.svg], wires, [table.svg]), height: table.bottom };
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit), 점퍼 3.3V ─────
 * 버튼 · LED 는 11장 확장 보드와 같은 자리: 버튼은 왼쪽으로 놓아 신호 다리 줄(g+2)이 P14 칸 바로 위, 대각선 다리 줄 (g, a).
 * 대각선 다리 선은 버튼 왼쪽 열 사이 길(alley)로 내려와 — 풀다운이면 전원 헤더 3V, 풀업이면 P13 칸 G 핀.
 * 10kΩ 는 신호 줄에서 왼쪽으로 (sig,h)~(pd,h), pd 줄 → 바로 아래 가까운 G 핀. alley 는 10kΩ 보다 왼쪽이라 겹치지 않는다.
 */
function expansion(mode) {
  const down = mode === "pulldown";
  const bb = breadboard({ x: 92, y: 30 });
  const b = makeExpansion({ x: 22, y: bb.y + bb.h + 30, jumper: "3V3" });
  const s14 = b.gpio(14), s26 = b.gpio(26), v33 = b.power("3V3", 0);
  const col = (px) => Math.round((px - (bb.x + 28)) / 16) + 1;
  const sig = col(s14.x), g = sig - 2, pd = sig - 4;
  const parts = [bb.svg, button(bb, g).svg];
  bb.tint(sig, "bottom");
  bb.tint(g, "top");
  // LED (오른쪽으로): 신호 k → 220Ω → 긴 다리 k+4, 짧은 다리 k+5 → 가까운 G 핀
  const k = col(s26.x);
  [k, k + 4, k + 5].forEach((cc) => bb.tint(cc, "bottom"));
  parts.push(resistor(bb.hole(k, "h"), bb.hole(k + 4, "h"), { label: "220Ω" }).svg, led(bb.hole(k + 4, "f"), bb.hole(k + 5, "f"), "#e03131").svg);
  const ledGndHole = bb.hole(k + 5, "j");
  const taken = [s14, s26];
  const gLed = b.ground(ledGndHole, { side: "top", avoid: taken });
  taken.push(gLed);
  const wires = [mfWire(s14, bb.hole(sig, "j"), C.green), mfWire(s26, bb.hole(k, "j"), C.yellow), mfWire(gLed, ledGndHole, C.black)];
  const used = [s14, s26, gLed];

  let gPd = null;
  if (down) {
    bb.tint(pd, "bottom");
    parts.push(resistor(bb.hole(sig, "h"), bb.hole(pd, "h"), { bands: TEN_K, label: "10kΩ" }).svg);
    const pdHole = bb.hole(pd, "j");
    gPd = b.ground(pdHole, { side: "top", avoid: taken });
    taken.push(gPd);
    wires.push(mfWire(gPd, pdHole, C.black));
    used.push(gPd);
  }

  // 버튼 대각선 다리 (g, a): 조금 올라가 10kΩ 왼쪽 열 사이 길로 내려와 브레드보드 아래 길
  const diag = bb.hole(g, "a");
  const alley = bb.hole(pd - 2, "a").x + 8;
  const under = bb.y + bb.h + 10;
  // 열 번호 글자를 가리지 않게 번호 줄과 a 줄 사이로
  const head = [{ x: diag.x, y: diag.y - 8 }, { x: alley, y: diag.y - 8 }, { x: alley, y: under }];
  let diagTo;
  if (down) {
    // 전원 헤더 3V: 브레드보드 아래 길에서 헤더 왼쪽 바깥으로 내려가 옆에서
    const side = v33.x - 30;
    wires.push(mfWire(v33, diag, C.red, [{ x: side, y: v33.y }, { x: side, y: under }, ...[...head].reverse()], "orth"));
    used.push(v33);
    diagTo = "전원 헤더 3V (3.3V)";
  } else {
    const gBtn = b.ground({ x: alley, y: under }, { side: "top", avoid: taken });
    wires.push(mfWire(gBtn, diag, C.black, [{ x: gBtn.x, y: under }, ...[...head].reverse()], "orth"));
    used.push(gBtn);
    diagTo = `위 줄 ${gBtn.label} 핀 (GND) 으로 옮겨요`;
  }

  const rows = [
    { color: C.green, part: `${s14.label} 칸 S 핀`, to: `${sig}번 줄 (버튼 한쪽 다리)` },
    down
      ? { color: C.brown, part: "10kΩ 저항 (갈 검 주)", to: `${sig}번 줄 ↔ ${pd}번 줄, ${pd}번 줄 → 위 줄 ${gPd.label} 핀` }
      : { color: C.brown, part: "10kΩ 저항", to: `빼요 (${pd}번 줄 검정 선도 빼요)` },
    { color: down ? C.red : C.black, part: `버튼 대각선 다리 ${g}번 줄`, to: diagTo },
    { color: C.yellow, part: `${s26.label} 칸 S 핀`, to: `${k}번 줄 → 220Ω 저항 → ${k + 4}번 줄 LED 긴 다리(+)` },
    { color: C.black, part: `LED 짧은 다리(−) ${k + 5}번 줄`, to: `위 줄 ${gLed.label} 핀 (검정 G 는 모두 GND)` },
  ];
  const table = connectionTable(b.bounds.y + b.bounds.h + 12, TITLE[mode], rows, b.legend);
  const title = down
    ? `확장 보드(ESP32 38핀 확장 보드 + DevKit) 1부 10kΩ 풀다운 배선도: 버튼은 브레드보드 가운데 홈에 걸쳐 ${g} · ${sig}번 줄에 꽂고, 위 줄 P14 칸 S 핀 → ${sig}번 줄(버튼 한쪽 다리). 10kΩ 저항은 ${sig}번 줄과 ${pd}번 줄 사이, ${pd}번 줄 → 위 줄 ${gPd.label} 핀(GND). 버튼 대각선 다리 ${g}번 줄 → 전원 헤더 3V(3.3V). LED 는 P26 칸 S 핀 → ${k}번 줄 → 220Ω 저항 → ${k + 4}번 줄 긴 다리(+), 짧은 다리(−) ${k + 5}번 줄 → 위 줄 ${gLed.label} 핀. 검정 G 핀은 모두 GND, JUMP 점퍼는 3.3V 쪽`
    : `확장 보드(ESP32 38핀 확장 보드 + DevKit) 2부 안쪽 풀업 배선도: 10kΩ 저항과 그 검정 선을 빼고, 버튼 대각선 다리 ${g}번 줄 선을 전원 헤더 3V 에서 위 줄 G 핀(GND)으로 옮겨요. 위 줄 P14 칸 S 핀 → ${sig}번 줄(버튼 한쪽 다리). LED 는 P26 칸 S 핀 → ${k}번 줄 → 220Ω 저항 → ${k + 4}번 줄 긴 다리(+), 짧은 다리(−) ${k + 5}번 줄 → 위 줄 ${gLed.label} 핀. 검정 G 핀은 모두 GND, JUMP 점퍼는 3.3V 쪽`;
  return svgDoc(down ? "wprx" : "wpux", title, compose(b.draw(used), parts, wires, [table.svg]), table.bottom);
}

const T = {
  plus: {
    pulldown: "1부 10kΩ 풀다운 배선도(ESP32 Plus 확장 보드): 버튼은 브레드보드 가운데 홈에 걸쳐 15 · 17번 줄. 보드 위쪽 io14 핀 → 15번 줄(버튼 한쪽 다리). 10kΩ 저항은 15번 줄과 11번 줄 사이, 11번 줄 → 아래 − 줄(GND). 버튼 대각선 다리 17번 줄 → 위 + 줄. 보드 아래 줄 3V3 → 보드 오른쪽 바깥으로 돌아 위 + 줄. LED 는 io26 핀 → 21번 줄 → 220Ω 저항 → 25번 줄의 긴 다리(+), 짧은 다리(−) 26번 줄 → 아래 − 줄. 보드 GND → 아래 − 줄, 위 − 줄과 아래 − 줄은 점퍼로 이어 둬요(2부에서 써요)",
    pullup: "2부 안쪽 풀업 배선도(ESP32 Plus 확장 보드): 1부 회로에서 10kΩ 저항과 11번 줄 검정 점퍼를 빼고, 버튼 대각선 다리 17번 줄 점퍼를 위 + 줄에서 위 − 줄로 옮겨요. io14 핀 → 15번 줄(버튼 한쪽 다리). 3V3 → 위 + 줄 선은 그대로 둬요. LED 는 io26 핀 → 21번 줄 → 220Ω 저항 → 25번 줄의 긴 다리(+), 짧은 다리(−) 26번 줄 → 아래 − 줄. 보드 GND → 아래 − 줄, 위 − 줄과 아래 − 줄은 점퍼로",
  },
  devkit: {
    pulldown: "기본 보드(ESP32 DevKit 38핀) 1부 10kΩ 풀다운 배선도: 버튼은 브레드보드 가운데 홈에 걸쳐 7 · 9번 줄. D14 핀 → 7번 줄(버튼 한쪽 다리). 10kΩ 저항은 7번 줄과 3번 줄 사이, 3번 줄 → 아래 − 줄(GND). 버튼 대각선 다리 9번 줄 → 위 + 줄. 위 줄 오른쪽 끝 3V3 → 브레드보드 오른쪽 바깥으로 돌아 위 + 줄. LED 는 D26 핀 → 11번 줄 → 220Ω 저항 → 15번 줄의 긴 다리(+), 짧은 다리(−) 16번 줄 → 아래 − 줄. 보드 GND → 아래 − 줄, 위 − 줄과 아래 − 줄은 점퍼로 이어 둬요(2부에서 써요)",
    pullup: "기본 보드(ESP32 DevKit 38핀) 2부 안쪽 풀업 배선도: 1부 회로에서 10kΩ 저항과 3번 줄 검정 점퍼를 빼고, 버튼 대각선 다리 9번 줄 점퍼를 위 + 줄에서 위 − 줄로 옮겨요. D14 핀 → 7번 줄(버튼 한쪽 다리). 3V3 → 위 + 줄 선은 그대로 둬요. LED 는 D26 핀 → 11번 줄 → 220Ω 저항 → 15번 줄의 긴 다리(+), 짧은 다리(−) 16번 줄 → 아래 − 줄. 보드 GND → 아래 − 줄, 위 − 줄과 아래 − 줄은 점퍼로",
  },
};

const sheet = (mode) => ({
  plus: () => { const r = plus(mode); return svgDoc(mode === "pulldown" ? "wpr" : "wpu", T.plus[mode], r.body, r.height); },
  devkit: () => { const r = devkit(mode); return svgDoc(mode === "pulldown" ? "wprk" : "wpuk", T.devkit[mode], r.body, r.height); },
  expansion: () => expansion(mode),
});

export default {
  "wiring-pulldown.svg": sheet("pulldown"),
  "wiring-pullup.svg": sheet("pullup"),
};
