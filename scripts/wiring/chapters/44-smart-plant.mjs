// 융합 F17 "스마트 화분" — 토양 수분 센서 S → 34번, 수위 센서 S → 35번 (WiFi 를 함께 쓰니 아날로그는 ADC1 32~39번),
// 릴레이 S → 26번, OLED I2C(SCL 22 · SDA 21). 펌프 회로: 보드 5V(VIN) → 릴레이 COM, 릴레이 NO → 펌프 +, 펌프 − → GND.
// 두 센서는 3V3 으로 (5V 를 주면 34 · 35번에 3.3V 넘게 들어갈 수 있다). 릴레이 · 펌프 · OLED 는 5V.
//
// Plus: OLED 는 보드 위에서 위 한 줄 SCL · SDA · 5V · GND 로(39장과 같은 꼴).
//   릴레이는 보드 오른쪽, 입력 핀이 위로: G · V · S 는 ESP32 모듈 위 띠를 지나 io26 기둥과 오른쪽 TX · RX · G · V 장식 핀 사이 틈으로
//   올라가 기둥 G · V · S 에 옆에서 꽂는다(다른 핀 위를 지나지 않게).
//   릴레이 단자는 아래: COM → 보드 아래로 돌아 아래 줄 VIN, NO → 아래 물통 속 펌프 +.
//   두 센서는 보드 아래(핀이 아래로): S 는 두 모듈 사이로 올라가 아래 줄 io34 · io35, V · G 는 맨 아래 + − 줄 띠(3V3 · GND).
//   펌프 − 는 물통 오른쪽 바깥으로 내려와 띠 − 줄 오른쪽 끝. (COM 선이 두 센서 S 선을 한 번씩 건넌다 — VIN 이 34 · 35 보다 왼쪽이라 피할 수 없다)
// DevKit: 보드 위에 띠 둘을 위아래로 — 맨 위 물통 · 릴레이, 5V 띠(VIN · 위 줄 GND), 두 센서, 3V3 띠(3V3), 보드. 두 띠의 − 줄은 점퍼로.
//   릴레이 S · 두 센서 S 는 띠의 구멍 없는 칸(또는 구멍 사이)으로 지나 D26 · D35 · D34 에 바로. OLED 는 보드 아래(39장과 같은 꼴):
//   GND · SDA · SCL 은 아래 줄에 바로, VCC 는 보드 왼쪽 바깥 길로 5V 띠 + 줄.
// 확장 보드: 릴레이(5V)를 P26 칸 G · V · S 에 바로 꽂으니 V 줄이 5V 여야 한다 → 이번 수업은 점퍼 5V.
//   두 센서는 34 · 35번에 3.3V 넘게 들어가면 안 되니 G · V 를 왼쪽 위 전원 헤더 GND · 3V 에(3V 핀은 점퍼와 상관없이 3.3V),
//   S 만 위 줄 P34 · P35 칸 S 에. 선이 서로 건너지 않게 두 센서는 맨 위에 겹쳐 두고(토양 수분 위, 수위 아래)
//   G · V 는 왼쪽으로 곧게 내려 전원 헤더로, S 는 오른쪽으로 넘어가 P34 · P35 로. 그 안쪽에 물통 · 릴레이:
//   릴레이 COM ← 위 줄 5V 칸 S, NO → 펌프 빨강(+), 펌프 검정(−) → 위 줄 P12 칸 G (F-F 듀폰선 구멍에 펌프 선 끝을 꽂아요).
//   OLED → I2C 헤더 (VCC 는 V 줄을 따라 약 4.6V — OLED 모듈은 괜찮다).
import { COLORS as C, compose, connectionTable, ffWire, mfWire, mmWire, name, svgDoc, wire } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { columnWires } from "./43-chick.mjs";
import { breadboard, oled, relay, sensor3, waterPump } from "../parts.mjs";

/** 나사 단자 · 펌프 선 끝 (벗긴 선 끝을 꽂는다) */
const bare = (from, to, color, via = [], style = "orth") => wire(from, to, color, { via, style, ends: ["m", "m"] });
/** 작은 이름표 (선 사이 좁은 자리) */
const tag = (x, y, s, anchor = "middle") => name(x, y, s, anchor, 13);

/* ───── ESP32 Plus ───── */
function plus() {
  const b = makePlus({ x: 60, y: 200 });
  const { x: bx, y: by, w: bw, h: bh } = b.bounds;
  const parts = [], wires = [], used = [];
  const bot = by + bh - 25; // 기판 아래 끝

  // OLED: 보드 위(핀이 위로). 선은 위로 올라가 왼쪽으로 돌아 위 한 줄 SCL · SDA · 5V · GND 로 (39장과 같은 꼴)
  const o = oled(214, 58, { titleAt: { x: 332, y: 112, anchor: "start" } });
  parts.push(o.svg);
  const t = { SCL: b.pin("top:SCL"), SDA: b.pin("top:SDA"), VCC: b.pin("top:5V"), GND: b.pin("top:GND") };
  const level = { GND: o.pins.GND.y - 8, VCC: o.pins.GND.y - 16, SCL: o.pins.GND.y - 24, SDA: o.pins.GND.y - 32 };
  const oc = { GND: C.black, VCC: C.red, SCL: C.purple, SDA: C.blue };
  for (const k of ["GND", "VCC", "SCL", "SDA"]) wires.push(ffWire(o.pins[k], t[k], oc[k], [{ x: o.pins[k].x, y: level[k] }, { x: t[k].x, y: level[k] }], "orth"));
  used.push(t.SCL, t.SDA, t.VCC, t.GND);

  // 릴레이: 보드 오른쪽, 입력 핀이 위로(G · V · S), 단자가 아래로(COM · NO)
  // 입력 선은 ESP32 모듈 위 띠(오른쪽 장식 핀 아래)로 와서 io26 기둥 오른쪽 틈에서 올라가 핀 높이에서 옆으로 꽂는다.
  // S 가 가장 높은 줄 · 가장 바깥(오른쪽) 틈, G 가 가장 낮은 줄 · 가장 안쪽 틈이라 서로 건너지 않는다.
  const t26 = b.triple(26);
  const level26 = { S: 308.5, V: 313, G: 317.5 }, rise = { S: t26.S.x + 32, V: t26.S.x + 22, G: t26.S.x + 13 };
  const r = relay(bx + bw + 18, level26.G + 12, { side: "top", title: false });
  parts.push(r.svg, tag(r.pins.V.x + 10, r.pins.V.y - 24, "릴레이 모듈"));
  const rc = { G: C.black, V: C.red, S: C.yellow };
  for (const k of ["G", "V", "S"]) wires.push(ffWire(r.pins[k], t26[k], rc[k], [{ x: r.pins[k].x, y: level26[k] }, { x: rise[k], y: level26[k] }, { x: rise[k], y: t26[k].y }], "orth"));
  used.push(t26.S, t26.V, t26.G);

  // 두 센서: 보드 아래, 핀이 아래로. 토양 수분 G · V · S, 수위 S · V · G (S 끼리 두 모듈 사이로 올라간다)
  const sy = bot + 46;
  const soil = sensor3(312, sy, "soil", { title: false });
  const water = sensor3(432, sy, "water", { pins: ["S", "V", "G"], title: false });
  parts.push(soil.svg, water.svg, tag(350, sy - 12, "토양 수분 센서"), tag(470, sy - 12, "수위 센서"));
  const s34 = b.gpio(34, { at: "bottom" }), s35 = b.gpio(35, { at: "bottom" });
  const under = soil.pins.S.y + 8;
  wires.push(ffWire(soil.pins.S, s34, C.green, [{ x: soil.pins.S.x, y: under }, { x: 392, y: under }, { x: 392, y: bot - 6 }, { x: s34.x, y: bot - 6 }], "orth"));
  wires.push(ffWire(water.pins.S, s35, C.teal, [{ x: water.pins.S.x, y: under }, { x: 422, y: under }, { x: 422, y: bot }, { x: s35.x, y: bot }], "orth"));
  used.push(s34, s35);

  // 릴레이 COM → 보드 아래로 돌아 아래 줄 VIN (보드 바로 아래 길)
  const vin = b.pin("bot:VIN");
  wires.push(wire(vin, r.pins.COM, C.red, { via: [{ x: vin.x, y: bot + 10 }, { x: r.pins.COM.x, y: bot + 10 }], style: "orth", ends: ["f", "m"] }));
  used.push(vin);

  // + − 줄 띠 (3V3 · GND): 센서 아래. 띠는 + 가 위, − 가 아래 — − 줄로 가는 선은 + 줄 구멍 사이로 내려와 옆 구멍에
  const strip = breadboard({ x: 22, y: under + 36, cols: 30, railsOnly: true });
  const rail = (s, c) => strip.rail("top", s, c);
  const plusY = rail("+", 1).y, minusY = rail("-", 1).y, jogY = plusY - 12;
  parts.push(strip.svg);
  const toPlus = (p, c, color) => mfWire(p, rail("+", c), color, [{ x: p.x, y: jogY }, { x: rail("+", c).x, y: jogY }], "orth");
  const toMinus = (p, c, color) => mfWire(p, rail("-", c), color, [{ x: p.x, y: jogY }, { x: rail("-", c).x - 8, y: jogY }, { x: rail("-", c).x - 8, y: minusY }], "orth");
  const v33 = b.power("3V3"), gnd = b.power("GND", 1);
  wires.push(toPlus(v33, 14, C.red), toMinus(gnd, 17, C.black));
  used.push(v33, gnd);
  // 센서 V · G → 띠
  wires.push(toPlus(soil.pins.V, 20, C.red), toMinus(soil.pins.G, 19, C.black));
  wires.push(toPlus(water.pins.V, 27, C.red), toMinus(water.pins.G, 28, C.black));

  // 물통 · 펌프: 오른쪽 아래. NO → 펌프 +, 펌프 − → 물통 오른쪽 바깥으로 내려와 띠 − 줄 오른쪽 끝(아래에서)
  const tank = waterPump(530, sy + 40, { w: 100, h: 116, hose: "left" });
  parts.push(tank.svg);
  wires.push(bare(r.pins.NO, tank.plus, C.red, [{ x: r.pins.NO.x, y: tank.plus.y - 22 }, { x: tank.plus.x, y: tank.plus.y - 22 }]));
  const pm = rail("-", 29), low = strip.y + strip.h + 10;
  wires.push(bare(tank.minus, pm, C.black, [{ x: tank.minus.x, y: tank.minus.y - 18 }, { x: 636, y: tank.minus.y - 18 }, { x: 636, y: low }, { x: pm.x, y: low }]));

  const rows = [
    { colors: [C.black, C.red], part: "OLED GND · VCC", to: "위 한 줄 GND · 5V (보드에 바로)" },
    { colors: [C.purple, C.blue], part: "OLED SCL · SDA", to: "위 한 줄 SCL · SDA (보드에 바로)" },
    { colors: [C.black, C.red, C.yellow], part: "릴레이 G · V · S", to: "io26 기둥 G · V · S (기둥 옆 틈으로)" },
    { color: C.red, part: "릴레이 COM", to: "아래 줄 VIN (보드 아래로 돌아)" },
    { color: C.red, part: "릴레이 NO", to: "펌프 빨강(+)" },
    { color: C.black, part: "펌프 검정(−)", to: "− 줄 끝 (물통 바깥으로 돌아)" },
    { colors: [C.red, C.black], part: "3V3 · GND (아래 줄)", to: "+ 줄 · − 줄" },
    { color: C.green, part: "토양 수분 센서 S", to: "아래 줄 io34" },
    { color: C.teal, part: "수위 센서 S", to: "아래 줄 io35" },
    { colors: [C.red, C.black], part: "두 센서 V · G", to: "+ 줄 · − 줄 (3V3)" },
  ];
  const table = connectionTable(low + 24, "이렇게 꽂아요 — 센서는 3V3, 릴레이와 펌프는 5V", rows, "plus");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 기본 보드(DevKit 38핀) ─────
 * + − 줄 띠 둘을 위아래로: 위 5V 띠(VIN · 위 줄 GND) 위에 물통 · 릴레이, 그 아래 두 센서, 아래 3V3 띠(3V3), 그 아래 보드.
 * 띠는 + 가 위(바깥), − 가 아래(안쪽). 띠를 지나는 선은 구멍 없는 칸(5 · 7번 칸 사이처럼 구멍이 빠진 자리)이나 구멍 사이로.
 * 두 띠의 − 줄은 점퍼로 잇는다. OLED 는 보드 아래(GND · SDA · SCL 은 아래 줄에 바로, VCC 는 그림 왼쪽 바깥 길로 5V 띠 + 줄).
 */
function devkit() {
  const parts = [], wires = [], used = [];
  const s5 = breadboard({ x: 22, y: 152, cols: 30, railsOnly: true });
  const r5 = (sg, c) => s5.rail("top", sg, c);
  const p5 = r5("+", 1).y, m5 = r5("-", 1).y;
  const sy = s5.y + s5.h + 36; // 두 센서 위 끝
  const s3 = breadboard({ x: 22, y: sy + 110 + 12 + 30, cols: 30, railsOnly: true });
  const r3 = (sg, c) => s3.rail("top", sg, c);
  const p3 = r3("+", 1).y, m3 = r3("-", 1).y;
  const under = s3.y + s3.h; // 3V3 띠 아래 끝
  const b = makeDevkit({ x: 110, y: under + 40 });
  const BY = b.bounds.y, bot = b.bounds.y + b.bounds.h;
  parts.push(s5.svg, s3.svg);
  /** 위에서 띠로: + 줄(위)은 구멍 x 로 곧게, − 줄은 + 줄 구멍 사이(구멍 x − 8)로 내려와 옆 구멍에 */
  const fromAbove = (pin, hole, isPlus, jogY) =>
    isPlus ? [{ x: pin.x, y: jogY }, { x: hole.x, y: jogY }] : [{ x: pin.x, y: jogY }, { x: hole.x - 8, y: jogY }, { x: hole.x - 8, y: hole.y }];

  // 5V 띠: VIN → + 줄 4번 칸, 위 줄 GND → − 줄 5번 칸 (둘 다 3V3 띠 · 센서 자리 왼쪽을 곧게 올라가)
  const vin = b.power("5V"), gTop = b.power("GND", 0), v33 = b.power("3V3");
  const y1 = under + 10, y2 = under + 20;
  const vinX = r5("+", 4).x + 8, gX = r5("-", 5).x + 8;
  wires.push(mfWire(vin, r5("+", 4), C.red, [{ x: vin.x, y: y1 }, { x: vinX, y: y1 }, { x: vinX, y: p5 }], "orth"));
  wires.push(mfWire(gTop, r5("-", 5), C.black, [{ x: gTop.x, y: y2 }, { x: gX, y: y2 }, { x: gX, y: m5 }], "orth"));
  // 3V3(위 줄 끝) → 곧게 올라가 3V3 띠 + 줄 29번 칸 (− 줄은 구멍 없는 칸으로 지나)
  const v3In = r3("+", 29);
  wires.push(mfWire(v33, v3In, C.red, [{ x: v33.x, y: p3 }], "orth"));
  // 두 띠의 − 줄 잇기 (3번 칸끼리, 3V3 띠 + 줄은 구멍 사이로)
  const jA = r5("-", 3), jB = r3("-", 3);
  wires.push(mmWire(jA, jB, C.black, fromAbove(jA, jB, false, s3.y - 6), "orth"));
  used.push(vin, gTop, v33);

  // 릴레이: 5V 띠 위, 입력 핀이 아래로. G · V → 5V 띠, S → 구멍 없는 칸으로 띠를 지나 센서 자리 왼쪽 → 3V3 띠 구멍 없는 칸 → D26
  const r = relay(169, 52, { title: false });
  parts.push(r.svg, tag(320, 76, "릴레이"), tag(320, 92, "모듈"));
  const jog5 = s5.y + 8;
  wires.push(mfWire(r.pins.G, r5("-", 10), C.black, fromAbove(r.pins.G, r5("-", 10), false, jog5), "orth"));
  wires.push(mfWire(r.pins.V, r5("+", 11), C.red, fromAbove(r.pins.V, r5("+", 11), true, jog5), "orth"));
  const d26 = b.gpio(26), gap18 = r3("+", 17).x + 16, yRs = s3.y - 16;
  wires.push(ffWire(r.pins.S, d26, C.yellow, [{ x: r.pins.S.x, y: yRs }, { x: gap18, y: yRs }, { x: gap18, y: y1 }, { x: d26.x, y: y1 }], "orth"));
  used.push(d26);

  // 물통 · 펌프: 왼쪽 위. NO → 펌프 + (위로 돌아), COM → 릴레이 왼쪽으로 내려와 5V 띠 + 줄, 펌프 − → 구멍 없는 칸으로 − 줄
  const tank = waterPump(20, 24, { w: 100, h: 116, hose: "left" });
  parts.push(tank.svg);
  const top = tank.plus.y - 22;
  wires.push(bare(r.pins.NO, tank.plus, C.red, [{ x: r.pins.NO.x, y: top }, { x: tank.plus.x, y: top }]));
  const comX = 160, comIn = r5("+", 8);
  wires.push(bare(r.pins.COM, comIn, C.red, [{ x: r.pins.COM.x, y: r.pins.COM.y - 10 }, { x: comX, y: r.pins.COM.y - 10 }, { x: comX, y: jog5 }, { x: comIn.x, y: jog5 }]));
  const pmIn = r5("-", 7), pmX = pmIn.x - 14;
  wires.push(bare(tank.minus, pmIn, C.black, [{ x: pmX, y: tank.minus.y }, { x: pmX, y: m5 }]));

  // 두 센서: 두 띠 사이, 핀이 아래로. 수위 G V S · 토양 수분 S V G. V · G → 3V3 띠, S → 3V3 띠를 지나 D35 · D34
  const water = sensor3(340, sy, "water", { title: false });
  const soil = sensor3(436, sy, "soil", { pins: ["S", "V", "G"], title: false });
  parts.push(water.svg, soil.svg, tag(378, sy - 12, "수위 센서"), tag(474, sy - 12, "토양 수분 센서"));
  const jog3 = s3.y - 6;
  const d35 = b.gpio(35), d34 = b.gpio(34);
  const wsX = r3("+", 22).x + 8, ssX = r3("+", 25).x - 16;
  wires.push(ffWire(water.pins.S, d35, C.teal, [{ x: water.pins.S.x, y: jog3 }, { x: wsX, y: jog3 }, { x: wsX, y: y1 }, { x: d35.x, y: y1 }], "orth"));
  wires.push(ffWire(soil.pins.S, d34, C.green, [{ x: soil.pins.S.x, y: jog3 }, { x: ssX, y: jog3 }, { x: ssX, y: y1 }, { x: d34.x, y: y1 }], "orth"));
  used.push(d35, d34);
  const wg = r3("-", 20), wv = r3("+", 21), sv = r3("+", 27), sg = r3("-", 29);
  wires.push(mfWire(water.pins.G, wg, C.black, fromAbove(water.pins.G, wg, false, jog3), "orth"));
  wires.push(mfWire(water.pins.V, wv, C.red, fromAbove(water.pins.V, wv, true, jog3), "orth"));
  wires.push(mfWire(soil.pins.V, sv, C.red, fromAbove(soil.pins.V, sv, true, jog3), "orth"));
  wires.push(mfWire(soil.pins.G, sg, C.black, fromAbove(soil.pins.G, sg, false, jog3), "orth"));

  // OLED: 보드 아래(핀이 위로). GND → 아래 줄 GND, SDA → D21, SCL → D22, VCC → 그림 왼쪽 바깥 길 → 5V 띠 + 줄 1번 칸 (아래에서)
  const gBot = b.power("GND", 1);
  const o = oled(gBot.x - 24, bot + 70, { titleAt: { x: gBot.x + 30, y: bot + 200 } });
  parts.push(o.svg);
  const sda = b.gpio(21), scl = b.gpio(22), p1 = r5("+", 1), p1X = p1.x - 8;
  wires.push(ffWire(o.pins.GND, gBot, C.black, [], "line"));
  wires.push(ffWire(o.pins.SDA, sda, C.blue, [{ x: o.pins.SDA.x, y: bot + 30 }, { x: sda.x, y: bot + 30 }], "orth"));
  wires.push(ffWire(o.pins.SCL, scl, C.purple, [{ x: o.pins.SCL.x, y: bot + 40 }, { x: scl.x, y: bot + 40 }], "orth"));
  wires.push(mfWire(o.pins.VCC, p1, C.red, [{ x: o.pins.VCC.x, y: bot + 50 }, { x: 8, y: bot + 50 }, { x: 8, y: s5.y + s5.h + 10 }, { x: p1X, y: s5.y + s5.h + 10 }, { x: p1X, y: p1.y }], "orth"));
  used.push(gBot, sda, scl);

  const rows = [
    { colors: [C.red, C.black], part: "VIN · GND (위 줄)", to: "5V 띠 + 줄 · − 줄 (센서 자리 왼쪽으로 올라가)" },
    { color: C.red, part: "3V3 (위 줄 끝)", to: "3V3 띠 + 줄" },
    { color: C.black, part: "5V 띠 − 줄", to: "3V3 띠 − 줄 (점퍼)" },
    { colors: [C.black, C.red], part: "릴레이 G · V", to: "5V 띠 − 줄 · + 줄" },
    { color: C.yellow, part: "릴레이 S", to: "D26 (띠의 구멍 없는 칸으로)" },
    { color: C.red, part: "릴레이 COM", to: "5V 띠 + 줄" },
    { color: C.red, part: "릴레이 NO", to: "펌프 빨강(+)" },
    { color: C.black, part: "펌프 검정(−)", to: "5V 띠 − 줄" },
    { color: C.teal, part: "수위 센서 S", to: "D35 (3V3 띠의 구멍 사이로)" },
    { color: C.green, part: "토양 수분 센서 S", to: "D34 (3V3 띠의 구멍 없는 칸으로)" },
    { colors: [C.red, C.black], part: "두 센서 V · G", to: "3V3 띠 + 줄 · − 줄" },
    { colors: [C.black, C.blue, C.purple], part: "OLED GND · SDA · SCL", to: "GND · D21 · D22 (아래 줄에 바로)" },
    { color: C.red, part: "OLED VCC", to: "5V 띠 + 줄 (그림 왼쪽 바깥 길)" },
  ];
  const table = connectionTable(bot + 226, "이렇게 꽂아요 — 센서는 3V3 띠, 릴레이 · 펌프 · OLED 는 5V 띠", rows, "devkit");
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

/* ───── 확장 보드(38핀 확장 보드 + DevKit), 점퍼 5V ───── */
function expansion() {
  const Y = 498;
  const b = makeExpansion({ x: 22, y: Y, jumper: "5V" });
  const parts = [], wires = [], used = [];
  const lane = (k) => Y - 12 - k * 9;

  // 두 센서(핀이 아래로, G V S): 토양 수분이 맨 위, 수위가 그 아래 — G · V 는 왼쪽으로 곧게 전원 헤더, S 는 오른쪽으로
  const soil = sensor3(116, 30, "soil", { title: false });
  const water = sensor3(150, 184, "water", { title: false });
  parts.push(soil.svg, water.svg, tag(206, 84, "토양 수분 센서", "start"), tag(240, 238, "수위 센서", "start"));
  const hdr = { g0: b.power("GND", 2), g1: b.power("GND", 3), v0: b.power("3V3", 0), v1: b.power("3V3", 1) };
  // 토양: G → 전원 헤더 GND(첫째) 위에서 바로, V → 3V(첫째) (GND 핀 사이 틈으로), S → P34 칸 S (맨 위 길로)
  const s34 = b.gpio(34), s35 = b.gpio(35);
  const sp = soil.pins, wp = water.pins, sBot = sp.G.y;
  wires.push(ffWire(sp.G, hdr.g0, C.black, [], "line"));
  wires.push(ffWire(sp.V, hdr.v0, C.red, [{ x: sp.V.x, y: sBot + 8 }, { x: hdr.v0.x + 10, y: sBot + 8 }, { x: hdr.v0.x + 10, y: hdr.v0.y }], "orth"));
  wires.push(ffWire(sp.S, s34, C.green, [{ x: sp.S.x, y: sBot + 16 }, { x: s34.x, y: sBot + 16 }], "orth"));
  // 수위: G → GND(둘째), V → 3V(둘째) (틈으로), S → P35 칸 S
  const wBot = wp.G.y;
  wires.push(ffWire(wp.G, hdr.g1, C.black, [{ x: wp.G.x, y: wBot + 8 }, { x: hdr.g1.x, y: wBot + 8 }], "orth"));
  wires.push(ffWire(wp.V, hdr.v1, C.red, [{ x: wp.V.x, y: wBot + 16 }, { x: hdr.v1.x + 10, y: wBot + 16 }, { x: hdr.v1.x + 10, y: hdr.v1.y }], "orth"));
  wires.push(ffWire(wp.S, s35, C.teal, [{ x: wp.S.x, y: wBot + 4 }, { x: s35.x, y: wBot + 4 }], "orth"));
  used.push(hdr.g0, hdr.g1, hdr.v0, hdr.v1, s34, s35);

  // 릴레이(입력 핀이 아래로 G · V · S, 단자가 위로 NO · COM): P26 칸에 바로 — S 는 곧게, V · G 는 왼쪽 틈으로
  const t26 = b.triple(26);
  const r = relay(t26.S.x - 65, 370, { title: false, terminals: ["NO", "COM"] });
  parts.push(r.svg, tag(r.pins.V.x + 10, 323, "릴레이 모듈"));
  wires.push(...columnWires(t26, r.pins, { S: lane(2), V: lane(1), G: lane(0) }, -1, { S: C.yellow, V: C.red, G: C.black }));
  used.push(t26.S, t26.V, t26.G);

  // 물통 · 펌프: 릴레이 왼쪽. COM ← 위 줄 5V 칸 S (물통 위를 넘어 왼쪽으로), NO → 펌프 +, 펌프 − → 가장 가까운 G 핀 (검정 G 는 모두 GND)
  const tank = waterPump(232, 364, { w: 80, h: 100, hose: "left" });
  parts.push(tank.svg);
  const v5 = b.power("5V");
  // P13 칸 G 는 물통 바로 아래라 선이 물통 그림 위를 지나므로 비켜, 물통과 릴레이 사이 틈의 P12 칸 G 로
  const gnd = b.ground(tank.minus, { side: "top", avoid: [...used, v5, "top:P13:S"] });
  wires.push(wire(v5, r.pins.COM, C.red, { via: [{ x: v5.x, y: 336 }, { x: r.pins.COM.x, y: 336 }], style: "orth", ends: ["f", "m"] }));
  wires.push(wire(r.pins.NO, tank.plus, C.red, { via: [{ x: r.pins.NO.x, y: 346 }, { x: tank.plus.x, y: 346 }], style: "orth", ends: ["m", "m"] }));
  wires.push(ffWire(tank.minus, gnd, C.black, [{ x: tank.minus.x, y: 356 }, { x: gnd.x, y: 356 }], "orth"));
  used.push(v5, gnd);

  // OLED: 보드 왼쪽 아래, 핀이 위로. I2C 헤더 안쪽 줄로 — 선은 바깥 줄(UART) 핀 사이 틈으로 (10장 본보기와 같은 길)
  const bus = b.i2c(0);
  const bot = Y + b.bounds.h;
  const o = oled(110, bot + 30, { titleAt: { x: 98, y: bot + 86, anchor: "end" } });
  parts.push(o.svg);
  const lanes = { GND: bot + 4, VCC: bot - 4, SDA: bot - 20, SCL: bot - 12 };
  const oc = { GND: C.black, VCC: C.red, SDA: C.blue, SCL: C.purple };
  for (const k of ["GND", "VCC", "SDA", "SCL"]) {
    const q = bus[k], from = o.pins[k], sx = q.x - 9.9;
    wires.push(ffWire(from, q, oc[k], [{ x: from.x, y: lanes[k] }, { x: sx, y: lanes[k] }, { x: sx, y: q.y }], "orth"));
    used.push(q);
  }

  const rows = [
    { colors: [C.black, C.red], part: "OLED GND · VCC", to: "I2C 헤더 GND · VCC" },
    { colors: [C.blue, C.purple], part: "OLED SDA · SCL", to: "I2C 헤더 D21 · D22" },
    { colors: [C.black, C.red], part: "두 센서 G · V", to: "전원 헤더 GND · 3V (3.3V — 점퍼와 상관없이)" },
    { color: C.green, part: "토양 수분 센서 S", to: "위 줄 P34 칸 S" },
    { color: C.teal, part: "수위 센서 S", to: "위 줄 P35 칸 S" },
    { colors: [C.black, C.red, C.yellow], part: "릴레이 G · V · S", to: "P26 칸 G · V · S (V 는 점퍼 5V)" },
    { color: C.red, part: "릴레이 COM", to: "위 줄 5V 칸 S" },
    { color: C.red, part: "릴레이 NO", to: "펌프 빨강(+)" },
    { color: C.black, part: "펌프 검정(−)", to: `위 줄 ${gnd.label} 핀 (검정 G 는 모두 GND)` },
  ];
  const table = connectionTable(o.pins.GND.y + 112 + 24, "이렇게 꽂아요 — 센서는 전원 헤더 3V, 릴레이 · 펌프는 5V", rows, b.legend);
  return { body: compose(b.draw(used), parts, wires, [table.svg]), height: table.bottom };
}

const T = {
  plus: "스마트 화분 배선도(ESP32 Plus 확장 보드): OLED 화면 GND · VCC · SCL · SDA 는 보드 위쪽 한 줄 GND · 5V · SCL · SDA 에 F-F 듀폰선으로 바로. 릴레이 모듈은 보드 옆: 입력 G · V · S → io26 기둥 G · V · S, 단자 COM → 보드 아래로 돌아 아래 줄 VIN, 단자 NO → 물통 속 미니 워터 펌프 빨강(+). 보드 아래에 토양 수분 센서와 수위 센서: S 는 아래 줄 io34 · io35, V · G 는 맨 아래 + − 줄 띠(아래 줄 3V3 → + 줄, GND → − 줄). 펌프 검정(−) → 물통 바깥으로 돌아 − 줄 끝",
  devkit: "기본 보드(ESP32 DevKit 38핀) 스마트 화분 배선도: 보드 위에 + − 줄 띠 둘을 위아래로 — 위 5V 띠는 VIN → + 줄, 위 줄 GND → − 줄, 아래 3V3 띠는 3V3 → + 줄, − 줄은 5V 띠 − 줄과 점퍼. 릴레이 · 물통은 5V 띠 위, 두 센서는 두 띠 사이. 릴레이 모듈 G · V → 5V 띠 − · + 줄, S → D26, 단자 COM → 5V 띠 + 줄, NO → 물통 속 미니 워터 펌프 빨강(+), 펌프 검정(−) → 5V 띠 − 줄. 수위 센서 S → D35, 토양 수분 센서 S → D34(두 선과 릴레이 S 는 띠의 구멍 없는 칸이나 구멍 사이로 지난다), 두 센서 V · G → 3V3 띠 + · − 줄. OLED 는 보드 아래: GND → 아래 줄 GND, SDA → D21, SCL → D22, VCC → 보드 바깥 길로 5V 띠 + 줄",
  expansion: "확장 보드(ESP32 38핀 확장 보드 + DevKit) 스마트 화분 배선도: 이번 수업은 JUMP 점퍼를 5V 쪽으로 (릴레이가 V 줄 5V 를 써요). 토양 수분 센서와 수위 센서는 보드 위 맨 위에: G · V 는 왼쪽 위 전원 헤더 GND · 3V 에(3V 핀은 점퍼와 상관없이 3.3V), S 는 위 줄 P34 · P35 칸 S 핀에 F-F 듀폰선으로 바로. 릴레이 모듈 입력 G · V · S 는 P26 칸 G · V · S, 단자 COM ← 위 줄 5V 칸 S 핀, 단자 NO → 물통 속 미니 워터 펌프 빨강(+), 펌프 검정(−) → 위 줄 P12 칸 G 핀(검정 G 핀은 모두 GND). OLED 화면 GND · VCC · SDA · SCL 은 I2C 헤더 GND · VCC · D21 · D22",
};

export default {
  "wiring-breadboard.svg": {
    plus: () => { const r = plus(); return svgDoc("wsp", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("wspk", T.devkit, r.body, r.height); },
    expansion: () => { const r = expansion(); return svgDoc("wspx", T.expansion, r.body, r.height); },
  },
};
