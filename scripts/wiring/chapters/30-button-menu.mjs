// 센서 S27 "버튼 다섯 개 메뉴" — OLED(I2C SCL 22 · SDA 21) + 풀업 버튼 다섯 개: 다음(14) · OK(27) · 뒤로(26) · A(25) · B(33).
// 브레드보드 회로는 세 보드가 같다: 버튼 다섯 개를 가운데 홈에 걸쳐 꽂고, 신호 다리 줄(j) ← 보드 핀, 대각선 다리 줄(a) → 위 − 줄,
//   위 − 줄 ↔ 아래 − 줄 점퍼, 보드 GND(확장 보드는 가까운 G 핀) → 아래 − 줄. 버튼이 다섯 개라 GND 선을 − 줄로 모은다.
// 버튼은 보드 핀 순서대로 놓아 신호선이 엇갈리지 않게 한다 (Plus 는 io33 이 ANALOG 묶음이라 맨 앞).
// OLED 는 41장(폭탄 피하기)과 같은 자리 · 같은 길: Plus 는 I2C 묶음 첫 줄, DevKit 은 보드 아래, 확장 보드는 I2C 헤더.
// 맨 부품과 OLED 뿐이라 확장 보드 점퍼는 평소 자리(3.3V).
import { COLORS as C, compose, connectionTable, ffWire, mfWire, mmWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, button, oled } from "../parts.mjs";
import { railCol, railLink } from "./11-button-touch.mjs";

/** 버튼 다섯 개 (코드 이름 · 그림 이름표 · 선 색) */
const BUTTONS = {
  14: { tag: "다음", name: "다음(btn_next)", color: C.green },
  27: { tag: "OK", name: "OK(btn_ok)", color: C.yellow },
  26: { tag: "뒤로", name: "뒤로(btn_back)", color: C.orange },
  25: { tag: "A", name: "A(btn_a)", color: C.blue },
  33: { tag: "B", name: "B(btn_b)", color: C.purple },
};

/** 풀업 버튼 + 이름표: 다리 (col,e)(col+2,e)(col,f)(col+2,f), 신호 (col, j), 대각선 (col+2, a) → 위 − 줄 */
function namedButton(bb, col, label) {
  const btn = button(bb, col);
  const at = bb.hole(col + 1, "i");
  const tag = `<text x="${at.x}" y="${at.y}" text-anchor="middle" dominant-baseline="central" font-size="14" font-weight="700" fill="#343a40" stroke="#f1f3f5" stroke-width="4" paint-order="stroke">${label}</text>`;
  bb.tint(col, "bottom");
  bb.tint(col + 2, "top");
  const jumper = mmWire(bb.hole(col + 2, "a"), bb.rail("top", "-", railCol(col + 2)), C.black);
  return { svg: [btn.svg, tag], jumper, signalHole: bb.hole(col, "j"), cols: { sig: col, gnd: col + 2 } };
}

/** 버튼 다섯 개를 order(GPIO 차례)대로 cols 열에 꽂는다 */
function buttons(bb, order, cols) {
  const list = order.map((gpio, i) => ({ gpio, ...BUTTONS[gpio], ...namedButton(bb, cols[i], BUTTONS[gpio].tag) }));
  return { list, svg: list.flatMap((x) => x.svg), jumpers: [...list.map((x) => x.jumper), railLink(bb)] };
}

/** 버튼 줄 연결 표 (보드마다 핀 이름만 다름) */
function buttonRows(list, pinOf, gndText) {
  return [
    ...list.map((x) => ({ color: x.color, part: `${pinOf(x.gpio).label} 핀`, to: `${x.cols.sig}번 줄 (${x.name} 한쪽 다리)` })),
    { color: C.black, part: `버튼 대각선 다리 ${list.map((x) => x.cols.gnd).join(" · ")}번 줄`, to: "위 − 줄" },
    { color: C.black, part: gndText, to: "아래 − 줄, 위 − 줄 ↔ 아래 − 줄 점퍼" },
  ];
}

/* ───── ESP32 Plus ───── */
function plus() {
  const bb = breadboard({ x: 72, y: 30 });
  const b = makePlus({ x: 60, y: bb.y + bb.h + 24 });
  const order = [33, 14, 27, 25, 26];
  const c = buttons(bb, order, [10, 14, 18, 22, 26]);
  const gnd = b.power("GND");
  const pins = Object.fromEntries(order.map((n) => [n, b.gpio(n)]));
  // io33 은 ANALOG 묶음 S(보드 가운데)라, 위 한 줄의 io12 · io14 사이 틈으로 내려가 io33 줄 오른쪽에서 S 핀으로 들어간다
  // (위 한 줄 · DIGITAL · I2C 핀 위를 지나지 않게)
  const gapX = Math.round(((b.pin("top:io12").x + b.pin("top:io14").x) / 2) * 10) / 10;
  const jogY = bb.y + bb.h + 10;
  const route = (x) => (x.gpio === 33
    ? mfWire(pins[33], x.signalHole, x.color, [{ x: gapX, y: pins[33].y }, { x: gapX, y: jogY }, { x: x.signalHole.x, y: jogY }], "orth")
    : mfWire(pins[x.gpio], x.signalHole, x.color));
  const wires = [
    ...c.list.map(route),
    mfWire(gnd, bb.rail("bottom", "-", railCol(bb.nearestCol(gnd.x, true))), C.black),
    ...c.jumpers,
  ];
  const used = [...Object.values(pins), gnd];

  // OLED: 보드 오른쪽 아래, 핀이 위로. 선은 빈 띠를 지나 I2C 묶음 첫 줄로 (10장 · 41장과 같은 길)
  const o = oled(514, b.bounds.y + 162, { titleAt: { x: 568, y: b.bounds.y + 290 } });
  const bus = b.i2c(0);
  const lane = { GND: b.lane.top + 3, VCC: b.lane.top + 8, SDA: b.lane.top + 13, SCL: b.lane.top + 18 };
  const via = (k) => [{ x: o.pins[k].x, y: lane[k] }, { x: bus[k].x, y: lane[k] }];
  wires.push(ffWire(o.pins.GND, bus.GND, C.black, via("GND"), "orth"), ffWire(o.pins.VCC, bus.VCC, C.red, via("VCC"), "orth"), ffWire(o.pins.SDA, bus.SDA, C.blue, via("SDA"), "orth"), ffWire(o.pins.SCL, bus.SCL, C.purple, via("SCL"), "orth"));
  used.push(bus.GND, bus.VCC, bus.SDA, bus.SCL);

  const rows = [
    { colors: [C.black, C.red], part: "OLED GND · VCC", to: "I2C GND · 5V (보드에 바로)" },
    { colors: [C.blue, C.purple], part: "OLED SDA · SCL", to: "I2C SDA · SCL (보드에 바로)" },
    ...buttonRows(c.list, (n) => pins[n], "보드 GND 핀"),
  ];
  const table = connectionTable(b.bounds.y + b.bounds.h + 20, "이렇게 꽂아요 — OLED 는 보드에 바로, 버튼 다섯 개는 브레드보드에", rows, "plus");
  return { body: compose(b.draw(used), [bb.svg, ...c.svg, o.svg], wires, [table.svg]), height: table.bottom };
}

/* ───── 기본 보드(DevKit 38핀) ───── */
function devkit() {
  const bb = breadboard({ x: 72, y: 30 });
  const b = makeDevkit({ x: 95, y: bb.y + bb.h + 24 });
  const order = [14, 27, 26, 25, 33];
  const c = buttons(bb, order, [9, 13, 17, 21, 25]);
  const gnd = b.power("GND", 0);
  const pins = Object.fromEntries(order.map((n) => [n, b.gpio(n)]));
  const wires = [
    ...c.list.map((x) => mfWire(pins[x.gpio], x.signalHole, x.color)),
    mfWire(gnd, bb.rail("bottom", "-", railCol(bb.nearestCol(gnd.x, true))), C.black),
    ...c.jumpers,
  ];
  const used = [...Object.values(pins), gnd];

  // OLED: 보드 아래, 핀이 위로. VCC → 3V3, GND → 아래 줄 GND, SDA → D21, SCL → D22 (10장 · 41장과 같음)
  const bot = b.bounds.y + b.bounds.h;
  const o = oled(10, bot + 74, { titleAt: { x: 64, y: bot + 202 } });
  const v33 = b.power("3V3"), gndBot = b.power("GND", 1), sda = b.gpio(21), scl = b.gpio(22);
  wires.push(ffWire(o.pins.VCC, v33, C.red, [{ x: o.pins.VCC.x, y: bot + 22 }, { x: v33.x, y: bot + 22 }], "orth"));
  wires.push(ffWire(o.pins.GND, gndBot, C.black, [{ x: o.pins.GND.x, y: bot + 14 }, { x: gndBot.x, y: bot + 14 }], "orth"));
  wires.push(ffWire(o.pins.SDA, sda, C.blue, [{ x: o.pins.SDA.x, y: bot + 46 }, { x: sda.x, y: bot + 46 }], "orth"));
  wires.push(ffWire(o.pins.SCL, scl, C.purple, [{ x: o.pins.SCL.x, y: bot + 54 }, { x: scl.x, y: bot + 54 }], "orth"));
  used.push(v33, gndBot, sda, scl);

  const rows = [
    { colors: [C.red, C.black], part: "OLED VCC · GND", to: "3V3 · GND (보드에 바로)" },
    { colors: [C.blue, C.purple], part: "OLED SDA · SCL", to: "D21 · D22 (보드에 바로)" },
    ...buttonRows(c.list, (n) => pins[n], "위 줄 GND 핀"),
  ];
  const table = connectionTable(bot + 230, "이렇게 꽂아요 — OLED 는 보드에 바로, 버튼 다섯 개는 브레드보드에", rows, "devkit");
  return { body: compose(b.draw(used), [bb.svg, ...c.svg, o.svg], wires, [table.svg]), height: table.bottom };
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit), 점퍼 3.3V ─────
 * 버튼이 다섯 개라 GND 선 다섯 가닥을 G 핀마다 따로 꽂지 않고, Plus · DevKit 과 같이 − 줄로 모은 뒤
 * 가까운 G 핀(검정 G 는 모두 GND) 하나 → 아래 − 줄로 잇는다 (13장 박수 스위치와 같은 꼴).
 */
function expansion() {
  const bb = breadboard({ x: 72, y: 30 });
  const b = makeExpansion({ x: 22, y: bb.y + bb.h + 40, jumper: "3V3" });
  const order = [14, 27, 26, 25, 33];
  const c = buttons(bb, order, [7, 11, 15, 19, 23]);
  const pins = Object.fromEntries(order.map((n) => [n, b.gpio(n)]));
  const used = [...Object.values(pins)];
  // 5V 칸 G 는 고르지 않는다 (S 핀이 5V 라 헷갈리지 않게). − 줄 구멍은 판 앞쪽(3번 열)에서, 선은 보드 위 길로 돌아 신호선과 엇갈리지 않게
  const gnd = b.ground({ x: pins[14].x - 60, y: b.bounds.y }, { side: "top", avoid: [...used, "top:5V:S"] });
  used.push(gnd);
  const railHole = bb.rail("bottom", "-", 3);
  const laneY = b.bounds.y - 12;
  const wires = [
    ...c.list.map((x) => mfWire(pins[x.gpio], x.signalHole, x.color)),
    mfWire(gnd, railHole, C.black, [{ x: gnd.x, y: laneY }, { x: railHole.x, y: laneY }], "orth"),
    ...c.jumpers,
  ];

  // OLED: 보드 왼쪽 아래, 핀이 위로. I2C 헤더 안쪽 줄로 — 선은 바깥 줄(UART) 핀 사이 틈으로 올라가 옆에서 꽂는다 (41장과 같은 길)
  const bus = b.i2c(0);
  const top = b.bounds.y;
  const bot = top + b.bounds.h;
  const o = oled(110, bot + 30, { titleAt: { x: 98, y: bot + 86, anchor: "end" } });
  const lanes = { GND: bot + 4, VCC: bot - 4, SDA: bot - 20, SCL: bot - 12 };
  const color = { GND: C.black, VCC: C.red, SDA: C.blue, SCL: C.purple };
  for (const k of ["GND", "VCC", "SDA", "SCL"]) {
    const q = bus[k], from = o.pins[k], seam = q.x - 9.9;
    wires.push(ffWire(from, q, color[k], [{ x: from.x, y: lanes[k] }, { x: seam, y: lanes[k] }, { x: seam, y: q.y }], "orth"));
    used.push(q);
  }

  const rows = [
    { colors: [C.black, C.red], part: "OLED GND · VCC", to: "I2C 헤더 GND · VCC (보드에 바로)" },
    { colors: [C.blue, C.purple], part: "OLED SDA · SCL", to: "I2C 헤더 D21 · D22 (보드에 바로)" },
    ...c.list.map((x) => ({ color: x.color, part: `${pins[x.gpio].label} 칸 S`, to: `${x.cols.sig}번 줄 (${x.name} 한쪽 다리)` })),
    { color: C.black, part: `버튼 대각선 다리 ${c.list.map((x) => x.cols.gnd).join(" · ")}번 줄`, to: "위 − 줄" },
    { color: C.black, part: `위 줄 ${gnd.label} 핀 (검정 G 는 모두 GND)`, to: "아래 − 줄, 위 − 줄 ↔ 아래 − 줄 점퍼" },
  ];
  const table = connectionTable(o.pins.GND.y + 112 + 24, "이렇게 꽂아요 — OLED 는 보드에 바로, 버튼 다섯 개는 브레드보드에", rows, b.legend);
  return { body: compose(b.draw(used), [bb.svg, ...c.svg, o.svg], wires, [table.svg]), height: table.bottom };
}

const T = {
  plus: "버튼 다섯 개 메뉴 배선도(ESP32 Plus 확장 보드): OLED 화면 GND · VCC · SDA · SCL 은 보드 I2C 묶음 첫 줄의 GND · 5V · SDA · SCL 에 F-F 듀폰선으로 바로. 브레드보드는 보드 위, 버튼 다섯 개를 가운데 홈에 걸쳐 꽂아요. 10번 줄 B ← io33(ANALOG 묶음 S, 선은 위 한 줄 io12 · io14 사이 틈으로), 14번 줄 다음 ← io14, 18번 줄 OK ← io27, 22번 줄 A ← io25, 26번 줄 뒤로 ← io26. 버튼마다 대각선 다리 줄(12 · 16 · 20 · 24 · 28번) → 위 − 줄. 보드 GND → 아래 − 줄, 위 − 줄과 아래 − 줄은 점퍼로 이어요",
  devkit: "기본 보드(ESP32 DevKit 38핀) 버튼 다섯 개 메뉴 배선도: OLED 화면 VCC → 3V3, GND → GND(아래 줄), SDA → D21, SCL → D22 에 F-F 듀폰선으로 바로. 브레드보드는 보드 위, 버튼 다섯 개를 가운데 홈에 걸쳐 꽂아요. 9번 줄 다음 ← D14, 13번 줄 OK ← D27, 17번 줄 뒤로 ← D26, 21번 줄 A ← D25, 25번 줄 B ← D33. 버튼마다 대각선 다리 줄(11 · 15 · 19 · 23 · 27번) → 위 − 줄. 위 줄 GND → 아래 − 줄, 위 − 줄과 아래 − 줄은 점퍼로 이어요",
  expansion: "확장 보드(ESP32 38핀 확장 보드 + DevKit) 버튼 다섯 개 메뉴 배선도: JUMP 점퍼는 평소 자리(3.3V 쪽). OLED 화면 GND · VCC · SDA · SCL 은 보드 왼쪽 아래 I2C 헤더의 GND · VCC · D21 · D22 에 F-F 듀폰선으로 바로. 브레드보드는 보드 위, 버튼 다섯 개를 가운데 홈에 걸쳐 꽂아요. 7번 줄 다음 ← P14 칸 S, 11번 줄 OK ← P27 칸 S, 15번 줄 뒤로 ← P26 칸 S, 19번 줄 A ← P25 칸 S, 23번 줄 B ← P33 칸 S. 버튼마다 대각선 다리 줄(9 · 13 · 17 · 21 · 25번) → 위 − 줄. 위 줄 G 핀 하나 → 아래 − 줄, 위 − 줄과 아래 − 줄은 점퍼로 이어요",
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wbm", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wbmk", T.devkit, r.body, r.height); },
    expansion: () => { const r = expansion(); return svgDoc("wbmx", T.expansion, r.body, r.height); },
  },
};
