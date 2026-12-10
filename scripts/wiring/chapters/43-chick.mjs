// 융합 F16 "병아리 키우기" — DHT11 모듈(S → 13번), 틸트 스위치(맨 부품) + 10kΩ → 14번, PIR 모듈(S → 23번),
// OLED(I2C: SCL 22 · SDA 21), 풀업 시작 버튼(27번), 수동 부저 + → 25번(ESP32 Plus 에 io15 가 없어 15번에서 옮김).
// 틸트: 3V3 — 10kΩ — 14번 — 틸트 스위치 — GND (16장과 같은 풀업). 바로 서면 구슬이 다리를 이어 0, 흔들려 떨어지면 1 — 코드(tilt.value() == 1 이 "놀아 줌")와 같은 뜻.
//
// ESP32 Plus: 모듈은 모두 보드에 바로.
//   PIR → io23 기둥 S · V · G (16장처럼 기둥 아래 빈 띠로 보드 오른쪽 모듈),
//   DHT11 → io13 기둥 S · V · G (빈 띠에서 보드 가운데 틈(io12 와 io14 사이)으로 올라가 보드 위 모듈),
//   OLED → 위 왼쪽 한 줄 SCL · SDA · 5V · GND (선이 OLED 위로 돌아 내려온다).
//   틸트 · 버튼 · 부저는 보드 위 브레드보드(400칸). 3V3 · GND(아래 줄)는 보드 오른쪽 바깥 길로 브레드보드 아래 + − 줄에.
// DevKit: 틸트 · 버튼 · 부저는 보드 위 브레드보드(400칸). 3V3 → 아래 + 줄, 위 줄 GND → 아래 − 줄을 DHT11 · PIR · OLED 가 나눠 쓴다.
//   DHT11 · PIR 은 브레드보드와 보드 사이(S → D13 · D23), OLED 는 보드 아래(SDA · SCL → D21 · D22, VCC · GND 는 그림 왼쪽 바깥 길로).
// 확장 보드(점퍼 3.3V): 3.3V 가 꼭 있어야 하는 것(10kΩ 풀업, DHT11 — 모듈 안 풀업이 13번에 걸린다)은 왼쪽 위 전원 헤더 3V 핀에서
//   (3V 핀은 점퍼와 상관없이 3.3V — 점퍼를 5V 에 둔 채여도 핀에 3.3V 넘게 들어가지 않는다).
//   DHT11 → G · V 는 전원 헤더 GND · 3V, S 는 위 줄 P13 칸 S (보드 위 왼쪽). PIR → 아래 줄 P23 칸 S · V · G (출력이 3.3V 라 V 줄 그대로).
//   OLED → I2C 헤더. 틸트 · 버튼 · 부저는 보드 위 브레드보드(+ − 줄은 안 씀): 10kΩ 은 홈을 건너 세로로, 위 칸 끝 ← 전원 헤더 3V
//   (브레드보드 왼쪽 바깥으로 올라가 위를 넘어). 틸트 · 버튼 대각선 다리 · 부저 − 는 가까운 G 핀에 바로(검정 G 는 모두 GND).
import { COLORS as C, compose, connectionTable, ffWire, mfWire, mmWire, note, svgDoc, wire } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { breadboard, button, buzzer, module, oled, resistor, sensor3, tiltSwitch } from "../parts.mjs";
import { buttonPullup, railCol, railLink } from "./11-button-touch.mjs";

const TEN_K = ["#8b5a2b", "#212529", "#f76707"]; // 갈 검 주

/** DHT11 모듈 (15장 도우미와 같다 — 그림이 핀 이름을 가리지 않게 핀 반대쪽에). side "top" 은 돌려 놓아 왼→오 S V G */
function dht11(x, y, { side = "bottom", pins = ["G", "V", "S"], titleAt } = {}) {
  return module({
    kind: "dht",
    x, y, w: 76, h: 70, color: "#1971c2", pins, side, firstPin: 18, title: "DHT11", titleAt,
    decor: (mx, my, w) => {
      const ry = side === "top" ? my + 24 : my + 6;
      return `<rect x="${mx + 14}" y="${ry}" width="${w - 28}" height="38" rx="4" fill="#e7f5ff" stroke="#74c0fc"/>${[0, 1, 2, 3].map((k) => `<path d="M${mx + 20} ${ry + 8 + k * 8} h${w - 40}" stroke="#74c0fc" stroke-width="2"/>`).join("")}`;
    },
  });
}

/**
 * 브레드보드 아래쪽(f~j) 회로 셋 (16장과 같은 꼴). 신호는 모두 아래에서 j 칸으로 들어온다.
 *   tilt: { r, n, t } — 10kΩ (r,h)~(n,h), 틸트 (n,f)~(t,f). r → 아래 + 줄, t → 아래 − 줄, n ← 14번
 *   btn: 버튼 왼쪽 열 — 신호 (btn, j) ← 27번, 대각선 (btn+2, a) → 위 − 줄
 *   buz: { plus, minus } — 수동 부저 + (plus,f) ← 25번, − (minus,f) → 아래 − 줄
 */
function circuits(bb, { tilt, btn, buz }) {
  const R = (s, c) => bb.rail("bottom", s, c);
  const svg = [], jumpers = [];
  [tilt.r, tilt.n, tilt.t, buz.plus, buz.minus].forEach((c) => bb.tint(c, "bottom"));
  svg.push(resistor(bb.hole(tilt.r, "h"), bb.hole(tilt.n, "h"), { bands: TEN_K, label: "10kΩ" }).svg);
  svg.push(tiltSwitch(bb.hole(tilt.n, "f"), bb.hole(tilt.t, "f")).svg);
  // j 칸에서 곧게 내려가: + 줄(안쪽)은 바로 옆 구멍에, − 줄(바깥)은 + 줄 구멍 사이로 지나 옆 구멍에
  const plusY = R("+", 1).y, minusY = R("-", 1).y;
  const down = (c, sign, color) => mmWire(bb.hole(c, "j"), R(sign, railCol(c)), color, [{ x: bb.hole(c, "j").x, y: sign === "+" ? plusY : minusY }], "orth");
  jumpers.push(down(tilt.r, "+", C.red));
  jumpers.push(down(tilt.t, "-", C.black));
  const b = buttonPullup(bb, btn);
  svg.push(...b.svg);
  jumpers.push(b.jumper);
  svg.push(buzzer(bb.hole(buz.plus, "f"), bb.hole(buz.minus, "f")).svg);
  jumpers.push(down(buz.minus, "-", C.black));
  return { svg, jumpers, j: (c) => bb.hole(c, "j"), R };
}

/** 브레드보드 위 부품 이름 (구멍 위에서도 읽히게 옅은 테두리) */
const tag = (x, y, s) =>
  `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="13" font-weight="700" fill="#343a40" stroke="#f1f3f5" stroke-width="4" paint-order="stroke">${s}</text>`;

/* ───── ESP32 Plus ─────
 * 브레드보드(400칸)는 위에 넓게. 그 아래 왼쪽에 OLED(핀이 위로), 가운데 DHT11, 보드 오른쪽에 PIR.
 * 3V3 · GND(아래 줄)는 보드 오른쪽 바깥 길로 브레드보드 아래 + · − 줄 오른쪽 끝에.
 */
function plus() {
  const bb = breadboard({ x: 22, y: 8, cols: 30, rails: { top: true, bottom: true } });
  const bbB = bb.y + bb.h;
  const by = bbB + 200;
  const b = makePlus({ x: 60, y: by });
  const { x: bx, h: bh } = b.bounds;
  const bot = by + bh;
  const parts = [], wires = [], used = [];

  // 브레드보드: 틸트(10kΩ 14~18, 틸트 18~20) · 버튼 22~24 · 수동 부저 26 · 28
  const spec = { tilt: { r: 14, n: 18, t: 20 }, btn: 22, buz: { plus: 26, minus: 28 } };
  const c = circuits(bb, spec);
  parts.push(bb.svg, ...c.svg);
  wires.push(...c.jumpers, railLink(bb));
  parts.push(tag(bb.hole(17, "a").x, bb.hole(1, "c").y, "틸트 스위치"), tag(bb.hole(23, "a").x, bb.hole(1, "b").y, "버튼"), tag(bb.hole(27, "a").x, bb.hole(1, "c").y, "수동 부저"));

  // io14 · io27 · io25: 위로 나가 보드와 브레드보드 사이에서 옆으로, j 칸으로 (io14 가 가장 위)
  const s14 = b.gpio(14), s27 = b.gpio(27), s25 = b.gpio(25);
  const gapLow = (k) => bbB + 12 + k * 10;
  const up = (p, hole, color, k) => mfWire(p, hole, color, [{ x: p.x, y: gapLow(k) }, { x: hole.x, y: gapLow(k) }], "orth");
  wires.push(up(s14, c.j(spec.tilt.n), C.green, 0), up(s27, c.j(spec.btn), C.yellow, 1), up(s25, c.j(spec.buz.plus), C.orange, 2));
  used.push(s14, s27, s25);

  // 3V3 · GND(아래 줄) → 보드 오른쪽 바깥 길 → 아래 + 줄 · − 줄 오른쪽 끝 (3V3 이 바깥쪽이라 두 선이 겹치지 않는다)
  const v33 = b.power("3V3"), gnd = b.power("GND", 1);
  const bp = c.R("+", 29), bm = c.R("-", 29);
  // 아래에서 들어와: − 줄(바깥) 구멍에 곧게, + 줄은 − 줄 끝 구멍 오른쪽으로 올라가 + 줄 높이에서 옆으로 (+ − 글자를 가리지 않게)
  const pX = bp.x + 16;
  wires.push(mfWire(gnd, bm, C.black, [{ x: gnd.x, y: bot + 4 }, { x: 614, y: bot + 4 }, { x: 614, y: bbB + 16 }, { x: bm.x, y: bbB + 16 }], "orth"));
  wires.push(mfWire(v33, bp, C.red, [{ x: v33.x, y: bot + 12 }, { x: 626, y: bot + 12 }, { x: 626, y: bbB + 8 }, { x: pX, y: bbB + 8 }, { x: pX, y: bp.y }], "orth"));
  used.push(v33, gnd);

  // PIR: 보드 오른쪽, io23 기둥 S · V · G (16장과 같은 길 — 가운데 틈 왼쪽에서는 DHT11 선보다 아래 줄로)
  const t23 = b.triple(23);
  const pir = sensor3(500, by + 22, "pir", { titleAt: { x: 538, y: by + 8 } });
  parts.push(pir.svg);
  const hi = (k) => b.lane.top + 4 + k * 6; // 보드 오른쪽 부분: 빈 띠 안 세 줄
  const lo = (k) => b.lane.top + 15 + k * 5; // 가운데 틈 왼쪽: DHT11 세 선 아래
  const stepX = (k) => bx + 244 + k * 4;
  const pirRun = (p, pin, color, dx, k) =>
    ffWire(p, pin, color, [{ x: p.x, y: hi(k) }, { x: stepX(k), y: hi(k) }, { x: stepX(k), y: lo(k) }, { x: t23.S.x + dx, y: lo(k) }, { x: t23.S.x + dx, y: pin.y + 4 }], "orth");
  wires.push(pirRun(pir.pins.S, t23.S, C.blue, -4, 2), pirRun(pir.pins.V, t23.V, C.red, 0, 1), pirRun(pir.pins.G, t23.G, C.black, 4, 0));
  used.push(t23.S, t23.V, t23.G);

  // DHT11: 보드 위 가운데. io13 기둥 → 빈 띠 위쪽 세 줄 → 가운데 틈(io12 와 io14 사이)으로 올라가 → 모듈 핀
  const t13 = b.triple(13);
  const dht = dht11(218, by - 134);
  parts.push(dht.svg);
  const dl = (k) => b.lane.top + k * 5; // G 0 · V 1 · S 2
  const chX = (k) => bx + 220 + k * 8; // 틈 안 세 길
  const jog = (k) => by - 44 + (2 - k) * 8; // 보드 위: S 가 가장 위
  const dhtRun = (p, pin, color, dx, k) =>
    ffWire(p, pin, color, [{ x: p.x, y: jog(k) }, { x: chX(k), y: jog(k) }, { x: chX(k), y: dl(k) }, { x: t13.S.x + dx, y: dl(k) }, { x: t13.S.x + dx, y: pin.y + 4 }], "orth");
  wires.push(dhtRun(dht.pins.S, t13.S, C.blue, -4, 2), dhtRun(dht.pins.V, t13.V, C.red, 0, 1), dhtRun(dht.pins.G, t13.G, C.black, 4, 0));
  used.push(t13.S, t13.V, t13.G);

  // OLED: 보드 위 왼쪽, 핀이 위로. 선은 위로 올라가 오른쪽으로 돌아 위 왼쪽 한 줄 SCL · SDA · 5V · GND 로
  const o = oled(40, by - 142);
  parts.push(o.svg);
  const hdr = { SCL: b.pin("top:SCL"), SDA: b.pin("top:SDA"), VCC: b.pin("top:5V"), GND: b.pin("top:GND") };
  const oTop = o.pins.GND.y;
  const level = { GND: oTop - 37, VCC: oTop - 28, SCL: oTop - 19, SDA: oTop - 10 };
  const loop = (k, color) => ffWire(o.pins[k], hdr[k], color, [{ x: o.pins[k].x, y: level[k] }, { x: hdr[k].x, y: level[k] }], "orth");
  wires.push(loop("GND", C.black), loop("VCC", C.red), loop("SCL", C.purple), loop("SDA", C.blue));
  used.push(hdr.SCL, hdr.SDA, hdr.VCC, hdr.GND);

  const rows = [
    { colors: [C.black, C.red, C.blue], part: "DHT11 G · V · S", to: "io13 기둥 G · V · S (보드 가운데 틈으로)" },
    { colors: [C.black, C.red, C.blue], part: "PIR G · V · S", to: "io23 기둥 G · V · S" },
    { colors: [C.black, C.red], part: "OLED GND · VCC", to: "위 왼쪽 GND · 5V" },
    { colors: [C.purple, C.blue], part: "OLED SCL · SDA", to: "위 왼쪽 SCL · SDA" },
    { colors: [C.red, C.black], part: "3V3 · GND (아래 줄)", to: "아래 + 줄 · − 줄 (보드 바깥으로), − 줄끼리 점퍼" },
    { color: C.green, part: "io14", to: `${spec.tilt.n}번 줄 (10kΩ 과 틸트 사이)` },
    { colors: [C.red, C.black], part: `10kΩ ${spec.tilt.r}번 줄 · 틸트 ${spec.tilt.t}번 줄`, to: "아래 + 줄 · 아래 − 줄" },
    { color: C.yellow, part: "io27", to: `${spec.btn}번 줄 버튼 한쪽 다리, 대각선 ${spec.btn + 2}번 줄 → 위 − 줄` },
    { color: C.orange, part: "io25", to: `${spec.buz.plus}번 줄 부저 + 다리 (− 다리 ${spec.buz.minus}번 줄 → − 줄)` },
  ];
  const table = connectionTable(bot + 30, "이렇게 꽂아요 — 모듈은 보드에 바로, 틸트 · 버튼 · 부저는 브레드보드에", rows, "plus");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 기본 보드(DevKit 38핀) ─────
 * 브레드보드(400칸) 하나에 틸트 · 버튼 · 부저를 꽂고, 아래 + 줄에 3V3 을 모아 DHT11 · PIR · OLED 가 나눠 쓴다.
 * 아래 + − 줄은 + 가 안쪽(위), − 가 바깥(아래): 아래에서 올라오는 선은 − 구멍에 곧게,
 * + 구멍에는 − 줄 구멍 사이로 올라가 + 줄 높이에서 옆으로.
 * DHT11 은 브레드보드와 보드 사이 왼쪽(핀이 아래로, S 가 D13 바로 위), PIR 은 오른쪽(핀이 위로),
 * OLED 는 보드 아래(핀이 위로): SDA · SCL → D21 · D22, VCC · GND → 그림 왼쪽 바깥 길로 브레드보드 + − 줄.
 */
function devkit() {
  const bb = breadboard({ x: 22, y: 8, cols: 30, rails: { top: true, bottom: true } });
  const bbB = bb.y + bb.h;
  const parts = [], wires = [], used = [];
  const R = (s, col) => bb.rail("bottom", s, col);
  const plusY = R("+", 1).y, minusY = R("-", 1).y;
  const X = (col) => bb.hole(col, "a").x;

  // DHT11 · PIR 자리를 먼저 정하고 보드를 그 아래에
  const dht = dht11(118, bbB + 44, { titleAt: { x: 156, y: bbB + 30 } });
  const dTip = dht.pins.S.y;
  const b = makeDevkit({ x: 80, y: dTip + 40 });
  const top = b.bounds.y, bot = b.bounds.y + b.bounds.h;

  // 브레드보드: 틸트(10kΩ 11~15, 틸트 15~17) · 버튼 19~21 · 수동 부저 23 · 25
  const spec = { tilt: { r: 11, n: 15, t: 17 }, btn: 19, buz: { plus: 23, minus: 25 } };
  const c = circuits(bb, spec);
  parts.push(bb.svg, ...c.svg);
  wires.push(...c.jumpers, railLink(bb));
  parts.push(tag(X(14), bb.hole(1, "c").y, "틸트 스위치"), tag(X(20), bb.hole(1, "b").y, "버튼"), tag(X(24), bb.hole(1, "c").y, "수동 부저"));
  // D14 · D27 · D25: 위로 나가 보드와 브레드보드 사이에서 옆으로, j 칸으로 (D14 가 가장 위)
  const d14 = b.gpio(14), d27 = b.gpio(27), d25 = b.gpio(25);
  const gapLow = (k) => bbB + 12 + k * 10;
  const up = (p, hole, color, k) => mfWire(p, hole, color, [{ x: p.x, y: gapLow(k) }, { x: hole.x, y: gapLow(k) }], "orth");
  wires.push(up(d14, c.j(spec.tilt.n), C.green, 0), up(d27, c.j(spec.btn), C.yellow, 1), up(d25, c.j(spec.buz.plus), C.orange, 2));
  used.push(d14, d27, d25);
  // GND(위 줄) → 곧게 올라가 아래 − 줄 10번 칸
  const gTop = b.power("GND", 0), mIn = R("-", 10);
  wires.push(mfWire(gTop, mIn, C.black, [{ x: gTop.x, y: minusY }], "orth"));
  used.push(gTop);
  // 3V3(위 줄 끝) → 26 · 27번 열 사이로 올라가 아래 + 줄 27번 칸
  const v33 = b.power("3V3"), pIn = R("+", 27), vX = X(27);
  wires.push(mfWire(v33, pIn, C.red, [{ x: v33.x, y: top - 8 }, { x: vX, y: top - 8 }, { x: vX, y: plusY }], "orth"));
  used.push(v33);

  // DHT11: 핀이 아래로(왼→오 G V S). S → D13 (곧게), G · V → 모듈 왼쪽으로 돌아 올라가 − 줄 4번 칸 · + 줄 3번 칸
  parts.push(dht.svg);
  const d13 = b.gpio(13);
  wires.push(ffWire(dht.pins.S, d13, C.blue, [{ x: dht.pins.S.x, y: dTip + 8 }, { x: d13.x, y: dTip + 8 }], "orth"));
  const dgIn = R("-", 4), dvIn = R("+", 3), dgX = X(4), dvX = X(3);
  wires.push(mfWire(dht.pins.G, dgIn, C.black, [{ x: dht.pins.G.x, y: dTip + 8 }, { x: dgX, y: dTip + 8 }, { x: dgX, y: minusY }], "orth"));
  wires.push(mfWire(dht.pins.V, dvIn, C.red, [{ x: dht.pins.V.x, y: dTip + 16 }, { x: dvX, y: dTip + 16 }, { x: dvX, y: plusY }], "orth"));
  used.push(d13);

  // PIR: 브레드보드와 보드 사이 오른쪽, 핀이 위로(G V S). G → − 줄 29번 칸(곧게), V → + 줄 29번 칸,
  // S → 그림 오른쪽 바깥 길로 D23(아래 줄)
  const pir = sensor3(488, bbB + 44, "pir", { side: "top" });
  parts.push(pir.svg);
  const d23 = b.gpio(23), pE = R("+", 29), mE = R("-", 29);
  wires.push(mfWire(pir.pins.G, mE, C.black, [], "line"));
  wires.push(mfWire(pir.pins.V, pE, C.red, [{ x: pir.pins.V.x, y: pE.y }], "orth"));
  const sY = pir.pins.S.y - 10;
  wires.push(ffWire(pir.pins.S, d23, C.blue, [{ x: pir.pins.S.x, y: sY }, { x: 606, y: sY }, { x: 606, y: bot + 14 }, { x: d23.x, y: bot + 14 }], "orth"));
  used.push(d23);

  // OLED: 보드 아래, 핀이 위로. SDA → D21 (곧게), SCL → D22, GND · VCC → 그림 왼쪽 바깥 길로 − 줄 2번 칸 · + 줄 1번 칸
  const sda = b.gpio(21), scl = b.gpio(22);
  const o = oled(sda.x - 84, bot + 52);
  parts.push(o.svg);
  wires.push(ffWire(o.pins.SDA, sda, C.blue, [], "line"));
  wires.push(ffWire(o.pins.SCL, scl, C.purple, [{ x: o.pins.SCL.x, y: bot + 26 }, { x: scl.x, y: bot + 26 }], "orth"));
  const ogIn = R("-", 2), ovIn = R("+", 1), ovX = X(1);
  wires.push(mfWire(o.pins.GND, ogIn, C.black, [{ x: o.pins.GND.x, y: bot + 34 }, { x: 18, y: bot + 34 }, { x: 18, y: bbB + 16 }, { x: ogIn.x, y: bbB + 16 }], "orth"));
  wires.push(mfWire(o.pins.VCC, ovIn, C.red, [{ x: o.pins.VCC.x, y: bot + 26 }, { x: 8, y: bot + 26 }, { x: 8, y: bbB + 8 }, { x: ovX, y: bbB + 8 }, { x: ovX, y: plusY }], "orth"));
  used.push(sda, scl);

  const rows = [
    { color: C.red, part: "3V3 (위 줄 끝)", to: "브레드보드 아래 + 줄" },
    { color: C.black, part: "GND (위 줄)", to: "브레드보드 아래 − 줄, − 줄끼리 점퍼" },
    { color: C.green, part: "D14", to: `${spec.tilt.n}번 줄 (10kΩ 과 틸트 사이)` },
    { colors: [C.red, C.black], part: `10kΩ ${spec.tilt.r}번 줄 · 틸트 ${spec.tilt.t}번 줄`, to: "아래 + 줄 · 아래 − 줄" },
    { color: C.yellow, part: "D27", to: `${spec.btn}번 줄 버튼 한쪽 다리, 대각선 ${spec.btn + 2}번 줄 → 위 − 줄` },
    { color: C.orange, part: "D25", to: `${spec.buz.plus}번 줄 부저 + 다리 (− 다리 ${spec.buz.minus}번 줄 → − 줄)` },
    { colors: [C.red, C.black], part: "DHT11 V · G", to: "아래 + 줄 · − 줄 (모듈 왼쪽으로 돌아)" },
    { color: C.blue, part: "DHT11 S", to: "D13 (보드에 바로)" },
    { colors: [C.red, C.black], part: "PIR V · G", to: "아래 + 줄 · − 줄 (오른쪽 끝)" },
    { color: C.blue, part: "PIR S", to: "D23 (보드 바깥으로 돌아 아래 줄)" },
    { colors: [C.red, C.black], part: "OLED VCC · GND", to: "아래 + 줄 · − 줄 (그림 왼쪽 바깥으로)" },
    { colors: [C.blue, C.purple], part: "OLED SDA · SCL", to: "D21 · D22 (보드에 바로)" },
  ];
  const table = connectionTable(o.pins.GND.y + 112 + 36, "이렇게 꽂아요 — 3V3 · GND 는 브레드보드 + − 줄로 나눠 써요", rows, "devkit");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/**
 * 확장 보드 한 칸(t = b.triple(n))의 S · V · G 에 F-F 선 셋 (3핀 모듈) — 다른 핀 위를 지나지 않게:
 *   S 는 기둥 한가운데로 곧게 바깥 줄 S 핀에, V 는 옆 칸과의 틈(dir 쪽, 9.9)으로 들어가 V 줄 높이에서 옆으로,
 *   G 는 한 칸 더 바깥 틈(29.7)으로 들어가 V 줄과 G 줄 사이 틈으로 옆 칸을 건너 V 와 같은 틈에서 G 줄로.
 *   그래서 모듈 핀 차례가 dir = -1 이면 왼→오 G V S, dir = 1 이면 S V G 일 때 선이 서로 건너지 않는다.
 * from: 모듈 핀 { S, V, G }, lane: 선마다 가로 길 y { S, V, G }
 */
export function columnWires(t, from, lane, dir = -1, colors = { S: C.blue, V: C.red, G: C.black }) {
  const r1 = (v) => Math.round(v * 10) / 10;
  const near = r1(t.S.x + dir * 9.9), far = r1(t.S.x + dir * 29.7), gapY = r1((t.V.y + t.G.y) / 2);
  const run = (k, via) => ffWire(from[k], t[k], colors[k], [{ x: from[k].x, y: lane[k] }, ...via], "orth");
  return [
    run("S", [{ x: t.S.x, y: lane.S }]),
    run("V", [{ x: near, y: lane.V }, { x: near, y: t.V.y }]),
    run("G", [{ x: far, y: lane.G }, { x: far, y: gapY }, { x: near, y: gapY }, { x: near, y: t.G.y }]),
  ];
}

/** 확장 보드 점퍼 메모 (보드 그림의 아래 메모와 같은 글) — 메모 자리에 선이 지나갈 때 보드 메모를 빼고 다른 자리에 */
export const jumperNote = (b, x, anchor = "middle") =>
  note(x, b.bounds.y + b.bounds.h - 10, "JUMP 점퍼는 3.3V 쪽 (V 줄 = 3.3V)", anchor, 12);

/* ───── 확장 보드(38핀 확장 보드 + DevKit), 점퍼 3.3V ─────
 * 검정 G 핀이 모두 GND 라 + − 줄 없이: 틸트 · 버튼 · 부저의 GND 줄은 가까운 G 핀에 바로(선 셋),
 * 10kΩ 은 가운데 홈을 건너 세로로 꽂아(위 칸 19번 줄 ↔ 아래 칸 19번 줄) 위 칸 19번 줄에 전원 헤더 3V 를 바로(브레드보드 위를 넘어).
 * 부품 줄을 보드 칸 순서(P12 G · P14 · P27 · P26 G · P25 · P32 G)대로 놓아 선이 엇갈리지 않는다.
 */
function expansion() {
  const bb = breadboard({ x: 22, y: 40, cols: 30 });
  const b = makeExpansion({ x: 22, y: bb.y + bb.h + 180, jumper: "3V3" });
  const top = b.bounds.y, bot = top + b.bounds.h - 24; // 기판 아래 끝 (메모 줄 빼고)
  const parts = [], wires = [], used = [];
  const lane = (k) => top - 12 - k * 9;
  const X = (c) => bb.hole(c, "a").x;
  const J = (c) => bb.hole(c, "j");

  // 틸트(풀업): 10kΩ 세로 (19,d)~(19,f) 가 홈을 건너 위 칸 19번 줄(3V)과 아래 칸 19번 줄(← P14)을 잇고, 틸트 (17,i)~(19,i), 17 → G 핀
  const TL = { t: 17, n: 19 };
  bb.tint(TL.n, "top"); [TL.t, TL.n].forEach((c) => bb.tint(c, "bottom"));
  parts.push(resistor(bb.hole(TL.n, "d"), bb.hole(TL.n, "f"), { bands: TEN_K }).svg);
  parts.push(tiltSwitch(bb.hole(TL.t, "i"), bb.hole(TL.n, "i")).svg);
  // 10kΩ 글씨는 저항 왼쪽에 (오른쪽은 버튼)
  parts.push(`<text x="${X(TL.n) - 10}" y="${bb.hole(TL.n, "e").y}" text-anchor="end" dominant-baseline="central" font-size="12" font-weight="700" fill="#343a40" stroke="#f1f3f5" stroke-width="3" paint-order="stroke">10kΩ</text>`);
  // 버튼: 다리 (21,e)(23,e)(21,f)(23,f). 신호 (21, j) ← P27, 대각선 (23, a) → 버튼 오른쪽 길(24 · 25번 열 사이)로 내려와 G 핀
  const BT = { s: 21, g: 23 };
  parts.push(button(bb, BT.s).svg);
  bb.tint(BT.s, "bottom"); bb.tint(BT.g, "top");
  // 수동 부저: + (26,f) ← P25, − (28,f) → G 핀
  const Z = { p: 26, m: 28 };
  [Z.p, Z.m].forEach((c) => bb.tint(c, "bottom"));
  parts.push(buzzer(bb.hole(Z.p, "f"), bb.hole(Z.m, "f")).svg);
  parts.unshift(bb.svg); // 옅은 칠(tint)이 들어간 뒤에 그린다
  parts.push(tag(X(TL.t - 1), bb.hole(1, "c").y, "틸트 스위치"), tag(X(BT.s + 1), bb.hole(1, "b").y, "버튼"), tag(X(Z.p + 1), bb.hole(1, "c").y, "수동 부저"));

  // 3.3V: 전원 헤더 3V(첫째) → 왼쪽 틈으로 올라가 DHT11 왼쪽 · 브레드보드 왼쪽 바깥으로 돌아 위를 넘어 위 칸 19번 줄 (10kΩ 위 끝)
  const v33 = b.power("3V3", 0), tIn = bb.hole(TL.n, "a"), feedX = v33.x - 10, feedY = bb.y - 16, outX = 10, turnY = bb.y + bb.h + 8;
  wires.push(mfWire(v33, tIn, C.red, [{ x: feedX, y: v33.y }, { x: feedX, y: turnY }, { x: outX, y: turnY }, { x: outX, y: feedY }, { x: tIn.x, y: feedY }], "orth"));
  used.push(v33);

  // P14 · P27 · P25 칸 S → 틸트 · 버튼 · 부저 줄, GND 셋 → 가까운 G 핀 (오른쪽 것일수록 보드에 가까운 길)
  const s14 = b.gpio(14), s27 = b.gpio(27), s25 = b.gpio(25), t13 = b.gpio(13);
  used.push(s14, s27, s25, t13);
  const up = (p, hole, color, k) => mfWire(p, hole, color, [{ x: p.x, y: lane(k) }, { x: hole.x, y: lane(k) }], "orth");
  const bHole = bb.hole(BT.g, "a"), bX = X(BT.g) + 24;
  const gTilt = b.ground(J(TL.t), { side: "top", avoid: used });
  used.push(gTilt);
  // 버튼 GND 는 P27 · P25 사이 P26 칸 G 로 (길 bX 와 P27 사이 가운데에서 가장 가까운 G)
  const gBtn = b.ground({ x: (bX + s27.x) / 2, y: bHole.y }, { side: "top", avoid: used });
  used.push(gBtn);
  const gBuz = b.ground(J(Z.m), { side: "top", avoid: used });
  used.push(gBuz);
  wires.push(
    up(gTilt, J(TL.t), C.black, 2), up(s14, J(TL.n), C.green, 2), up(s27, J(BT.s), C.yellow, 3),
    mfWire(gBtn, bHole, C.black, [{ x: gBtn.x, y: lane(2) }, { x: bX, y: lane(2) }, { x: bX, y: bHole.y + 8 }, { x: bHole.x, y: bHole.y + 8 }], "orth"),
    up(s25, J(Z.p), C.orange, 1), up(gBuz, J(Z.m), C.black, 0),
  );

  // DHT11: 보드 위 왼쪽, 핀이 아래로(G V S). G → 전원 헤더 GND(첫째, 위에서 바로), V → 전원 헤더 3V(둘째, GND 핀 사이 틈으로), S → P13 칸 S
  const dht = dht11(140, top - 150);
  parts.push(dht.svg);
  const dg = b.power("GND", 2), dv = b.power("3V3", 1), vSeam = dg.x + 10;
  wires.push(ffWire(dht.pins.G, dg, C.black, [{ x: dht.pins.G.x, y: lane(1) }, { x: dg.x, y: lane(1) }], "orth"));
  wires.push(ffWire(dht.pins.V, dv, C.red, [{ x: dht.pins.V.x, y: lane(0) }, { x: vSeam, y: lane(0) }, { x: vSeam, y: dv.y }], "orth"));
  wires.push(ffWire(dht.pins.S, t13, C.blue, [{ x: dht.pins.S.x, y: lane(1) }, { x: t13.x, y: lane(1) }], "orth"));
  used.push(dg, dv);

  // PIR: 보드 아래 오른쪽, 핀이 위로(G V S). P23 칸(아래 줄): S 는 곧게, V · G 는 왼쪽 틈으로
  const t23 = b.triple(23);
  const pir = sensor3(t23.S.x - 88, bot + 70, "pir", { side: "top", titleAt: { x: t23.S.x - 102, y: bot + 104, anchor: "end" } });
  parts.push(pir.svg);
  wires.push(...columnWires(t23, pir.pins, { S: bot + 42, V: bot + 34, G: bot + 26 }));
  used.push(t23.S, t23.V, t23.G);

  // OLED: 보드 왼쪽 아래, 핀이 위로. I2C 헤더 안쪽 줄로 — 선은 바깥 줄(UART) 핀 사이 틈으로 (10장 본보기와 같은 길)
  const bus = b.i2c(0);
  const o = oled(110, bot + 54, { titleAt: { x: 98, y: bot + 110, anchor: "end" } });
  parts.push(o.svg);
  const lanes = { GND: bot + 28, VCC: bot + 20, SDA: bot + 4, SCL: bot + 12 };
  const color = { GND: C.black, VCC: C.red, SDA: C.blue, SCL: C.purple };
  for (const k of ["GND", "VCC", "SDA", "SCL"]) {
    const q = bus[k], from = o.pins[k], sx = q.x - 9.9;
    wires.push(ffWire(from, q, color[k], [{ x: from.x, y: lanes[k] }, { x: sx, y: lanes[k] }, { x: sx, y: q.y }], "orth"));
    used.push(q);
  }

  const rows = [
    { colors: [C.black, C.red], part: "DHT11 G · V", to: "전원 헤더 GND · 3V (3.3V)" },
    { color: C.blue, part: "DHT11 S", to: "위 줄 P13 칸 S" },
    { colors: [C.black, C.red, C.blue], part: "PIR G · V · S", to: "아래 줄 P23 칸 G · V · S" },
    { colors: [C.black, C.red], part: "OLED GND · VCC", to: "I2C 헤더 GND · VCC" },
    { colors: [C.blue, C.purple], part: "OLED SDA · SCL", to: "I2C 헤더 D21 · D22" },
    { color: C.red, part: "전원 헤더 3V", to: `위 칸 ${TL.n}번 줄 (보드 위를 넘어, 10kΩ 위 끝)` },
    { color: C.green, part: "P14 칸 S", to: `아래 칸 ${TL.n}번 줄 (10kΩ 아래 끝과 틸트 사이)` },
    { color: C.black, part: `틸트 ${TL.t}번 줄`, to: `위 줄 ${gTilt.label} 핀 (검정 G 는 모두 GND)` },
    { color: C.yellow, part: "P27 칸 S", to: `${BT.s}번 줄 버튼 한쪽 다리` },
    { color: C.black, part: `버튼 대각선 다리 ${BT.g}번 줄(a 칸)`, to: `위 줄 ${gBtn.label} 핀` },
    { color: C.orange, part: "P25 칸 S", to: `${Z.p}번 줄 부저 + 다리` },
    { color: C.black, part: `부저 − 다리 ${Z.m}번 줄`, to: `위 줄 ${gBuz.label} 핀` },
  ];
  const table = connectionTable(o.pins.GND.y + 112 + 24, "이렇게 꽂아요 — 3.3V 는 전원 헤더 3V 에서, 틸트 · 버튼 · 부저는 브레드보드에", rows, b.legend);
  return { body: compose(b.draw(used, { note: false }), parts, wires, [jumperNote(b, 330), table.svg]), height: table.bottom };
}

const T = {
  plus: "병아리 키우기 배선도(ESP32 Plus 확장 보드): 모듈은 F-F 듀폰선으로 보드에 바로 — DHT11 G · V · S 는 io13 기둥 G · V · S(선은 보드 가운데 틈으로), PIR 센서 G · V · S 는 io23 기둥 G · V · S, OLED GND · VCC · SCL · SDA 는 위 왼쪽 GND · 5V · SCL · SDA. 보드 위 브레드보드: 아래 줄 3V3 · GND → 보드 오른쪽 바깥으로 돌아 아래 + 줄 · − 줄, − 줄끼리 점퍼. 틸트 스위치: 10kΩ 저항 14 · 18번 줄(14번 줄 → + 줄), io14 → 18번 줄, 틸트 스위치 18 · 20번 줄(20번 줄 → − 줄). 버튼은 가운데 홈에 걸쳐 22 · 24번 줄: io27 → 22번 줄, 대각선 24번 줄 → 위 − 줄. 수동 부저 + 다리 26번 줄 ← io25, − 다리 28번 줄 → − 줄",
  devkit: "기본 보드(ESP32 DevKit 38핀) 병아리 키우기 배선도: 보드 위 브레드보드 — 틸트 스위치: 10kΩ 저항 11 · 15번 줄(11번 줄 → + 줄), D14 → 15번 줄, 틸트 스위치 15 · 17번 줄(17번 줄 → − 줄). 버튼은 가운데 홈에 걸쳐 19 · 21번 줄: D27 → 19번 줄, 대각선 21번 줄 → 위 − 줄. 수동 부저 + 다리 23번 줄 ← D25, − 다리 25번 줄 → − 줄. 3V3(위 줄 끝) → 아래 + 줄, 위 줄 GND → 아래 − 줄, − 줄끼리 점퍼. DHT11 은 브레드보드와 보드 사이 왼쪽: S → D13, V · G → 모듈 왼쪽으로 돌아 + − 줄. PIR 센서는 그 오른쪽: V · G → + − 줄 오른쪽 끝, S → 보드 바깥으로 돌아 D23. OLED 는 보드 아래: SDA → D21, SCL → D22, VCC · GND → 그림 왼쪽 바깥으로 돌아 + − 줄",
  expansion: "확장 보드(ESP32 38핀 확장 보드 + DevKit) 병아리 키우기 배선도: JUMP 점퍼는 평소 자리(3.3V 쪽). 3.3V 가 꼭 있어야 하는 것은 왼쪽 위 전원 헤더 3V 핀에서. DHT11 G · V 는 전원 헤더 GND · 3V, S 는 위 줄 P13 칸 S 핀에 F-F 듀폰선으로 바로. PIR 센서 G · V · S 는 아래 줄 P23 칸 G · V · S, OLED GND · VCC · SDA · SCL 은 I2C 헤더 GND · VCC · D21 · D22. 보드 위 브레드보드는 + − 줄 없이 GND 선을 가까운 G 핀에 바로(검정 G 핀은 모두 GND). 10kΩ 저항은 가운데 홈을 건너 19번 줄에 세로로: 위 칸 19번 줄 ← 전원 헤더 3V(브레드보드 왼쪽으로 돌아 위를 넘어), 아래 칸 19번 줄 ← P14 칸 S 핀. 틸트 스위치 17 · 19번 줄, 17번 줄 → 위 줄 P12 칸 G 핀. 버튼은 가운데 홈에 걸쳐 21 · 23번 줄: P27 칸 S 핀 → 21번 줄, 대각선 23번 줄(a 칸) → 위 줄 P26 칸 G 핀. 수동 부저 + 다리 26번 줄 ← P25 칸 S 핀, − 다리 28번 줄 → 위 줄 P34 칸 G 핀",
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wck", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wckk", T.devkit, r.body, r.height); },
    expansion: () => { const r = expansion(); return svgDoc("wckx", T.expansion, r.body, r.height); },
  },
};
