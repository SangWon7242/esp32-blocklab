// 융합 F22 "자동 블라인드" — 조도 센서 모듈 AO → 34번(DO 비움), 서보 신호 → 4번, 버튼 → 14번(다른 다리 GND, 내부 풀업), 가변저항 가운데 → 35번.
// 조도 모듈 VCC · 가변저항 끝은 3V3(34 · 35번에 3.3V 넘게 들어가지 않게), 서보만 5V.
// 브레드보드(실물 30열)는 보드 위: 버튼 8 · 10번 줄(대각선 다리 8j → 14번, 10a → GND), 가변저항 18 · 19 · 20번 줄(18 → 3V3, 19 → 35번, 20 → GND).
// 조도 센서 모듈은 브레드보드 오른쪽, 핀이 아래로(왼→오 AO DO GND VCC).
// Plus: 서보 플러그는 ANALOG io4 줄(18장과 같은 자리). 3V3 · 아래 GND 는 보드 아래 줄이라 모듈 VCC · GND 와 가변저항 3V3 선은
//   보드 오른쪽 바깥으로 내려가 보드 아래에서 핀으로 들어간다(핀 줄 위를 지나지 않게).
// DevKit: 3V3 는 위 줄 오른쪽이라 가변저항 · 모듈 VCC 는 보드 바로 위 띠에서, 모듈 GND 는 보드 오른쪽 바깥으로 돌아 아래 줄 GND.
//   서보는 보드 아래, M-F 듀폰선으로 D4 · VIN(5V) · 아래 줄 GND.
// 확장 보드: 서보 플러그를 P4 기둥에 바로 꽂으니 V 줄이 5V 여야 한다 → 이번 수업은 점퍼 5V.
//   그래서 조도 모듈 VCC 와 가변저항 끝은 V 줄이 아니라 전원 헤더 3V(점퍼와 상관없이 3.3V). 모듈 AO · GND 는 P34 칸 S · G 에 바로.
// 재생성: node scripts/wiring/build.mjs 49-auto-blind
import { COLORS as C, compose, connectionTable, ffWire, mfWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion, columnServo } from "../boards/expansion.mjs";
import { breadboard, button, potentiometer, ldrModule, servo, servoWithPlug } from "../parts.mjs";
import { columnRun } from "./33-room-climate.mjs";

function draw(board) {
  const bb = breadboard({ x: 8, y: 26 });
  const by = bb.y + bb.h + 48;
  const b = board === "plus" ? makePlus({ x: 100, y: by }) : board === "devkit" ? makeDevkit({ x: 100, y: by }) : makeExpansion({ x: 22, y: by, jumper: "5V" });
  const top = b.bounds.y, bottom = b.bounds.y + b.bounds.h, lane = by - 20;
  const v = b.power("3V3");
  const g = board === "expansion" ? b.ground(bb.hole(10, "j"), { side: "top" }) : b.power("GND");
  const p14 = b.gpio(14), p35 = b.gpio(35), p34 = b.gpio(34);
  const pot = potentiometer(bb.hole(18, "f"), bb.hole(19, "f"), bb.hole(20, "f"), { lift: 34 });
  const btn = button(bb, 8);
  [8, 18, 19, 20].forEach((c) => bb.tint(c, "bottom")); bb.tint(10, "top");
  const mod = ldrModule(548, 140, { side: "bottom", titleAt: { x: 589, y: 118, anchor: "middle" } });
  const m = mod.pins;
  const h18 = bb.hole(18, "j"), h10 = bb.hole(10, "a");

  const wires = [
    mfWire(p14, bb.hole(8, "j"), C.yellow),
    mfWire(g, h10, C.black, [{ x: g.x, y: lane + 8 }, { x: 18, y: lane + 8 }, { x: 18, y: h10.y - 14 }, { x: h10.x, y: h10.y - 14 }], "orth"),
    mfWire(p35, bb.hole(19, "j"), C.green),
    mfWire(g, bb.hole(20, "j"), C.black),
  ];
  const used = [v, g, p14, p35, p34];
  let s, servoBottom = bottom;

  if (board === "plus") {
    // 3V3(아래 줄) ← 가변저항: 보드 오른쪽 바깥 → 보드 아래 → 3V3 (바깥 길)
    const gb = b.power("GND", 1), R = 634;
    wires.push(mfWire(v, h18, C.pink, [{ x: v.x, y: bottom + 34 }, { x: R, y: bottom + 34 }, { x: R, y: lane + 10 }, { x: h18.x, y: lane + 10 }], "orth"));
    wires.push(ffWire(m.AO, p34, C.blue, [{ x: m.AO.x, y: by - 32 }, { x: p34.x, y: by - 32 }], "orth"));
    // 모듈 VCC · GND: 오른쪽 바깥으로 내려가 보드 아래에서 3V3 · 아래 GND 로 (안쪽 길)
    wires.push(ffWire(m.VCC, v, C.pink, [{ x: m.VCC.x, y: bottom + 22 }, { x: v.x, y: bottom + 22 }], "orth"));
    wires.push(ffWire(m.GND, gb, C.black, [{ x: m.GND.x, y: bottom + 10 }, { x: gb.x, y: bottom + 10 }], "orth"));
    const sv = b.triple(4);
    s = servo(14, sv.G.y - 22, [sv.G, sv.V, sv.S]);
    used.push(gb, sv.G, sv.V, sv.S);
    servoBottom = bottom + 34;
  } else if (board === "devkit") {
    // 3V3 는 위 줄 오른쪽: 보드 바로 위 띠에서 가변저항 · 모듈 VCC 로
    wires.push(mfWire(v, h18, C.pink, [{ x: v.x, y: top - 12 }, { x: h18.x, y: top - 12 }], "orth"));
    wires.push(ffWire(m.AO, p34, C.blue, [{ x: m.AO.x, y: by - 32 }, { x: p34.x, y: by - 32 }], "orth"));
    wires.push(ffWire(m.VCC, v, C.pink, [{ x: m.VCC.x, y: top - 4 }, { x: v.x, y: top - 4 }], "orth"));
    // 모듈 GND: 보드 오른쪽 바깥으로 돌아 아래 줄 GND
    const gb = b.power("GND", 1), R = 612, below = bottom + 14;
    wires.push(ffWire(m.GND, gb, C.black, [{ x: m.GND.x, y: by - 44 }, { x: R, y: by - 44 }, { x: R, y: below }, { x: gb.x, y: below }], "orth"));
    // 서보: 보드 아래, 플러그에 M-F 듀폰선
    const p4 = b.gpio(4), v5 = b.power("5V");
    s = servoWithPlug(360, bottom + 45, { plugSide: "left", order: ["S", "V", "G"] });
    wires.push(mfWire(p4, s.pins.S, C.orange), mfWire(gb, s.pins.G, C.brown), mfWire(v5, s.pins.V, C.red, [{ x: 50, y: v5.y }, { x: 50, y: bottom + 25 }, { x: s.pins.V.x, y: bottom + 25 }], "orth"));
    used.push(gb, p4, v5);
    servoBottom = bottom + 110;
  } else {
    // 전원 헤더 3V: 헤더 왼쪽으로 돌아 가변저항 18번 줄, 모듈 VCC 는 보드 위 가장자리 띠로 와서 둘째 3V 핀으로
    const v1 = b.power("3V3", 1);
    wires.push(mfWire(v, h18, C.pink, [{ x: 42, y: v.y }, { x: 42, y: lane }, { x: h18.x, y: lane }], "orth"));
    wires.push(ffWire(m.VCC, v1, C.pink, [{ x: m.VCC.x, y: top - 6 }, { x: 30, y: top - 6 }, { x: 30, y: v1.y + 14 }, { x: v1.x, y: v1.y + 14 }], "orth"));
    // 모듈 AO · GND → P34 칸 S · G (모듈 핀 차례와 같게)
    const t34 = b.triple(34);
    wires.push(columnRun(t34, { S: m.AO, G: m.GND }, { keys: ["S", "G"], turnY: { S: top - 30, G: top - 20 }, dx: { S: -7, G: 7 }, colors: { S: C.blue, G: C.black } }));
    const sv = b.triple(4);
    s = columnServo(sv, { gap: 70 });
    used.push(v1, t34.S, t34.G, sv.G, sv.V, sv.S);
    servoBottom = bottom + 66;
  }

  const rows = [
    { color: C.blue, part: "조도 모듈 AO", to: board === "expansion" ? "P34 칸 S (DO 는 비워 둬요)" : "34번 신호 핀 (DO 는 비워 둬요)" },
    board === "expansion"
      ? { colors: [C.pink, C.black], part: "조도 모듈 VCC · GND", to: "전원 헤더 3V · P34 칸 G (V 줄은 5V 라 쓰지 않아요)" }
      : { colors: [C.pink, C.black], part: "조도 모듈 VCC · GND", to: board === "plus" ? "아래 줄 3V3 · GND (5V 말고 3V3)" : "3V3 · 아래 줄 GND (5V 말고 3V3)" },
    { colors: [C.brown, C.red, C.orange], part: "서보 갈색 · 빨강 · 주황", to: board === "devkit" ? "아래 줄 GND · 5V · D4" : board === "plus" ? "ANALOG io4 줄 G · V · S" : "P4 칸 G · V(5V) · S" },
    { colors: [C.yellow, C.black], part: "버튼 대각선 다리", to: "8번 줄 j → 14번, 10번 줄 a → GND" },
    { colors: [C.pink, C.green, C.black], part: "가변저항 세 다리", to: board === "expansion" ? "18번 줄 → 전원 헤더 3V, 19번 줄 → P35 칸 S, 20번 줄 → G 핀" : "18번 줄 → 3V3, 19번 줄 → 35번, 20번 줄 → GND" },
  ];
  const table = connectionTable(servoBottom + 24, "연결 표 — USB 를 빼고 꽂아요", rows, board === "expansion" ? b.legend : board);
  return svgDoc(`ab49-${board}`, T[board], compose(b.draw(used), [bb.svg, pot.svg, btn.svg, mod.svg, s.svg], wires, [table.svg]), table.bottom);
}

const T = {
  plus: "자동 블라인드 배선도(ESP32 Plus 확장 보드): 조도 센서 모듈 AO → io34, VCC → 아래 줄 3V3, GND → 아래 줄 GND (보드 오른쪽 바깥으로 돌아 아래에서). 서보 플러그는 ANALOG io4 줄에 갈색 G, 빨강 V, 주황 S 가 맞도록. 버튼은 브레드보드 8 · 10번 줄, io14 → 8번 줄, 10번 줄 → GND. 가변저항 18번 줄 → 3V3, 19번 줄(가운데) → io35, 20번 줄 → GND",
  devkit: "기본 보드(ESP32 DevKit 38핀) 자동 블라인드 배선도: 조도 센서 모듈 AO → D34, VCC → 3V3, GND → 보드 오른쪽으로 돌아 아래 줄 GND. 서보 주황 → D4, 빨강 → 5V, 갈색 → 아래 줄 GND. 버튼은 브레드보드 8 · 10번 줄, D14 → 8번 줄, 10번 줄 → GND. 가변저항 18번 줄 → 3V3, 19번 줄(가운데) → D35, 20번 줄 → GND",
  expansion: "확장 보드(ESP32 38핀 확장 보드 + DevKit) 자동 블라인드 배선도: 이번 수업은 JUMP 점퍼를 5V 쪽으로. 서보 플러그는 P4 칸 G · V · S 에 그대로. 조도 센서 모듈 AO → P34 칸 S, GND → P34 칸 G, VCC → 전원 헤더 3V. 버튼 → P14 칸 S, 가변저항 가운데 → P35 칸 S, 끝 다리는 전원 헤더 3V 와 G 핀(V 줄은 5V 라 쓰지 않는다)",
};
export default { "wiring-breadboard.svg": { plus: () => draw("plus"), devkit: () => draw("devkit"), expansion: () => draw("expansion") } };
