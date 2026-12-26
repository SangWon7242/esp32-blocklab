import { Cloud, Ground, Label, PAL, Tree, mat } from "../../kit";
import { Pieces, seeded, type Piece } from "./build";
import { LEAF } from "./sense";

/*
 * 편의점과 길모퉁이의 움직이지 않는 것들: 가게 건물 · 가게 안 · 보도 · 찻길 · 길가 소품 · 먼 건물.
 * 가게 앞면은 z = 0, 가게 안은 -z, 보도는 +z. 찻길은 가게 앞(z 340~700)과 모퉁이 옆(x 470~810)으로 지난다.
 * 수가 많은 상자는 종류별 한 묶음(Pieces)으로 그린다.
 */

type V3 = [number, number, number];
const SIGN = "#2d9c7c", CREAM = "#fff8e7", FRAME = "#3a4450", WOOD = "#b98253", GROUT = "#d3c8b4";
const GOODS = [PAL.red, PAL.orange, PAL.yellow, PAL.green, PAL.blue, PAL.pink, "#fbf9f4", "#7b5cc4", "#35b5b0"];
/** 가게 반 폭 · 깊이 · 벽 높이 */
const HW = 330, DEPTH = 440, WALL = 250;
/** 문틀 기둥 바깥 · 창이 시작하는 곳 */
const POST = LEAF + 12, WIN0 = 89, WIN1 = 306;

const PARASOL = mat("#e5533d", { flat: true, rough: 0.9 });

const box = (x: number, y: number, z: number, w: number, h: number, d: number, c: string, r?: V3): Piece => ({ p: [x, y, z], s: [w, h, d], c, r });

function build() {
  const rnd = seeded(10), pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
  const solid: Piece[] = [], flat: Piece[] = [], glass: Piece[] = [], lit: Piece[] = [], round: Piece[] = [], leaf: Piece[] = [];

  /* ── 가게 건물 ── */
  solid.push(
    box(0, WALL / 2, -DEPTH + 6, HW * 2, WALL, 12, PAL.wall),
    box(-HW + 6, WALL / 2, -DEPTH / 2, 12, WALL, DEPTH, PAL.wall), box(HW - 6, WALL / 2, -DEPTH / 2, 12, WALL, DEPTH, PAL.wall),
    box(0, WALL + 6, -DEPTH / 2 + 8, HW * 2 + 24, 12, DEPTH + 30, "#e7dfcf"),
    // 간판 띠 · 옥상 난간 · 옥상 실외기
    box(0, WALL + 54, 2, HW * 2 + 12, 84, 20, SIGN),
    box(0, WALL + 30, -DEPTH + 4, HW * 2 + 12, 36, 10, PAL.wall), box(-HW, WALL + 30, -DEPTH / 2, 10, 36, DEPTH, PAL.wall), box(HW, WALL + 30, -DEPTH / 2, 10, 36, DEPTH, PAL.wall),
    box(170, WALL + 42, -300, 110, 60, 70, "#c9ced3"), box(-180, WALL + 30, -330, 70, 36, 70, "#b8bec5"),
  );
  for (const sx of [-1, 1]) {
    const cx = (sx * (WIN0 + WIN1)) / 2, w = WIN1 - WIN0;
    solid.push(
      box(sx * (HW - 12), WALL / 2, 1.5, 24, WALL, 9, PAL.wallWarm),
      box(sx * (POST + 6), WALL / 2, 1.5, 12, WALL, 9, PAL.wallWarm),
      box(cx, 22, 1.5, w, 44, 9, "#b9654a"), box(cx, 243, 1.5, w, 14, 9, PAL.wallWarm),
      // 문틀 기둥
      box(sx * (LEAF + 6), 108, 2, 12, 216, 12, FRAME),
    );
    glass.push(box(cx, 140, -1, w, 192, 2, "#bfe3f2"));
    flat.push(
      box(cx, 46, 3, w + 4, 5, 9, FRAME), box(cx, 234, 3, w + 4, 5, 9, FRAME), box(cx, 140, 2, 5, 188, 7, FRAME),
      box(sx * WIN0, 140, 2, 5, 188, 7, FRAME), box(sx * WIN1, 140, 2, 5, 188, 7, FRAME),
      // 창에 붙인 알림 종이
      box(cx - 72, 82, 0.4, 44, 58, 0.6, sx < 0 ? PAL.yellow : PAL.orange), box(cx - 72, 88, 0.9, 30, 8, 0.4, PAL.red), box(cx - 72, 74, 0.9, 30, 5, 0.4, PAL.white),
      box(cx + 62, 76, 0.4, 36, 46, 0.6, sx < 0 ? "#7fd0c2" : PAL.pink), box(cx + 62, 80, 0.9, 24, 7, 0.4, PAL.white),
    );
    // 줄무늬 차양 (창 위)
    const n = 8, sw = (w + 20) / n;
    for (let k = 0; k < n; k++) {
      const x = cx - (w + 20) / 2 + sw * (k + 0.5), c = k % 2 ? CREAM : PAL.orange;
      solid.push(box(x, 232, 52, sw, 3.5, 104, c, [0.31, 0, 0]), box(x, 208, 101, sw, 16, 2.5, c));
    }
  }
  // 문 위: 문틀 머리 · 화면 집 · 문턱 · 발판
  solid.push(box(0, 216, 2, POST * 2, 12, 12, FRAME), box(0, 236, 1.5, POST * 2, 28, 9, FRAME), box(0, 238, 8, 128, 38, 6, "#20262d"));
  flat.push(box(0, 0.8, 0, LEAF * 2, 1.6, 14, "#aeb5bd"), box(0, 0.7, 52, 150, 1.4, 70, "#6f8d7c"), box(0, 0.8, 52, 134, 1.5, 54, "#86a391"));

  /* ── 가게 안 ── */
  flat.push(box(0, 0.5, -DEPTH / 2, HW * 2 - 20, 1, DEPTH - 8, "#efe6d6"), box(0, 0.7, -46, 150, 1.2, 60, "#c9b79a"));
  for (const x of [-190, 0, 190]) for (const z of [-110, -300]) lit.push(box(x, WALL - 2, z, 120, 3, 18, "#fff6dc"));
  // 진열대 두 줄: 선반마다 물건
  for (const gz of [-150, -290]) {
    flat.push(box(-205, 76, gz, 190, 152, 30, "#f4f1ea"), box(-205, 4, gz, 196, 8, 52, "#8d949c"));
    for (const y of [32, 68, 104, 140]) {
      flat.push(box(-205, y - 2, gz, 194, 3, 54, "#d6d0c2"));
      for (const side of [-1, 1]) for (let k = 0; k < 12; k++) {
        const h = 14 + rnd() * 12;
        flat.push(box(-293 + k * 16 + rnd() * 3, y + h / 2, gz + side * 21, 12, h, 9, pick(GOODS)));
      }
    }
  }
  // 뒷벽 냉장고: 불이 켜진 속 · 음료 · 유리문
  flat.push(box(-90, 108, -418, 420, 216, 28, "#3b444f"));
  lit.push(box(-90, 110, -406, 400, 186, 2, "#e4f5ff"), box(-90, 210, -402, 400, 6, 4, "#ffffff"));
  for (const y of [22, 66, 110, 154]) {
    flat.push(box(-90, y - 2, -400, 400, 3, 14, "#cfd6dc"));
    for (let k = 0; k < 30; k++) flat.push(box(-282 + k * 13.2, y + 12, -399, 9, 24, 9, pick(GOODS)));
  }
  glass.push(box(-90, 110, -392, 400, 188, 2, "#cfeaf5"));
  for (let k = 0; k <= 4; k++) flat.push(box(-290 + k * 100, 110, -391, 5, 190, 4, "#5c6672"));
  // 계산대 · 계산기 · 뒤 선반
  flat.push(
    box(196, 46, -160, 52, 92, 190, WOOD), box(196, 94, -160, 60, 5, 198, "#f4f1ea"), box(196, 24, -160, 54, 5, 192, "#8f6238"),
    box(196, 110, -205, 30, 24, 28, "#3b444f"), box(189, 122, -205, 3, 16, 22, "#bfe3f2"), box(196, 103, -110, 34, 14, 40, "#7fd0c2"),
    box(310, 120, -160, 18, 220, 220, "#f4f1ea"),
  );
  for (const y of [60, 100, 140, 180]) {
    flat.push(box(304, y - 2, -160, 26, 3, 214, "#d6d0c2"));
    for (let k = 0; k < 13; k++) flat.push(box(297, y + 9, -256 + k * 16, 9, 18, 12, pick(GOODS)));
  }

  /* ── 보도 · 찻길 ── */
  flat.push(
    box(-315, -6, -280, 1570, 12, 1240, GROUT), box(1160, -6, -530, 700, 12, 1740, GROUT), box(-315, -6, 900, 1570, 12, 400, GROUT), box(1160, -6, 900, 700, 12, 400, GROUT),
    box(200, -11, 520, 2600, 2, 360, PAL.asphalt), box(640, -11, -530, 340, 2, 1740, PAL.asphalt),
    // 풀밭 (가게 옆 · 뒤)
    box(-720, 0.3, -330, 740, 1, 620, PAL.grass), box(60, 0.3, -700, 820, 1, 380, PAL.grass),
    // 연석
    box(-315, -4, 346, 1582, 11, 12, PAL.curb), box(476, -4, -530, 12, 11, 1752, PAL.curb), box(804, -4, -530, 12, 11, 1752, PAL.curb), box(1160, -4, 346, 700, 11, 12, PAL.curb),
    box(-315, -4, 694, 1582, 11, 12, PAL.curb), box(1160, -4, 694, 700, 11, 12, PAL.curb),
  );
  // 보도 블록 (가게 앞 · 모퉁이 옆) · 연석 앞 노란 점자 블록
  const TILE = ["#ece3d0", "#e6dbc5", "#f0e8d7", "#e9dfca"];
  for (let i = 0; i < 21; i++) for (let j = 0; j < 5; j++) flat.push(box(-750 + i * 58 + 29, 0.3, 4 + j * 58 + 29, 55, 1, 55, pick(TILE)));
  for (let i = 0; i < 21; i++) flat.push(box(-750 + i * 58 + 29, 0.3, 316, 55, 1, 30, "#f2c94c"));
  for (let j = 0; j < 9; j++) for (let i = 0; i < 2; i++) flat.push(box(350 + i * 58 + 29, 0.3, -6 - j * 58 - 29, 55, 1, 55, pick(TILE)));
  // 찻길 줄 · 건널목
  for (let k = 0; k < 14; k++) if (k < 8 || k > 10) flat.push(box(-1000 + k * 170, -9.7, 520, 80, 0.6, 9, PAL.line));
  for (let k = 0; k < 11; k++) flat.push(box(640, -9.7, -1300 + k * 150, 9, 0.6, 76, PAL.line));
  for (let k = 0; k < 6; k++) flat.push(box(500 + k * 56, -9.7, 268, 32, 0.6, 110, PAL.line), box(410, -9.7, 372 + k * 56, 104, 0.6, 32, PAL.line));

  /* ── 길가 소품 ── */
  // 긴 의자 (창 앞)
  solid.push(box(-205, 44, 34, 136, 6, 40, WOOD), box(-205, 76, 16, 136, 26, 5, WOOD), box(-262, 22, 34, 8, 44, 36, FRAME), box(-148, 22, 34, 8, 44, 36, FRAME));
  // 화분 상자
  for (const x of [-108, 108]) { solid.push(box(x, 20, 26, 40, 40, 34, "#8f6238")); leaf.push({ p: [x - 6, 54, 26], s: [44, 36, 38], c: "#63ad5c" }, { p: [x + 12, 50, 24], s: [30, 28, 30], c: "#74bf63" }); }
  // 세워 둔 알림판 · 분리 수거함 · 음료 상자
  solid.push(box(128, 46, 96, 50, 90, 5, WOOD, [-0.22, 0.25, 0]), box(132, 44, 76, 50, 88, 5, "#8f6238", [0.22, 0.25, 0]));
  round.push({ p: [356, 38, 26], s: [34, 76, 34], c: PAL.green }, { p: [356, 78, 26], s: [37, 5, 37], c: FRAME }, { p: [394, 38, 26], s: [34, 76, 34], c: PAL.blue }, { p: [394, 78, 26], s: [37, 5, 37], c: FRAME });
  solid.push(box(-300, 16, 30, 44, 32, 34, PAL.yellow), box(-300, 48, 30, 44, 32, 34, PAL.blue), box(-298, 16, 68, 44, 32, 34, PAL.red));
  // 파라솔 탁자 (기둥 · 판 · 의자) — 파라솔 천은 따로 그린다
  round.push({ p: [262, 105, 100], s: [5, 210, 5], c: "#dfe3e7" }, { p: [262, 70, 100], s: [80, 5, 80], c: "#fbf9f4" }, { p: [262, 4, 100], s: [40, 8, 40], c: "#aeb5bd" });
  for (const [x, z] of [[208, 108], [316, 96], [262, 44]]) round.push({ p: [x, 22, z], s: [30, 44, 30], c: PAL.red });
  // 가로등 (모퉁이) · 길말뚝
  round.push({ p: [424, 165, 300], s: [9, 330, 9], c: FRAME }, { p: [424, 10, 300], s: [20, 20, 20], c: FRAME });
  solid.push(box(398, 326, 300, 64, 7, 9, FRAME), box(376, 320, 300, 40, 9, 22, FRAME));
  lit.push(box(376, 314.5, 300, 32, 2, 16, "#fff3cf"));
  for (const [x, z] of [[452, 318], [452, 262], [396, 326]]) round.push({ p: [x, 34, z], s: [13, 68, 13], c: "#f2b53a" }, { p: [x, 60, z], s: [13.6, 9, 13.6], c: FRAME });
  // 가로수 둘레 흙
  flat.push(box(-450, 0.5, 40, 70, 1.2, 70, "#8a6f52"), box(330, 0.5, 286, 76, 1.2, 60, "#8a6f52"));

  /* ── 먼 건물과 나무 ── */
  const towers: [number, number, number, number, number, number, string, string][] = [
    // x, z, 폭, 높이, 깊이, 창이 난 쪽(0 -x · 1 -z · 2 +z), 벽 색, 지붕 색
    [1010, -80, 300, 330, 340, 0, "#f0d9b5", "#d2603f"], [1030, -520, 330, 470, 380, 0, "#dfe9ee", "#4f7fb3"], [1020, -1000, 320, 380, 420, 0, "#f3c9a8", "#8f6238"],
    [-90, -790, 420, 360, 220, 2, "#f6dfb9", "#d2603f"], [400, -900, 260, 480, 240, 2, "#dfe9ee", "#4f7fb3"],
    [-690, -300, 380, 250, 340, 2, "#f1cfae", "#d2603f"],
    [-520, 960, 460, 360, 240, 1, "#f0d9b5", "#4f7fb3"], [60, 980, 430, 290, 240, 1, "#f3c9a8", "#d2603f"], [1080, 960, 420, 420, 260, 1, "#dfe9ee", "#8f6238"],
  ];
  for (const [x, z, w, h, d, face, wall, roof] of towers) {
    solid.push(box(x, h / 2, z, w, h, d, wall), box(x, h + 7, z, w + 16, 14, d + 16, roof));
    const span = face === 0 ? d : w, cols = Math.floor(span / 78), rows = Math.floor((h - 70) / 84);
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const u = (i - (cols - 1) / 2) * 78, y = 74 + j * 84, c = rnd() < 0.22 ? "#ffe9a8" : "#5f87a8";
      flat.push(face === 0 ? box(x - w / 2 - 0.6, y, z + u, 1.2, 46, 44, c) : box(x + u, y, z + (face === 1 ? -1 : 1) * (d / 2 + 0.6), 44, 46, 1.2, c));
    }
  }
  // 먼 나무 (줄기 · 잎 덩이)
  const woods: [number, number, number][] = [[-840, -60, 1.1], [-560, -560, 1.25], [-760, -640, 1], [-330, -560, 0.95], [160, -610, 1.2], [300, -600, 0.9], [900, 160, 1], [880, -310, 1.15], [900, -760, 1], [-250, 780, 1.1], [330, 790, 1], [900, 800, 1.1], [-800, 790, 1.2]];
  for (const [x, z, s] of woods) {
    round.push({ p: [x, 55 * s, z], s: [20 * s, 110 * s, 20 * s], c: PAL.woodDark });
    leaf.push({ p: [x, 170 * s, z], s: [150 * s, 140 * s, 150 * s], c: "#5fae5a" }, { p: [x + 40 * s, 150 * s, z + 14 * s], s: [100 * s, 96 * s, 100 * s], c: "#74bf63" }, { p: [x - 36 * s, 210 * s, z - 10 * s], s: [96 * s, 92 * s, 96 * s], c: "#69b65e" });
  }
  // 풀숲
  for (const [x, z] of [[-420, -40], [-480, -150], [-390, -250], [-960, 20]]) leaf.push({ p: [x, 20, z], s: [70, 46, 64], c: "#63ad5c" }, { p: [x + 34, 16, z + 8], s: [46, 34, 44], c: "#74bf63" });

  return { solid, flat, glass, lit, round, leaf };
}

const TOWN = build();

/** 세워 둔 자전거 (앞이 +x). 창 아래 벽에 기대어 있다 */
function Bicycle({ at, rotY = 0, color = PAL.blue }: { at: V3; rotY?: number; color?: string }) {
  const bar = (x1: number, y1: number, x2: number, y2: number, t = 3.4, c = color): Piece => ({ p: [(x1 + x2) / 2, (y1 + y2) / 2, 0], s: [Math.hypot(x2 - x1, y2 - y1), t, t], c, r: [0, 0, Math.atan2(y2 - y1, x2 - x1)] });
  const bars: Piece[] = [
    bar(-52, 33, -16, 82), bar(-16, 82, 30, 86), bar(-12, 34, 30, 86), bar(-52, 33, -12, 34), bar(-12, 34, -16, 82), bar(36, 96, 52, 33),
    bar(-16, 82, -18, 94, 3, "#3a4450"), { p: [-19, 97, 0], s: [24, 5, 11], c: "#2a2f36" }, { p: [36, 100, 0], s: [4, 4, 46], c: "#2a2f36" },
    { p: [-52, 33, 0], s: [8, 8, 9], c: "#9aa3ad" }, { p: [52, 33, 0], s: [8, 8, 9], c: "#9aa3ad" }, { p: [-12, 34, 0], s: [11, 11, 10], c: "#9aa3ad" },
    bar(-20, 34, -30, 2, 2.4, "#3a4450"),
  ];
  const wheels: Piece[] = [{ p: [-52, 33, 0], s: [64, 64, 64], c: "#2a2f36" }, { p: [52, 33, 0], s: [64, 64, 64], c: "#2a2f36" }];
  return (
    <group position={at} rotation={[-0.13, rotY, 0]}>
      <Pieces items={bars} cast />
      <Pieces items={wheels} shape="ring" cast />
    </group>
  );
}

export function Town() {
  return (
    <>
      <Ground r={3400} y={-12} />
      <Pieces items={TOWN.solid} cast />
      <Pieces items={TOWN.flat} />
      <Pieces items={TOWN.round} shape="round" cast />
      <Pieces items={TOWN.leaf} shape="blob" kind="leaf" cast />
      <Pieces items={TOWN.lit} kind="lit" />
      <Pieces items={TOWN.glass} kind="glass" />
      {/* 간판 · 영업 시간 · 세워 둔 알림판 */}
      <Label text="모퉁이 편의점" w={380} h={58} at={[0, WALL + 54, 12.4]} bg="#23876a" fg={CREAM} weight={800} glow={0.12} />
      <Label text="24" w={54} h={54} at={[262, WALL + 54, 12.4]} bg="#f6c544" fg="#2c4770" weight={800} glow={0.18} />
      <group position={[128, 50, 99.2]} rotation={[-0.22, 0.25, 0]}>
        <Label text={"어서\n오세요"} w={42} h={62} at={[0, 0, 0]} bg="#2c4770" fg={CREAM} />
      </group>
      {/* 파라솔 */}
      <mesh position={[262, 204, 100]} castShadow material={PARASOL} raycast={() => null}><coneGeometry args={[92, 34, 8]} /></mesh>
      <Bicycle at={[205, 0, 24]} rotY={0.04} />
      <Tree at={[-450, 0, 40]} s={0.9} />
      <Tree at={[330, 0, 286]} s={0.9} />
      <Cloud at={[-500, 900, -1500]} s={3.2} drift={5} />
      <Cloud at={[500, 1040, -1900]} s={4} drift={4} />
      <Cloud at={[1300, 820, -700]} s={2.8} drift={6} />
      {/* 가게 안의 따뜻한 빛 */}
      <pointLight position={[-20, 215, -200]} color="#ffe9c4" intensity={52000} distance={640} decay={2} />
    </>
  );
}

export { SIGN, CREAM, FRAME, WALL };
