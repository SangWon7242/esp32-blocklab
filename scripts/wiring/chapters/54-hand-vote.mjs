// 피지컬 AI P4 "손 들기 투표" — 숫자 화면 TM1637 하나(CLK 18 · DIO 19 · VCC 3.3V · GND). 6장과 같은 모듈 · 같은 핀이고,
// 버튼 · 부저 · 브레드보드는 없다. 숫자 화면은 핀이 오른쪽으로 누운 모듈이라 F-F 듀폰선을 핀 끝에 옆에서 씌워(ffSideWire) 보드에 바로 잇는다.
// Plus: 숫자 화면은 보드 아래 왼쪽. VCC · GND 는 아래 줄 3V3 · GND 로 짧게, CLK · DIO 는 보드 왼쪽을 돌아 위 줄 io18 · io19 로 (6장과 같은 길).
// DevKit: 숫자 화면은 보드 아래. CLK · DIO · GND 는 아래 줄 D18 · D19 · GND 로 곧게, VCC 는 보드 오른쪽을 돌아 위 줄 3V3 으로.
// 확장 보드(점퍼 3.3V, V 줄 = 3.3V): 숫자 화면은 보드 아래. CLK → P18 칸 S, DIO → P19 칸 S, VCC → P19 칸 V, GND → P21 칸 G.
import { COLORS as C, compose, connectionTable, ffSideWire, svgDoc } from "../common.mjs";
import { makePlus } from "../boards/plus.mjs";
import { makeDevkit } from "../boards/devkit.mjs";
import { makeExpansion } from "../boards/expansion.mjs";
import { tm1637 } from "../parts.mjs";

const TM = { CLK: C.blue, DIO: C.purple, VCC: C.red, GND: C.black };
const TITLE = "이렇게 꽂아요 — 숫자 화면을 F-F 선 네 가닥으로 보드에 바로";

function plus() {
  const b = makePlus({ x: 110, y: 40 });
  const boardBottom = b.bounds.y + 275;
  const t = tm1637(0, b.bounds.y + 330, { titleAt: { x: 115, y: b.bounds.y + 330 + 132 + 18 } });
  const q = { CLK: b.gpio(18), DIO: b.gpio(19), VCC: b.power("3V3"), GND: b.power("GND", 1) };
  const P = t.pins;
  const wires = [];
  const yG = boardBottom + 8, yV = boardBottom + 16;
  wires.push(ffSideWire(P.VCC, q.VCC, TM.VCC, [{ x: P.VCC.x + 37, y: P.VCC.y }, { x: P.VCC.x + 37, y: yV }, { x: q.VCC.x, y: yV }]));
  wires.push(ffSideWire(P.GND, q.GND, TM.GND, [{ x: P.GND.x + 46, y: P.GND.y }, { x: P.GND.x + 46, y: yG }, { x: q.GND.x, y: yG }]));
  // CLK · DIO: 보드 아래 길에서 왼쪽으로 → 보드 왼쪽을 따라 올라가 → 보드 위 길에서 위 줄 io18 · io19 로
  const yD = boardBottom + 24, yC = boardBottom + 32;
  const xD = 26, xC = 16;
  const topC = b.bounds.y - 22, topD = b.bounds.y - 13;
  wires.push(ffSideWire(P.CLK, q.CLK, TM.CLK, [{ x: P.CLK.x + 19, y: P.CLK.y }, { x: P.CLK.x + 19, y: yC }, { x: xC, y: yC }, { x: xC, y: topC }, { x: q.CLK.x, y: topC }]));
  wires.push(ffSideWire(P.DIO, q.DIO, TM.DIO, [{ x: P.DIO.x + 28, y: P.DIO.y }, { x: P.DIO.x + 28, y: yD }, { x: xD, y: yD }, { x: xD, y: topD }, { x: q.DIO.x, y: topD }]));
  const used = [q.CLK, q.DIO, q.VCC, q.GND];
  const rows = [
    { colors: [TM.CLK, TM.DIO], part: "숫자 화면 CLK · DIO", to: "io18 · io19 (위 줄, 보드 왼쪽을 돌아서)" },
    { colors: [TM.VCC, TM.GND], part: "숫자 화면 VCC · GND", to: "3V3 · GND (아래 줄)" },
  ];
  const table = connectionTable(t.pins.GND.y + 80, TITLE, rows, "plus");
  return { body: compose(b.draw(used), [t.svg], wires, [table.svg]), height: table.bottom };
}

function devkit() {
  const b = makeDevkit({ x: 95, y: 40 });
  const bot = b.bounds.y + b.bounds.h;
  const t = tm1637(40, bot + 40);
  const q = { CLK: b.gpio(18), DIO: b.gpio(19), VCC: b.power("3V3"), GND: b.power("GND", 1) };
  const P = t.pins;
  const wires = [];
  for (const k of ["CLK", "DIO", "GND"]) wires.push(ffSideWire(P[k], q[k], TM[k], [{ x: q[k].x, y: P[k].y }]));
  const right = b.bounds.x + b.bounds.w + 30, lane = b.bounds.y - 12;
  wires.push(ffSideWire(P.VCC, q.VCC, TM.VCC, [{ x: right, y: P.VCC.y }, { x: right, y: lane }, { x: q.VCC.x, y: lane }]));
  const used = [q.CLK, q.DIO, q.VCC, q.GND];
  const rows = [
    { colors: [TM.CLK, TM.DIO], part: "숫자 화면 CLK · DIO", to: "D18 · D19 (아래 줄)" },
    { color: TM.GND, part: "숫자 화면 GND", to: "GND (아래 줄, D19 옆)" },
    { color: TM.VCC, part: "숫자 화면 VCC", to: "3V3 (위 줄 오른쪽 끝, 보드 오른쪽을 돌아서)" },
  ];
  const table = connectionTable(t.pins.GND.y + 80, TITLE, rows, "devkit");
  return { body: compose(b.draw(used), [t.svg], wires, [table.svg]), height: table.bottom };
}

function expansion() {
  const b = makeExpansion({ x: 22, y: 40, jumper: "3V3" });
  const top = b.bounds.y;
  const bot = top + b.bounds.h;
  const t = tm1637(139, bot + 44);
  const s18 = b.triple(18), s19 = b.triple(19), s21 = b.triple(21);
  const q = { CLK: s18.S, DIO: s19.S, VCC: s19.V, GND: s21.G };
  const P = t.pins;
  const seamV = (s19.S.x + s21.S.x) / 2, seamG = s21.S.x + (s21.S.x - s19.S.x) / 2;
  const wires = [
    ffSideWire(P.CLK, q.CLK, TM.CLK, [{ x: q.CLK.x, y: P.CLK.y }]),
    ffSideWire(P.DIO, q.DIO, TM.DIO, [{ x: q.DIO.x, y: P.DIO.y }]),
    ffSideWire(P.VCC, q.VCC, TM.VCC, [{ x: seamV, y: P.VCC.y }, { x: seamV, y: q.VCC.y }]),
    ffSideWire(P.GND, q.GND, TM.GND, [{ x: seamG, y: P.GND.y }, { x: seamG, y: q.GND.y }]),
  ];
  const used = [q.CLK, q.DIO, q.VCC, q.GND];
  const rows = [
    { colors: [TM.CLK, TM.DIO], part: "숫자 화면 CLK · DIO", to: "아래 줄 P18 칸 S · P19 칸 S" },
    { color: TM.VCC, part: "숫자 화면 VCC", to: "P19 칸 V (점퍼 3.3V 쪽이라 V 줄 = 3.3V)" },
    { color: TM.GND, part: "숫자 화면 GND", to: "P21 칸 G (검정 G 는 모두 GND)" },
  ];
  const table = connectionTable(t.pins.GND.y + 80, TITLE, rows, b.legend);
  return { body: compose(b.draw(used, { note: "left" }), [t.svg], wires, [table.svg]), height: table.bottom };
}

const T = {
  plus: "손 들기 투표 배선도(ESP32 Plus 확장 보드): 6장과 같은 숫자 화면(TM1637)이 보드 아래 왼쪽에, 핀이 오른쪽으로 누워 있어요. F-F 듀폰선으로 VCC → 아래 줄 3V3, GND → 아래 줄 GND, CLK → 위 줄 io18, DIO → 위 줄 io19 (CLK · DIO 선은 보드 왼쪽을 돌아 올라가요)",
  devkit: "기본 보드(ESP32 DevKit 38핀) 손 들기 투표 배선도: 6장과 같은 숫자 화면(TM1637)이 보드 아래에, 핀이 오른쪽으로 누워 있어요. F-F 듀폰선으로 CLK → 아래 줄 D18, DIO → D19, GND → 아래 줄 GND(D19 옆), VCC → 위 줄 오른쪽 끝 3V3 (보드 오른쪽을 돌아서)",
  expansion: "확장 보드(ESP32 38핀 확장 보드 + DevKit) 손 들기 투표 배선도: JUMP 점퍼는 평소 자리(3.3V 쪽)라 V 줄이 3.3V. 6장과 같은 숫자 화면(TM1637)이 보드 아래에, 핀이 오른쪽으로 누워 있어요. F-F 듀폰선으로 CLK → 아래 줄 P18 칸 S, DIO → P19 칸 S, VCC → P19 칸 V, GND → P21 칸 G",
};

export default {
  "wiring-display.svg": {
    plus: () => { const r = plus(); return svgDoc("whv", T.plus, r.body, r.height); },
    devkit: () => { const r = devkit(); return svgDoc("whvk", T.devkit, r.body, r.height); },
    expansion: () => { const r = expansion(); return svgDoc("whvx", T.expansion, r.body, r.height); },
  },
};
