// RGB LED 모듈(R G B −)을 다른 부품과 함께 쓰는 챕터(23 · 33 · 37 · 40)의 공통 도우미.
// 5장과 같은 모듈 · 같은 핀(빨강 27 · 초록 25 · 파랑 26)이고, 색마다 저항이 기판에 있어 브레드보드 · 220Ω 이 필요 없다.
// 모듈은 그림 위쪽(대개 브레드보드 오른쪽)에 핀이 아래를 보게 둔다 → 실물 핀 순서가 왼→오 − B G R.
// 보드 핀은 27(R)이 왼쪽이라 색 선은 모듈 아래에서 엇갈린다. 꺾는 높이를 선마다 달리 해(− · B · G · R 순) 따라가기 쉽게 한다.
import { COLORS as C, ffWire, mfWire } from "../common.mjs";
import { RGBMOD, rgbModule } from "../parts.mjs";

export { RGBMOD };

export const RGB_LEGS = [
  { key: "R", gpio: 27, wire: C.red, name: "빨강" },
  { key: "G", gpio: 25, wire: C.green, name: "초록" },
  { key: "B", gpio: 26, wire: C.blue, name: "파랑" },
];

/** 모듈 핀 끝에서 첫 꺾는 높이까지, 꺾는 높이 간격 */
export const RGB_LANE_GAP = 26, RGB_LANE_STEP = 12;
/** 모듈 맨 위(제목 자리 포함)에서 마지막 꺾는 높이까지 */
export const RGB_SPAN = RGBMOD.h + RGB_LANE_GAP + RGB_LANE_STEP * 3;

/**
 * RGB LED 모듈 한 벌: 모듈 그림 + 선 넷(R · G · B 는 F-F, − 는 보드 핀이면 F-F · 브레드보드 구멍이면 M-F).
 *   x, y   모듈 왼쪽 위 (y 위로 제목 「RGB LED 모듈」이 붙는다)
 *   t      { R, G, B } 보드 핀 (b.gpio(27) 등)
 *   gnd    { pin } 보드 GND 핀 또는 { hole } 브레드보드 − 줄 구멍
 *   laneY  − 선이 꺾는 높이(기본: 모듈 핀 끝 아래). 그 아래로 B · G · R 이 RGB_LANE_STEP 씩
 *   gndVia − 선을 직접 그을 길(주면 laneY 무시)
 * 반환 { svg, wires, pins, lanes }
 */
export function rgbModuleSet({ x, y, t, gnd, laneY, gndVia }) {
  const mod = rgbModule(x, y);
  const m = mod.pins;
  const l0 = laneY ?? y + RGBMOD.h + RGB_LANE_GAP;
  const lanes = { "-": l0, B: l0 + RGB_LANE_STEP, G: l0 + RGB_LANE_STEP * 2, R: l0 + RGB_LANE_STEP * 3 };
  const jog = (from, to, ly) => [{ x: from.x, y: ly }, { x: to.x, y: ly }];
  const gTo = gnd.pin ?? gnd.hole;
  const gWire = (gnd.pin ? ffWire : mfWire)(m["-"], gTo, C.black, gndVia ?? jog(m["-"], gTo, lanes["-"]), "orth");
  const wires = [gWire, ...RGB_LEGS.map((l) => ffWire(m[l.key], t[l.key], l.wire, jog(m[l.key], t[l.key], lanes[l.key]), "orth"))];
  return { svg: mod.svg, wires, pins: m, lanes };
}

/** 모듈 왼쪽 x: 세 색 핀(B · G · R) 가운데가 cx 에 오게 */
export const rgbModuleXFor = (cx) => Math.round(cx - (RGBMOD.firstPin + 40));

/** 연결 표 줄: where(pin) 이 보드 핀 이름을 돌려준다. gndTo 는 − 가 꽂히는 곳 글 */
export function rgbModuleRows(t, where, gndTo) {
  return [
    ...RGB_LEGS.map((l) => ({ color: l.wire, part: `모듈 ${l.key} (${l.name})`, to: where(t[l.key]) })),
    { color: C.black, part: "모듈 − (GND)", to: gndTo },
  ];
}

/** 모듈 선의 첫 꺾는 높이: 모듈 핀 끝 아래이면서 floorY(브레드보드 아래 등 선이 지나면 안 되는 곳의 아래) 아래 */
export const rgbLaneY = (modY, floorY = 0) => Math.max(modY + RGBMOD.h + RGB_LANE_GAP, floorY + 12);

/** 보드를 만들되, 보드 윗변(핀 이름 포함)이 모듈 선의 마지막 꺾는 높이보다 아래에 오게 내린다. make(y) → 보드 */
export function placeBoardBelow(make, y0, laneY) {
  const need = laneY + RGB_LANE_STEP * 3 + 12;
  const b0 = make(y0);
  const dy = Math.max(0, need - b0.bounds.y);
  return dy ? make(y0 + dy) : b0;
}
