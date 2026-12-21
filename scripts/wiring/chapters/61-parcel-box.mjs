// 융합 F24 "택배함 알리미" — 적외선 장애물 감지 센서 DO → 17번(택배가 있으면 0), SG90 서보 신호 → 4번(뚜껑 잠금쇠),
// RGB LED 모듈 R · G · B → 27 · 25 · 26 (− 는 GND, 저항은 모듈 기판에). 브레드보드는 쓰지 않는다 — 모두 F-F 선(서보는 플러그)으로 보드에 바로.
// RGB LED 모듈은 세 보드 모두 보드 위쪽에 핀이 아래로(5장 · rgb-module-kit.mjs 와 같은 꼴, 왼→오 − B G R).
// Plus: 센서는 보드 오른쪽, 핀이 위로(왼→오 VCC GND DO). 기둥 아래 빈 띠(b.lane)를 지나 io17 기둥 S · V · G 로 (kit-demo.mjs 와 같은 길).
//       서보 플러그는 ANALOG io4 줄(18장과 같은 자리).
// DevKit: 센서는 보드 위 오른쪽(RGB 모듈 오른쪽), 핀이 위로. VCC 는 센서 왼쪽으로 돌아 3V3(위 줄 오른쪽 끝),
//       GND · DO 는 센서 오른쪽으로 돌아 보드 아래에서 아래 줄 오른쪽 끝 GND · TX2(17).
//       서보는 보드 아래, M-F 듀폰선으로 D4 · VIN(5V) · 아래 줄 가운데 GND (DO 선이 서보 갈색선 위를 한 번 건넌다).
// 확장 보드: 서보 플러그를 P4 기둥에 바로 꽂으니 V 줄이 5V 여야 한다 → 이번 수업은 점퍼 5V (18 · 49장과 같음).
//       그래서 센서 VCC 는 V 줄이 아니라 전원 헤더 3V(점퍼와 상관없이 3.3V — 17번 핀에 5V 가 들어가지 않게).
//       센서는 보드 아래 서보 오른쪽, 핀이 위로. DO → P17 칸 S, GND → P17 칸 G (칸 사이 틈으로), VCC → 그림 왼쪽 바깥으로 돌아 보드 위에서 전원 헤더 3V.
// 재생성: node scripts/wiring/build.mjs 61-parcel-box
import { COLORS as C, compose, connectionTable, ffWire, mfWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { columnServo, makeExpansion } from "../boards/expansion.mjs";
import { irObstacle, IROBS, RGBMOD, rgbModule, servo, servoWithPlug } from "../parts.mjs";

const LEGS = [
  { key: "R", gpio: 27, wire: C.red, name: "빨강" },
  { key: "G", gpio: 25, wire: C.green, name: "초록" },
  { key: "B", gpio: 26, wire: C.blue, name: "파랑" },
];

const MOD_Y = 34;
const LANE0 = MOD_Y + RGBMOD.h + 12 + 14, STEP = 13;

/** RGB LED 모듈: 세 색 핀 가운데가 보드 세 핀 가운데 위. − 는 gnd 로 (맨 위 꺾는 높이) */
function rgbSet(t, gnd) {
  const xs = [t.R.x, t.G.x, t.B.x];
  const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
  const mod = rgbModule(Math.round(mid - (RGBMOD.firstPin + 40)), MOD_Y);
  const m = mod.pins;
  const lane = { "-": LANE0, B: LANE0 + STEP, G: LANE0 + STEP * 2, R: LANE0 + STEP * 3 };
  const jog = (from, to, color, y) => ffWire(from, to, color, [{ x: from.x, y }, { x: to.x, y }], "orth");
  const wires = [jog(m["-"], gnd, C.black, lane["-"]), ...LEGS.map((l) => jog(m[l.key], t[l.key], l.wire, lane[l.key]))];
  return { svg: mod.svg, wires, m };
}

const rgbRows = (t, where, gndTo) => [
  ...LEGS.map((l) => ({ color: l.wire, part: `모듈 ${l.key} (${l.name})`, to: where(t[l.key]) })),
  { color: C.black, part: "RGB 모듈 − (GND)", to: gndTo },
];

/* ───── ESP32 Plus ───── */
function plus() {
  const b = makePlus({ x: 100, y: LANE0 + STEP * 4 + 8 });
  const t = { R: b.triple(27).S, G: b.triple(25).S, B: b.triple(26).S };
  const gnd = b.power("GND");
  const rgb = rgbSet(t, gnd);
  const used = [t.R, t.G, t.B, gnd];

  // 장애물 감지 센서: 보드 오른쪽, 핀이 위로. 기둥 아래 빈 띠를 지나 io17 기둥으로 (kit-demo 와 같은 길)
  const o = b.triple(17);
  const lane = (k) => b.lane.top + 4 + k * 6;
  const ox = 544, oy = lane(2) + 26;
  const m = irObstacle(ox, oy, { side: "top", titleAt: { x: ox + 32, y: oy + IROBS.h + 18, anchor: "middle" } });
  const run = (p, pin, color, dx, k) => ffWire(p, pin, color, [{ x: p.x, y: lane(k) }, { x: o.S.x + dx, y: lane(k) }, { x: o.S.x + dx, y: pin.y + 4 }], "orth");
  const wires = [...rgb.wires, run(m.pins.VCC, o.V, C.pink, -6, 2), run(m.pins.GND, o.G, C.black, 0, 1), run(m.pins.DO, o.S, C.yellow, 6, 0)];
  used.push(o.S, o.V, o.G);

  // 서보: 플러그를 ANALOG io4 줄에 그대로
  const sv = b.triple(4);
  const s = servo(14, sv.S.y - 22, [sv.G, sv.V, sv.S]);
  used.push(sv.G, sv.V, sv.S);

  const rows = [
    { colors: [C.yellow, C.pink, C.black], part: "장애물 감지 센서 DO · VCC · GND", to: "io17 기둥 S · V · G" },
    { colors: [C.brown, C.red, C.orange], part: "서보 갈색 · 빨강 · 주황", to: "ANALOG io4 줄 G · V · S" },
    ...rgbRows(t, (p) => `${p.label.replace(/ S$/, "")} 기둥 S 핀`, "위 줄 GND"),
  ];
  const bottom = Math.max(b.bounds.y + b.bounds.h, oy + IROBS.h + 26);
  const table = connectionTable(bottom + 16, "이렇게 꽂아요 — 브레드보드 없이 모두 보드에 바로", rows, b.legend);
  return svgDoc("pb61", T.plus, compose(b.draw(used), [rgb.svg, m.svg, s.svg], wires, [table.svg]), table.bottom);
}

/* ───── 기본 보드 (DevKit 38핀) ───── */
function devkit() {
  const b = makeDevkit({ x: 110, y: LANE0 + STEP * 4 + 14 });
  const t = { R: b.gpio(27), G: b.gpio(25), B: b.gpio(26) };
  const gTop = b.power("GND");
  const rgb = rgbSet(t, gTop);
  const used = [t.R, t.G, t.B, gTop];
  const top = b.bounds.y, bottom = b.bounds.y + b.bounds.h;

  // 장애물 감지 센서: 보드 위 오른쪽, 핀이 위로 (왼→오 VCC GND DO)
  const ox = 470, oy = 80;
  const m = irObstacle(ox, oy, { side: "top", titleAt: { x: ox, y: oy + IROBS.h + 16, anchor: "start" } });
  const v33 = b.power("3V3"), tx2 = b.gpio(17), g2 = b.power("GND2");
  const R1 = 616, R2 = 628, up = oy - 10;
  const wires = [...rgb.wires];
  // VCC: 위로 나가 센서 왼쪽으로 돌아 3V3
  wires.push(ffWire(m.pins.VCC, v33, C.pink, [{ x: m.pins.VCC.x, y: up }, { x: ox - 12, y: up }, { x: ox - 12, y: top - 10 }, { x: v33.x, y: top - 10 }], "orth"));
  // GND · DO: 위로 나가 센서 오른쪽으로 돌아 보드 아래에서 GND(아래 줄 오른쪽 끝) · TX2(17)
  const under = (k) => bottom + 10 + 10 * k;
  wires.push(ffWire(m.pins.GND, g2, C.black, [{ x: m.pins.GND.x, y: up - 8 }, { x: R1, y: up - 8 }, { x: R1, y: under(0) }, { x: g2.x, y: under(0) }], "orth"));
  wires.push(ffWire(m.pins.DO, tx2, C.yellow, [{ x: m.pins.DO.x, y: up - 16 }, { x: R2, y: up - 16 }, { x: R2, y: under(1) }, { x: tx2.x, y: under(1) }], "orth"));
  used.push(v33, tx2, g2);

  // 서보: 보드 아래, 플러그에 M-F 듀폰선 (주황 → D4, 빨강 → VIN(5V), 갈색 → 아래 줄 가운데 GND)
  const p4 = b.gpio(4), v5 = b.power("5V"), gb = b.power("GND", 1);
  const s = servoWithPlug(360, bottom + 56, { plugSide: "left", order: ["S", "V", "G"] });
  wires.push(mfWire(p4, s.pins.S, C.orange), mfWire(gb, s.pins.G, C.brown));
  wires.push(mfWire(v5, s.pins.V, C.red, [{ x: 50, y: v5.y }, { x: 50, y: bottom + 36 }, { x: s.pins.V.x, y: bottom + 36 }], "orth"));
  used.push(p4, v5, gb);

  const rows = [
    { colors: [C.yellow, C.black], part: "장애물 감지 센서 DO · GND", to: "TX2(17) · 아래 줄 오른쪽 끝 GND (보드 오른쪽 바깥으로 돌아)" },
    { color: C.pink, part: "장애물 감지 센서 VCC", to: "3V3 (위 줄 오른쪽 끝)" },
    { colors: [C.brown, C.red, C.orange], part: "서보 갈색 · 빨강 · 주황", to: "아래 줄 가운데 GND · VIN(5V) · D4" },
    ...rgbRows(t, (p) => p.label, "위 줄 GND"),
  ];
  const table = connectionTable(bottom + 130, "이렇게 꽂아요 — 브레드보드 없이 모두 보드에 바로", rows, "devkit");
  return svgDoc("pb61k", T.devkit, compose(b.draw(used), [rgb.svg, m.svg, s.svg], wires, [table.svg]), table.bottom);
}

/* ───── 확장 보드 (점퍼 5V) ───── */
function expansion() {
  const bx = 26;
  const b = makeExpansion({ x: bx, y: LANE0 + STEP * 4 + 8, jumper: "5V" });
  const t = { R: b.gpio(27), G: b.gpio(25), B: b.gpio(26) };
  const used = [t.R, t.G, t.B];
  const tmpMod = (Math.min(t.R.x, t.G.x, t.B.x) + Math.max(t.R.x, t.G.x, t.B.x)) / 2 - (RGBMOD.firstPin + 40);
  const gnd = b.ground({ x: tmpMod - 20, y: t.R.y }, { side: "top", avoid: used });
  const rgb = rgbSet(t, gnd);
  used.push(gnd);
  const top = b.bounds.y, edge = b.bounds.y + 314;

  // 서보: 플러그째 아래 줄 P4 칸
  const sv = b.triple(4);
  const s = columnServo(sv, { gap: 70 });
  used.push(sv.G, sv.V, sv.S);

  // 장애물 감지 센서: 보드 아래 서보 오른쪽, 핀이 위로 (왼→오 VCC GND DO)
  const o = b.triple(17);
  const ox = o.S.x + 40, oy = edge + 104;
  const m = irObstacle(ox, oy, { side: "top", titleAt: { x: ox + 76, y: oy + 70, anchor: "start" } });
  const half = 9.9;
  const v3 = b.power("3V3", 0);
  const wires = [...rgb.wires];
  // DO → P17 칸 S: 위로 올라가 칸 아래에서 S 로
  wires.push(ffWire(m.pins.DO, o.S, C.yellow, [{ x: m.pins.DO.x, y: edge + 30 }, { x: o.S.x, y: edge + 30 }], "orth"));
  // GND → P17 칸 G: P17 · P5 칸 사이 틈으로 올라가 옆에서 G
  wires.push(ffWire(m.pins.GND, o.G, C.black, [{ x: m.pins.GND.x, y: edge + 44 }, { x: o.S.x + half, y: edge + 44 }, { x: o.S.x + half, y: o.G.y }], "orth"));
  // VCC → 전원 헤더 3V: 서보 아래를 지나 그림 왼쪽 바깥으로 돌아 보드 위에서 내려온다
  const L = 5, low = oy - 10;
  wires.push(ffWire(m.pins.VCC, v3, C.pink, [{ x: m.pins.VCC.x, y: low }, { x: L, y: low }, { x: L, y: v3.y + 14 }, { x: v3.x, y: v3.y + 14 }], "orth"));
  used.push(o.S, o.G, v3);

  const rows = [
    { colors: [C.yellow, C.black], part: "장애물 감지 센서 DO · GND", to: "아래 줄 P17 칸 S · G" },
    { color: C.pink, part: "장애물 감지 센서 VCC", to: "전원 헤더 3V (V 줄은 5V 라 쓰지 않아요)" },
    { colors: [C.brown, C.red, C.orange], part: "서보 플러그", to: "아래 줄 P4 칸 G · V(5V) · S" },
    ...rgbRows(t, (p) => `위 줄 ${p.label} 칸 S 핀`, `위 줄 ${gnd.label} 핀 (검정 G 는 모두 GND)`),
  ];
  const table = connectionTable(oy + IROBS.h + 24, "이렇게 꽂아요 — 브레드보드 없이 모두 보드에 바로 (점퍼 5V)", rows, b.legend);
  const body = compose(b.draw(used, { note: "left" }), [rgb.svg, s.svg, m.svg], wires, [table.svg]);
  return svgDoc("pb61x", T.expansion, body, table.bottom);
}

const T = {
  plus: "택배함 알리미 배선도(ESP32 Plus 확장 보드): 장애물 감지 센서 DO · VCC · GND → io17 기둥 S · V · G. 서보 플러그는 ANALOG io4 줄에 갈색 G, 빨강 V, 주황 S 가 맞도록. RGB LED 모듈 R → io27 기둥 S, G → io25 기둥 S, B → io26 기둥 S, − → 위 줄 GND. 브레드보드 없이 모두 F-F 선으로 보드에 바로",
  devkit: "기본 보드(ESP32 DevKit 38핀) 택배함 알리미 배선도: 장애물 감지 센서 DO → TX2(17), GND → 아래 줄 오른쪽 끝 GND, VCC → 3V3. 서보 주황 → D4, 빨강 → VIN(5V), 갈색 → 아래 줄 가운데 GND. RGB LED 모듈 R → D27, G → D25, B → D26, − → 위 줄 GND",
  expansion: "확장 보드(ESP32 38핀 확장 보드 + DevKit) 택배함 알리미 배선도: 이번 수업은 JUMP 점퍼를 5V 쪽으로. 서보 플러그는 아래 줄 P4 칸 G · V · S 에 그대로. 장애물 감지 센서 DO → P17 칸 S, GND → P17 칸 G, VCC → 전원 헤더 3V(V 줄은 5V 라 쓰지 않는다). RGB LED 모듈 R → P27 칸 S, G → P25 칸 S, B → P26 칸 S, − → 위 줄 G 핀",
};

export default { "wiring-parcel.svg": { plus, devkit, expansion } };
