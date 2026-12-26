import { useEffect, useMemo } from "react";
import { Label, PAL } from "../../kit";
import { bakedMaterial, Builder } from "./build";
import { GATE, LANE, LOT, ROAD, SHADE_R, STOP_FRONT, SUN } from "./logic";

/*
 * 동네: 큰길 · 보도 · 아파트 단지 · 주차장 · 이웃집 · 가로수. 움직이지 않는 것은 세 덩어리로 굽는다.
 *   바닥 덩어리 — 길 · 선 · 보도 (그림자를 받기만 한다)
 *   세운 덩어리 — 담 · 집 · 나무 · 경비실 · 차단기 몸통 (그림자를 드리운다)
 *   먼 덩어리 — 그림자가 덮는 곳 밖에 있는 집 · 나무 · 가로등 · 먼 산 (그림자를 드리우지 않는다. 그림자를 그릴 때 건너뛴다)
 */

const INK = "#2f3742", CONCRETE = "#cfc9bd", LOT_ASPHALT = "#69717d", HEDGE = "#5da557", HEDGE2 = "#6fba63";
const LEAF = "#5fae5a", LEAF2 = "#74bf63", PINE = "#3f8f5b", PINE2 = "#357a4e", WINDOW = "#86bfdc", WINDOW_DARK = "#5f9cc0";

/** 경비실 자리 (가운데 x · z) — 장면의 버튼 · 화면이 여기에 붙는다 */
export const BOOTH = { x: -292, z: 132, w: 170, d: 196, h: 232, floor: 14 } as const;
/** 섬(보도 턱) 윗면 높이 */
export const ISLAND = 14;

function ground(): Builder {
  const b = new Builder();
  const yRoad = 0.5, yLine = 1.3;
  // 큰길 · 진입로 · 주차장
  b.flat([ROAD.half * 2, ROAD.z1 - ROAD.z0], [0, yRoad, (ROAD.z0 + ROAD.z1) / 2], PAL.asphalt);
  b.flat([LANE.half * 2, LANE.walk0 - LANE.lotZ], [0, yRoad, (LANE.walk0 + LANE.lotZ) / 2], PAL.asphalt);
  b.flat([420, ROAD.z0 - LANE.walk0 + 2], [0, yRoad, (ROAD.z0 + LANE.walk0) / 2], PAL.asphalt);
  b.flat([LOT.x * 2, LOT.z1 - LOT.z0], [0, yRoad, (LOT.z0 + LOT.z1) / 2], LOT_ASPHALT);
  // 보도 (단지 쪽은 진입로에서 끊긴다)
  for (const sx of [-1, 1]) {
    const w = ROAD.half - 210, cx = sx * (210 + w / 2);
    b.box([w, 12, 120], [cx, 6, 530], PAL.path);
    b.box([w, 13, 12], [cx, 6.5, ROAD.z0 - 5], PAL.curb);
  }
  b.box([ROAD.half * 2, 12, 120], [0, 6, ROAD.z1 + 60], PAL.path);
  b.box([ROAD.half * 2, 13, 12], [0, 6.5, ROAD.z1 + 5], PAL.curb);
  // 보도 줄눈
  for (let x = -ROAD.half + 150; x < ROAD.half; x += 300) {
    if (Math.abs(x) > 230) b.flat([4, 100], [x, 12.3, 524], "#d6cab1");
    b.flat([4, 100], [x + 150, 12.3, ROAD.z1 + 66], "#d6cab1");
  }
  // 차선: 가운데 노란 점선 · 가장자리 흰 선 (진입로 앞은 비운다)
  for (let x = -ROAD.half + 150; x < ROAD.half; x += 520) b.flat([300, 14], [x, yLine, ROAD.mid], "#f2c94c");
  for (const sx of [-1, 1]) b.flat([ROAD.half - 230, 10], [sx * (230 + (ROAD.half - 230) / 2), yLine, ROAD.z0 + 16], PAL.line);
  b.flat([ROAD.half * 2, 10], [0, yLine, ROAD.z1 - 16], PAL.line);
  // 횡단보도
  for (const cx of [-760]) {
    for (let z = ROAD.z0 + 44; z < ROAD.z1 - 30; z += 84) b.flat([280, 44], [cx, yLine, z], PAL.line);
    b.flat([26, 290], [cx + 215, yLine, ROAD.far], PAL.line);
    b.flat([26, 290], [cx - 215, yLine, ROAD.near], PAL.line);
  }
  // 진입로: 정지선 · 들어가는 화살표
  b.flat([LANE.half * 2 - 12, 20], [0, yLine, STOP_FRONT + 14], PAL.line);
  b.flat([20, 110], [0, yLine, 372], PAL.line);
  b.tri(76, 76, [0, yLine, 284], PAL.line);
  // 주차 칸
  for (let x = -750; x <= 750; x += 250) b.flat([10, 470], [x, yLine, LOT.slotZ - 5], PAL.line);
  b.flat([1510, 10], [0, yLine, LOT.z0 + 20], PAL.line);
  // 섬 윗면: 경비실 쪽은 보도 블록, 건너편은 잔디
  b.box([420 - LANE.half, ISLAND, 566], [-(LANE.half + (420 - LANE.half) / 2), ISLAND / 2, 180], PAL.curb);
  b.flat([420 - LANE.half - 16, 550], [-(LANE.half + (420 - LANE.half) / 2), ISLAND + 0.3, 180], PAL.path);
  b.box([150, ISLAND, 566], [LANE.half + 75, ISLAND / 2, 180], PAL.curb);
  b.flat([134, 550], [LANE.half + 75, ISLAND + 0.3, 180], PAL.grass);
  // 단지 안 잔디는 조금 진하게
  b.flat([470, 560], [-660, 0.4, 180], PAL.grassDark);
  b.flat([630, 560], [585, 0.4, 180], PAL.grassDark);
  return b;
}

function tree(b: Builder, x: number, z: number, s = 1, pine = false, y = 0) {
  b.cyl(11 * s, 110 * s, [x, y + 55 * s, z], PAL.woodDark, 6, 8 * s);
  if (pine) {
    ([[120, 74, 120], [176, 58, 100], [226, 40, 84]] as const).forEach(([cy, r, h], k) => b.cone(r * s, h * s, [x, y + cy * s, z], k % 2 ? PINE2 : PINE));
  } else {
    ([[0, 168, 0, 70], [46, 150, 14, 46], [-44, 146, -10, 48], [8, 214, -8, 46]] as const).forEach(([dx, cy, dz, r], k) => b.blob(r * s, [x + dx * s, y + cy * s, z + dz * s], k % 2 ? LEAF2 : LEAF));
  }
}

function lamp(b: Builder, x: number, z: number, dir: 1 | -1) {
  b.cyl(8, 22, [x, 23, z], INK, 8, 5.5);
  b.cyl(4, 320, [x, 172, z], INK, 8);
  b.box([9, 7, 74], [x, 328, z + dir * 32], INK);
  b.box([22, 9, 40], [x, 322, z + dir * 56], INK);
  b.box([16, 4, 32], [x, 316, z + dir * 56], "#fff1c4");
}

/** 이웃집: 앞이 +z (face = 1) 또는 -z */
function house(b: Builder, x: number, z: number, w: number, d: number, h: number, wall: string, roof: string, face: 1 | -1 = 1) {
  b.box([w, h, d], [x, h / 2, z], wall);
  b.box([w + 8, 14, d + 8], [x, 7, z], CONCRETE);
  b.gable(w + 44, Math.min(190, d * 0.42), d + 50, [x, h, z], roof);
  const fz = z + face * (d / 2 + 2);
  b.box([70, 150, 6], [x - w * 0.24, 89, fz], PAL.woodDark);
  b.box([86, 8, 24], [x - w * 0.24, 9, fz + face * 10], CONCRETE);
  const floors = h > 400 ? 2 : 1;
  for (let f = 0; f < floors; f++) {
    const y = 150 + f * 250;
    for (const dx of f === 0 ? [0.16, 0.36] : [-0.3, 0, 0.3]) {
      b.box([84, 94, 6], [x + w * dx, y, fz], WINDOW);
      b.box([94, 8, 10], [x + w * dx, y - 51, fz + face * 2], PAL.white);
    }
  }
  b.box([44, 90, 44], [x + w * 0.3, h + 96, z - face * d * 0.18], PAL.brick);
}

function apartment(b: Builder, x: number, z: number, w: number, d: number, floors: number, wall: string, accent: string) {
  const fh = 270, h = floors * fh + 70, fz = z + d / 2;
  b.box([w, h, d], [x, h / 2, z], wall);
  b.box([w + 16, 26, d + 16], [x, h + 13, z], accent);
  b.box([w * 0.22, 110, d * 0.4], [x - w * 0.18, h + 81, z], wall);
  b.box([w * 0.22 + 12, 12, d * 0.4 + 12], [x - w * 0.18, h + 142, z], accent);
  // 가운데 계단 줄
  b.box([120, h - 30, 14], [x, (h - 30) / 2, fz + 5], accent);
  b.box([84, 210, 8], [x, 105, fz + 13], INK);
  b.box([190, 14, 110], [x, 232, fz + 55], accent);
  const cols = Math.floor((w / 2 - 120) / 150);
  for (let f = 0; f < floors; f++) {
    const y = 70 + f * fh + 150;
    b.box([52, 70, 6], [x, y + 10, fz + 13], WINDOW_DARK);
    for (const sx of [-1, 1]) for (let c = 0; c < cols; c++) {
      const cx = x + sx * (135 + c * 150);
      b.box([104, 118, 6], [cx, y, fz + 2], (c + f) % 3 === 0 ? WINDOW_DARK : WINDOW);
      b.box([120, 44, 34], [cx, y - 82, fz + 17], "#e6dfcf");
    }
  }
}

/**
 * 그림자가 덮는 곳(해 쪽에서 본 한 변 2 × SHADE_R 의 네모 — 바닥에서는 해 쪽으로 길쭉하다)에 그림자를 드리울 수 있는지.
 * x · z 가운데, 반지름 r, 높이 h 인 물건. 키가 큰 것은 그림자가 해 반대쪽으로 뻗으므로 그만큼 더 멀리서도 닿는다.
 */
const SUN_FLAT = Math.hypot(SUN[0], SUN[2]), SUN_X = SUN[0] / SUN_FLAT, SUN_Z = SUN[2] / SUN_FLAT;
const SUN_LEN = Math.hypot(SUN[0], SUN[1], SUN[2]), SHADE_ALONG = (SHADE_R * SUN_LEN) / SUN[1], SHADE_SLOPE = SUN_FLAT / SUN[1];
function shades(x: number, z: number, r: number, h: number): boolean {
  const along = x * SUN_X + z * SUN_Z, across = Math.abs(x * SUN_Z - z * SUN_X);
  return across - r < SHADE_R && along + r > -SHADE_ALONG && along - r - h * SHADE_SLOPE < SHADE_ALONG;
}

/** 세운 것들: 그림자가 닿는 곳의 것(near)과 그 밖의 것(far)을 따로 굽는다 */
function town(): { near: Builder; far: Builder } {
  const b = new Builder(), far = new Builder();
  /** 그 자리의 물건을 구울 덩어리 */
  const at = (x: number, z: number, r: number, h: number) => (shades(x, z, r, h) ? b : far);
  // 단지 담: 벽돌 낮은 담 + 흰 울타리
  const wall = (x0: number, x1: number) => {
    const w = x1 - x0, cx = (x0 + x1) / 2;
    b.box([w, 62, 22], [cx, 31, 458], PAL.brick);
    b.box([w + 4, 8, 28], [cx, 66, 458], CONCRETE);
    for (let x = x0 + 20; x < x1 - 10; x += 52) b.box([6, 46, 6], [x, 93, 458], PAL.white);
    b.box([w, 5, 5], [cx, 114, 458], PAL.white);
    b.box([w, 5, 5], [cx, 86, 458], PAL.white);
    for (let x = x0 + 60; x < x1 - 40; x += 110) b.blob(44, [x, 40, 410], (x / 110) % 2 > 1 ? HEDGE : HEDGE2, [1.25, 0.85, 0.9]);
  };
  wall(-900, -410);
  wall(180, 900);
  for (const sx of [-1, 1]) {
    b.box([22, 62, 1540], [sx * 900, 31, -312], PAL.brick);
    b.box([28, 8, 1544], [sx * 900, 66, -312], CONCRETE);
  }
  // 입구 이름 벽 · 기둥
  b.box([256, 150, 30], [-282, 75, 456], PAL.wall);
  b.box([268, 12, 40], [-282, 156, 456], PAL.roofBlue);
  b.box([268, 14, 40], [-282, 7, 456], CONCRETE);
  b.box([40, 84, 40], [160, 42, 456], PAL.wall);
  b.box([50, 10, 50], [160, 89, 456], PAL.roofBlue);

  // 경비실: 낮은 벽 · 창 · 지붕
  const { x: bx, z: bz, w, d, h } = BOOTH, y0 = ISLAND;
  b.box([w, 92, d], [bx, y0 + 46, bz], PAL.white);
  b.box([w + 4, 16, d + 4], [bx, y0 + 8, bz], PAL.roofBlue);
  b.box([w - 6, h - 92 - 34, d - 6], [bx, y0 + 92 + (h - 126) / 2, bz], WINDOW);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box([13, h - 92, 13], [bx + sx * (w / 2 - 6.5), y0 + 92 + (h - 92) / 2, bz + sz * (d / 2 - 6.5)], PAL.white);
  b.box([w, 34, d], [bx, y0 + h - 17, bz], PAL.white);
  b.box([w + 44, 12, d + 44], [bx, y0 + h + 6, bz], PAL.roofBlue);
  b.box([w + 28, 8, d + 28], [bx, y0 + h + 16, bz], "#3f6c9c");
  b.box([62, 178, 6], [bx - 40, y0 + 89, bz - d / 2 - 2], PAL.roofBlue);

  // 차단기 몸통 · 팔 받침대
  b.box([48, 104, 48], [GATE.pivotX, ISLAND + 52, -30], PAL.yellow);
  b.box([54, 9, 54], [GATE.pivotX, ISLAND + 108, -30], INK);
  b.box([50, 16, 50], [GATE.pivotX, ISLAND + 8, -30], INK);
  b.box([8, 82, 8], [GATE.pivotX + GATE.arm - 6, ISLAND + 41, 0], INK);
  for (const sz of [-1, 1]) b.box([8, 20, 4], [GATE.pivotX + GATE.arm - 6, ISLAND + 86, sz * 8], INK);
  // 진입로 가장자리 말뚝
  for (const z of [330, 440]) for (const sx of [-1, 1]) {
    b.cyl(6, 60, [sx * (LANE.half + 16), ISLAND + 30, z], PAL.yellow, 8);
    b.cyl(6.4, 12, [sx * (LANE.half + 16), ISLAND + 44, z], INK, 8);
  }
  // 섬 위 꽃밭 · 덤불
  for (const [x, z, r] of [[196, 250, 30], [214, 150, 24], [200, -60, 32], [-380, 330, 30], [-330, 400, 24]] as const) b.blob(r, [x, ISLAND + r * 0.55, z], HEDGE2, [1.2, 0.8, 1]);

  // 주차장: 바퀴 멈춤턱 · 뒤쪽 화단
  for (let x = -625; x <= 625; x += 250) b.box([150, 12, 18], [x, 6, LOT.slotZ - 215], "#e9c94f");
  b.box([LOT.x * 2, 26, 60], [0, 13, LOT.z0 - 30], CONCRETE);
  for (let x = -760; x <= 760; x += 126) b.blob(40, [x, 50, LOT.z0 - 30], (x / 126) % 2 ? HEDGE : HEDGE2, [1.3, 0.8, 0.9]);
  for (const sx of [-1, 1]) lamp(b, sx * 850, -420, 1);

  // 아파트 두 동
  apartment(b, -190, -1370, 1240, 400, 4, PAL.wall, PAL.roofBlue);
  apartment(b, 690, -1560, 400, 380, 3, PAL.wallWarm, PAL.roof);

  // 단지 안 나무
  tree(b, -700, 250, 1.1);
  tree(b, -540, 60, 0.9, true);
  tree(b, -800, -20, 1.0);
  tree(b, 700, 250, 1.0);
  tree(b, 800, 20, 1.1);
  tree(b, 610, -20, 0.8, true);

  // 가로수 · 가로등 (단지 쪽 보도, 진입로 둘레는 비운다)
  const TREE_R = 120, TREE_H = 290, LAMP_R = 80, LAMP_H = 335;
  for (const x of [-2700, -2100, -1560, -1040, -560, 620, 1080, 1560, 2100, 2700]) tree(at(x, 500, TREE_R, TREE_H), x, 500, 0.95, false, 12);
  for (const x of [-2400, -1300, -640, 900, 1900, 2800]) lamp(at(x, 566, LAMP_R, LAMP_H), x, 566, 1);
  // 건너편 보도: 가로등 · 나무 · 낮은 울타리 · 공원
  for (const x of [-2900, -1800, -900, 2000, 2900]) lamp(at(x, ROAD.z1 + 24, LAMP_R, LAMP_H), x, ROAD.z1 + 24, -1);
  for (const x of [-2500, -1500, -600, 2300, 3000]) tree(at(x, ROAD.z1 + 190, TREE_R, TREE_H), x, ROAD.z1 + 190, 1.05);
  for (let x = -ROAD.half + 40; x < ROAD.half; x += 150) at(x, ROAD.z1 + 124, 8, 66).box([8, 54, 8], [x, 39, ROAD.z1 + 124], PAL.white);
  b.box([ROAD.half * 2, 6, 6], [0, 60, ROAD.z1 + 124], PAL.white);
  b.box([ROAD.half * 2, 6, 6], [0, 36, ROAD.z1 + 124], PAL.white);
  for (const [x, z, s] of [[-1000, 1560, 1.2], [300, 1700, 1.3], [1000, 1640, 1.1], [-2000, 1720, 1.25], [2200, 1680, 1.2]] as const) tree(at(x, z, TREE_R * s, TREE_H * s), x, z, s, x % 400 === 0);

  // 이웃집 (단지 양옆 · 길 건너)
  const home = (x: number, z: number, w: number, d: number, h: number, wall: string, roof: string, face: 1 | -1 = 1) =>
    house(at(x, z, Math.hypot(w / 2 + 30, d / 2 + 40), h + 190), x, z, w, d, h, wall, roof, face);
  home(-1650, 180, 520, 380, 300, PAL.wallWarm, PAL.roof);
  home(-2320, 150, 560, 400, 520, PAL.wall, PAL.roofBlue);
  home(-3000, 180, 500, 380, 300, "#f1d9c9", "#b9573d");
  home(1660, 180, 540, 380, 520, "#f4e6c8", "#b9573d");
  home(2330, 160, 520, 380, 300, PAL.wall, PAL.roofBlue);
  home(3000, 180, 520, 400, 300, PAL.wallWarm, PAL.roof);
  home(-1500, 2080, 560, 400, 300, PAL.wall, PAL.roof, -1);
  home(-500, 2160, 540, 400, 520, "#f4e6c8", PAL.roofBlue, -1);
  home(650, 2120, 560, 400, 300, PAL.wallWarm, "#b9573d", -1);
  home(1700, 2100, 540, 400, 520, PAL.wall, PAL.roof, -1);
  for (const [x, z] of [[-1250, 240], [-2000, 300], [1300, 260], [2000, 300], [-1050, 2000], [100, 2050], [1200, 2040]] as const) tree(at(x, z, TREE_R, TREE_H), x, z, 0.9, x % 500 === 0);

  // 먼 산 (안개 속): 그림자가 덮는 곳보다 훨씬 멀다
  for (const [x, z, r, h, c] of [[-2600, -3900, 1900, 1050, "#93c39a"], [-300, -4400, 2400, 1400, "#86b892"], [2500, -4000, 2000, 1100, "#9bc9a0"], [4600, -3300, 1700, 900, "#93c39a"], [-4700, -3100, 1700, 950, "#9bc9a0"]] as const) {
    far.cone(r, h, [x, h / 2 - 20, z], c, 9);
  }
  return { near: b, far };
}

export function Town() {
  const made = useMemo(() => {
    const t = town();
    return { ground: ground().build(), town: t.near.build(), far: t.far.build(), mGround: bakedMaterial({ rough: 0.96 }), mTown: bakedMaterial({ rough: 0.86 }) };
  }, []);
  useEffect(() => () => { made.ground.dispose(); made.town.dispose(); made.far.dispose(); made.mGround.dispose(); made.mTown.dispose(); }, [made]);
  return (
    <>
      <mesh geometry={made.ground} material={made.mGround} receiveShadow raycast={() => null} />
      <mesh geometry={made.town} material={made.mTown} castShadow receiveShadow raycast={() => null} />
      <mesh geometry={made.far} material={made.mTown} receiveShadow raycast={() => null} />
      <Label text="햇살마을 주차장" w={220} h={62} at={[-282, 92, 471.6]} bg={PAL.wall} fg={PAL.navy} />
      <Label text="경비실" w={74} h={26} at={[BOOTH.x + 30, ISLAND + 60, BOOTH.z + BOOTH.d / 2 + 0.8]} bg={PAL.white} fg={PAL.navy} />
    </>
  );
}
