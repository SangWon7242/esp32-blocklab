import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { canvasTexture } from "../../../track/wiring3d/materials";
import { Label, PAL, mat } from "../../kit";
import { Mesher, place, placeAt, seeded } from "./geo";
import { COL, PAINT, PIER, PITCH, ROOM, SLATS, WIN, type Live } from "./live";

/*
 * 교실: 잘라 낸 벽 · 창틀 · 가구 · 책상 · 블라인드 · 조작판.
 * 움직이지 않는 것은 몇 덩어리로 구워 한 번에 그린다. 움직이는 것(살 · 버튼 · 손잡이 · 서보 팔 · 시곗바늘)만 따로 둔다.
 */

type V3 = [number, number, number];
const { x0, x1, z0, z1, h: H, wall: T } = ROOM;
const W = x1 - x0, D = z1 - z0;

/** 벽 · 창틀 · 칠판 · 벽에 붙은 것 */
function shellGeo(): THREE.BufferGeometry {
  const m = new Mesher();
  const cx = (x0 - T + x1) / 2, cz = (z0 - T + z1) / 2;
  m.box([W + T, 10, D + T], [cx, -5, cz], COL.plinth, { sharp: true });
  // 창가 벽: 안쪽 겹(교실 색) · 바깥 겹(벽돌)
  const spans: [number, number, number, number, string][] = [[x0 - T, x1, 0, WIN.y0, COL.wainscot], [x0 - T, x1, WIN.y1, H, COL.wall]];
  const edges = [x0 - T, ...WIN.xs.flatMap((c) => [c - WIN.w / 2, c + WIN.w / 2]), x1];
  for (let i = 0; i < edges.length; i += 2) spans.push([edges[i], edges[i + 1], WIN.y0, WIN.y1, COL.wall]);
  for (const [a, b, y, y2, color] of spans) {
    m.box([b - a, y2 - y, T / 2], [(a + b) / 2, (y + y2) / 2, z0 - T / 4], color, { sharp: true });
    m.box([b - a, y2 - y, T / 2], [(a + b) / 2, (y + y2) / 2, z0 - T * 0.75], COL.brick, { sharp: true });
  }
  // 칠판 벽
  m.box([T / 2, WIN.y0, D], [x0 - T / 4, WIN.y0 / 2, 0], COL.wainscot, { sharp: true });
  m.box([T / 2, H - WIN.y0, D], [x0 - T / 4, (H + WIN.y0) / 2, 0], COL.wall, { sharp: true });
  m.box([T / 2, H, D], [x0 - T * 0.75, H / 2, 0], COL.brick, { sharp: true });
  m.box([2.5, 4, D], [x0 + 1.2, WIN.y0 + 1, 0], COL.woodDark);
  // 잘린 자리: 벽 위 · 벽 끝 · 바닥 가장자리
  m.box([W + T, 2.5, T], [cx, H + 1.25, z0 - T / 2], COL.cut, { sharp: true });
  m.box([T, 2.5, D], [x0 - T / 2, H + 1.25, 0], COL.cut, { sharp: true });
  m.box([1.5, H, T], [x1 + 0.6, H / 2, z0 - T / 2], COL.cut, { sharp: true });
  m.box([T, H, 1.5], [x0 - T / 2, H / 2, z1 + 0.6], COL.cut, { sharp: true });
  m.box([W, 4, 6], [0, 2, z1 - 3], COL.cut, { sharp: true });
  m.box([6, 4, D], [x1 - 3, 2, 0], COL.cut, { sharp: true });
  // 창틀 · 창턱 · 블라인드 윗대와 줄
  for (const c of WIN.xs) {
    const mid = (WIN.y0 + WIN.y1) / 2, tall = WIN.y1 - WIN.y0;
    m.box([WIN.w, 5, T], [c, WIN.y1 - 2.5, z0 - T / 2], COL.frame);
    m.box([WIN.w + 8, 4, T + 8], [c, WIN.y0 - 2, z0 - T / 2 + 4], COL.frame);
    for (const sx of [-1, 1]) m.box([5, tall, T], [c + sx * (WIN.w / 2 - 2.5), mid, z0 - T / 2], COL.frame);
    m.box([4, tall, 5], [c, mid, z0 - 9], COL.frame);
    m.box([WIN.w, 4, 5], [c, WIN.y1 - 42, z0 - 9], COL.frame);
    m.box([WIN.w + 8, 7, 8], [c, WIN.y1 + 4, z0 + 6], COL.rail);
    m.box([WIN.w + 4, 2.4, 5], [c, WIN.y0 + 1.4, z0 + 6], COL.rail);
    for (const sx of [-1, 1]) m.box([0.8, tall, 0.8], [c + sx * 56, mid, z0 + 6], "#d8d0bd", { sharp: true });
  }
  // 칠판: 판 · 나무 테 · 분필 받침
  const bz = -20, bw = 340, by = 155, bh = 120, bx = x0 + 1.6;
  m.box([3, bh, bw], [bx, by, bz], COL.board);
  for (const sy of [-1, 1]) m.box([4.5, 5, bw + 10], [bx + 0.4, by + sy * (bh / 2 + 2.5), bz], COL.woodDark);
  for (const sz of [-1, 1]) m.box([4.5, bh + 10, 5], [bx + 0.4, by, bz + sz * (bw / 2 + 2.5)], COL.woodDark);
  m.box([9, 2.5, bw - 30], [x0 + 5, by - bh / 2 - 5, bz], COL.wood);
  [["#ffffff", -60], ["#f6c544", -48], ["#f09aa9", -38]].forEach(([c, z]) => m.box([1.6, 1.6, 8], [x0 + 6, by - bh / 2 - 3, bz + (z as number)], c as string));
  m.box([5, 4, 13], [x0 + 6, by - bh / 2 - 2, bz + 70], "#5c6875");
  // 시계 (바늘은 따로 돈다)
  m.cyl(18, 3, [x0 + 1.6, 250, bz], "#3b4654", { rot: [0, 0, Math.PI / 2], seg: 28 });
  m.cyl(15.5, 3.4, [x0 + 1.9, 250, bz], "#fdfbf5", { rot: [0, 0, Math.PI / 2], seg: 28 });
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2, r = 12.6;
    m.box([0.6, k % 3 ? 1.6 : 3, 0.9], [x0 + 3.7, 250 + Math.cos(a) * r, bz + Math.sin(a) * r], "#3b4654", { rot: [a, 0, 0], sharp: true });
  }
  // 책장 위 벽: 아이들 그림
  const rnd = seeded(7);
  for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) {
    const z = 172 + k * 38, y = 196 + r * 40;
    m.box([0.8, 31, 27], [x0 + 0.5, y, z], "#fffdf6", { sharp: true, rot: [(rnd() - 0.5) * 0.08, 0, 0] });
    m.box([0.9, 22, 19], [x0 + 0.7, y + 1, z], COL.pastel[(r * 3 + k) % 5], { sharp: true, rot: [(rnd() - 0.5) * 0.08, 0, 0] });
  }
  return m.build();
}

/** 사물함 · 선생님 책상 · 책장 · 화분 · 깔개 · 조작판 판 */
function furnitureGeo(): THREE.BufferGeometry {
  const m = new Mesher(), rnd = seeded(49);
  // 창 아래 사물함 (문 색이 알록달록하다)
  const lx0 = -150, n = 9, lw = 58, len = n * lw, lcx = lx0 + len / 2;
  m.box([len, 80, 36], [lcx, 40, z0 + 18], COL.woodLight);
  m.box([len + 4, 3, 39], [lcx, 81.5, z0 + 19], COL.wood);
  for (let i = 0; i < n; i++) for (let r = 0; r < 2; r++) {
    const x = lx0 + lw / 2 + i * lw, y = 21 + r * 38;
    m.box([lw - 6, 34, 1.6], [x, y, z0 + 36.6], COL.pastel[(i * 2 + r * 3) % 5]);
    m.cyl(2.4, 1.2, [x + lw / 2 - 9, y, z0 + 37.6], "#7d6a55", { rot: [Math.PI / 2, 0, 0], seg: 10 });
  }
  // 선생님 책상 (구석) · 노트북 · 컵 · 책
  const tx = -300, tz = -246;
  m.box([122, 4, 62], [tx, 72, tz], COL.wood);
  for (const sx of [-1, 1]) m.box([4, 70, 56], [tx + sx * 57, 35, tz], COL.woodLight);
  m.box([112, 44, 3], [tx, 46, tz + 27], COL.woodLight);
  m.box([34, 2, 23], [tx - 14, 75, tz + 2], "#c9ced6");
  m.box([34, 23, 1.6], [tx - 14, 86, tz - 12], "#3b4654", { rot: [-0.22, 0, 0] });
  m.box([30, 19, 0.6], [tx - 14, 86.2, tz - 11], "#bfe3f2", { rot: [-0.22, 0, 0], sharp: true });
  m.cyl(4.2, 9, [tx + 30, 78.5, tz + 10], PAL.red, { seg: 12 });
  [["#3f86d9", 0], ["#f6c544", 4.5], ["#4caf6a", 8.5]].forEach(([c, y], k) => m.box([24, 4, 17], [tx + 34, 76 + (y as number), tz - 12], c as string, { rot: [0, k * 0.2 - 0.2, 0] }));
  // 책장 (칠판 벽, 앞쪽)
  const sx = x0 + 16, sz = 210, sw = 122, sh = 158;
  m.box([2.5, sh, sw], [x0 + 1.4, sh / 2, sz], COL.woodLight, { sharp: true });
  for (const s of [-1, 1]) m.box([30, sh, 3], [sx, sh / 2, sz + s * (sw / 2 - 1.5)], COL.wood);
  const shelves = [1.5, 40, 78, 116, sh - 1.5];
  for (const y of shelves) m.box([30, 3, sw], [sx, y, sz], COL.wood);
  const bookCol = ["#e5533d", "#f08c2e", "#f6c544", "#4caf6a", "#3f86d9", "#8e6fc9", "#f09aa9", "#2c4770", "#fbf9f4", "#57b6c4"];
  for (let r = 0; r < shelves.length - 1; r++) {
    let z = sz - sw / 2 + 5;
    while (z < sz + sw / 2 - 9) {
      const w = 4 + rnd() * 4.5, hh = 23 + rnd() * 10, gap = rnd() < 0.12;
      if (!gap) m.box([19 + rnd() * 5, hh, w], [sx + 1, shelves[r] + 1.5 + hh / 2, z + w / 2], bookCol[Math.floor(rnd() * bookCol.length)], { sharp: true, rot: [rnd() < 0.1 ? 0.16 : 0, 0, 0] });
      z += w + (gap ? 9 : 0.5);
    }
  }
  m.ball(11, [sx, sh + 15, sz - 30], "#4aa3d8", { seg: 14 });
  m.cyl(6, 3, [sx, sh + 1.5, sz - 30], COL.woodDark, { seg: 12 });
  m.rock(5.5, [sx + 3, sh + 18, sz - 25], "#6dbb6a", { scale: [1, 1.2, 1] });
  m.box([22, 14, 30], [sx, sh + 7, sz + 28], "#f3a08c");
  // 화분: 사물함 위 둘 · 바닥에 큰 것 하나
  const pot = (x: number, y: number, z: number, s: number, leaf: string) => {
    m.cyl(7 * s, 13 * s, [x, y + 6.5 * s, z], "#cf7a55", { r2: 9 * s, seg: 12 });
    m.cyl(9.6 * s, 2.4 * s, [x, y + 13 * s, z], "#b9673f", { seg: 12 });
    for (let k = 0; k < 5; k++) {
      const a = k * 1.3 + x, r = k ? 8 * s : 0;
      m.rock((k ? 8.5 : 11) * s, [x + Math.cos(a) * r, y + (k ? 24 : 31) * s + (k % 2) * 4 * s, z + Math.sin(a) * r * 0.8], k % 2 ? "#5fae5a" : leaf, { scale: [1, 1.25, 1], rot: [k, k * 2, 0] });
    }
  };
  pot(152, 83, z0 + 20, 1, "#74bf63");
  pot(350, 83, z0 + 20, 1.15, "#4f9f5c");
  pot(-204, 0, z0 + 26, 2, "#63ad5c");
  // 사물함 위 소품
  m.box([26, 5, 19], [30, 85.5, z0 + 19], "#3f86d9", { rot: [0, 0.2, 0] });
  m.box([24, 4, 18], [31, 90, z0 + 19], "#f6c544", { rot: [0, -0.1, 0] });
  m.box([30, 18, 20], [262, 92, z0 + 19], "#9ed6b4");
  m.box([32, 3, 22], [262, 102, z0 + 19], "#7fb89a");
  // 책 읽는 자리: 둥근 깔개와 방석
  m.cyl(78, 1, [-258, 0.6, 206], "#f3a08c", { seg: 36 });
  m.cyl(55, 1.2, [-258, 0.8, 206], "#f8dba9", { seg: 32 });
  m.cyl(30, 1.4, [-258, 1, 206], "#9ed6b4", { seg: 24 });
  m.ball(19, [-232, 7, 232], "#8fc7e8", { scale: [1, 0.36, 1], seg: 14 });
  m.ball(17, [-286, 6.5, 170], "#f6c544", { scale: [1, 0.36, 1], seg: 14 });
  // 보드 (창 사이 기둥) · 전선
  const px = PIER.panel, pz = z0;
  m.box([25, 36, 2.4], [px, 207, pz + 1.6], "#2f8f5b");
  m.box([12, 13, 1.6], [px, 213, pz + 3.2], "#c9ced6");
  m.box([8, 5, 2.6], [px, 190.5, pz + 3], "#c9ced6");
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) m.box([1.6, 1.6, 1.4], [px + s * 10.5, 195 + k * 4.6, pz + 3.2], "#f6c544", { sharp: true });
  // 전선: 보드 → 서보와 빛 센서 (벽 위쪽을 따라간다)
  const wire = "#4b5560", gx = PIER.gear;
  m.box([1.3, 36, 1.3], [px + 9, 243, pz + 1], wire, { sharp: true });
  m.box([gx - px - 9, 1.3, 1.3], [(px + 9 + gx) / 2, 261, pz + 1], wire, { sharp: true });
  m.box([1.3, 86, 1.3], [gx - 26, 218, pz + 1], wire, { sharp: true });
  m.box([10, 1.3, 1.3], [gx - 21, 175, pz + 1], wire, { sharp: true });
  // 서보 몸통 (팔은 따로 돈다) · 빛 센서 (창틀 옆)
  m.box([25, 23, 13], [gx, 259, pz + 7], "#3f74c9");
  m.box([35, 3, 11], [gx, 262, pz + 7], "#3f74c9");
  m.cyl(4.2, 4, [gx + 5, 262, pz + 15], "#f5f2ea", { rot: [Math.PI / 2, 0, 0], seg: 14 });
  m.box([17, 26, 2.6], [gx - 14, 176, pz + 1.6], "#2c4770");
  m.ball(5.2, [gx - 14, 182, pz + 4], "#eb9a3c", { scale: [1, 1, 0.55], seg: 14 });
  m.box([9, 0.9, 0.8], [gx - 14, 182, pz + 6.6], "#8a4a22", { sharp: true });
  for (let k = -1; k <= 1; k++) m.box([1.5, 5, 1.5], [gx - 14 + k * 4, 166.5, pz + 3], "#d9dde2", { sharp: true });
  return m.build();
}

/** 조작판 안의 높이: 제목 · 버튼 · 버튼 이름 · 손잡이 */
export const PANEL = { title: 173, button: 157, label: 142.5, dial: 113 } as const;

/** 조작판의 움직이지 않는 부분: 판 · 버튼 자리 · 손잡이 눈금 · 보드로 가는 전선 (있는 부품만 그린다) */
export function panelGeo(button: boolean, dial: boolean): THREE.BufferGeometry {
  const m = new Mesher(), px = PIER.panel, pz = z0;
  m.box([62, 94, 2], [px, 136, pz + 1], "#8d96a1");
  m.box([56, 88, 3], [px, 136, pz + 2.2], "#f5f2ea");
  m.box([1.3, 9, 1.3], [px - 5, 186, pz + 1], "#4b5560", { sharp: true });
  m.box([1.3, 9, 1.3], [px + 5, 186, pz + 1], "#c9483a", { sharp: true });
  if (button) m.cyl(11.5, 2.4, [px, PANEL.button, pz + 4.4], "#343a42", { rot: [Math.PI / 2, 0, 0], seg: 24 });
  if (dial) {
    m.cyl(14, 1.6, [px, PANEL.dial, pz + 4.2], "#dfe3e8", { rot: [Math.PI / 2, 0, 0], seg: 28 });
    for (let k = 0; k <= 10; k++) {
      const a = (-135 + k * 27) * (Math.PI / 180), r = 17.5;
      m.box([1.3, k % 5 ? 3 : 5, 0.8], [px + Math.sin(a) * r, PANEL.dial + Math.cos(a) * r, pz + 4], "#5c6875", { rot: [0, 0, -a], sharp: true });
    }
  }
  return m.build();
}

/** 책상 하나 (학생이 -z 쪽에 앉아 +z 를 본다) · 의자 하나 (등받이가 -z) */
function deskGeo(): THREE.BufferGeometry {
  const m = new Mesher();
  m.box([60, 2.6, 45], [0, 70, 0], COL.birch);
  m.box([52, 9, 34], [0, 63, 3], "#f7ecd4");
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.cyl(1.7, 68.6, [sx * 26, 34.3, sz * 18.5], COL.steel, { seg: 8 });
  for (const sx of [-1, 1]) m.box([1.8, 2.4, 37], [sx * 26, 9, 0], COL.steel, { sharp: true });
  // 책 · 공책 (책상마다 같다)
  m.box([17, 1.2, 22], [-12, 71.9, -2], "#fffdf6", { rot: [0, 0.12, 0], sharp: true });
  m.box([16, 1.8, 21], [13, 72.2, 3], COL.pastel[1], { rot: [0, -0.18, 0] });
  return m.build();
}
function chairGeo(): THREE.BufferGeometry {
  const m = new Mesher();
  m.box([36, 3, 35], [0, 41, 0], COL.wood);
  m.box([36, 22, 3], [0, 68, -17], COL.wood);
  for (const sx of [-1, 1]) {
    m.cyl(1.5, 40, [sx * 15.5, 20, 15], COL.steel, { seg: 8 });
    m.cyl(1.5, 80, [sx * 15.5, 40, -17], COL.steel, { seg: 8 });
  }
  return m.build();
}

/** 모둠 책상 자리: 책상 가운데 · 학생이 보는 쪽(yaw) */
const DESKS: { at: [number, number]; yaw: number }[] = [
  // 모둠 가: 마주 보고 앉는다 (x 쪽으로)
  { at: [-82.5, -100], yaw: Math.PI / 2 }, { at: [-82.5, -40], yaw: Math.PI / 2 }, { at: [-37.5, -100], yaw: -Math.PI / 2 }, { at: [-37.5, -40], yaw: -Math.PI / 2 },
  // 모둠 나 · 다: 마주 보고 앉는다 (z 쪽으로)
  { at: [170, -62.5], yaw: 0 }, { at: [230, -62.5], yaw: 0 }, { at: [170, -17.5], yaw: Math.PI }, { at: [230, -17.5], yaw: Math.PI },
  { at: [30, 127.5], yaw: 0 }, { at: [90, 127.5], yaw: 0 }, { at: [30, 172.5], yaw: Math.PI }, { at: [90, 172.5], yaw: Math.PI },
];
/** 그 책상에 앉는 의자 자리 */
export const seatOf = (i: number): { at: [number, number]; yaw: number } => {
  const d = DESKS[i];
  return { at: [d.at[0] - Math.sin(d.yaw) * 44.5, d.at[1] - Math.cos(d.yaw) * 44.5], yaw: d.yaw };
};
export const deskAt = (i: number) => DESKS[i];
export const DESK_COUNT = DESKS.length;

function plankTexture(): THREE.CanvasTexture {
  const tex = canvasTexture(512, 512, (g, w, h) => {
    const rnd = seeded(3), rows = 8, rh = h / rows;
    g.fillStyle = "#e3bd8b"; g.fillRect(0, 0, w, h);
    for (let r = 0; r < rows; r++) {
      let x = -(r % 2) * 150 - rnd() * 60;
      while (x < w) {
        const len = 190 + rnd() * 120, tone = 0.9 + rnd() * 0.16;
        g.fillStyle = `rgb(${Math.round(227 * tone)},${Math.round(187 * tone)},${Math.round(136 * tone)})`;
        g.fillRect(x, r * rh, len, rh);
        g.fillStyle = "rgba(120,80,40,0.28)"; g.fillRect(x + len - 2, r * rh, 2, rh);
        x += len;
      }
      g.fillStyle = "rgba(120,80,40,0.32)"; g.fillRect(0, r * rh, w, 2);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(W / 150, D / 150);
  return tex;
}

function blobTexture(): THREE.CanvasTexture {
  return canvasTexture(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 6, 32, 32, 32);
    gr.addColorStop(0, "rgba(0,0,0,1)"); gr.addColorStop(0.6, "rgba(0,0,0,0.55)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.clearRect(0, 0, 64, 64); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  });
}

/** 가구 밑 그늘 (교실 안은 지붕 그늘 속이라 해 그림자가 없다 — 대신 바닥에 옅은 그늘을 깐다) */
const BLOBS: [number, number, number, number][] = [
  ...DESKS.map((d): [number, number, number, number] => [d.at[0], d.at[1], 86, 86]),
  ...DESKS.map((_, i): [number, number, number, number] => { const s = seatOf(i); return [s.at[0], s.at[1], 56, 56]; }),
  [111, z0 + 26, 560, 70], [-300, -240, 160, 100], [x0 + 22, 210, 70, 150], [-204, z0 + 28, 60, 60],
];

export function Room() {
  const shell = useMemo(shellGeo, []), furn = useMemo(furnitureGeo, []), desk = useMemo(deskGeo, []), chair = useMemo(chairGeo, []);
  const planks = useMemo(plankTexture, []), blob = useMemo(blobTexture, []);
  const floorMat = useMemo(() => { const m = new THREE.MeshStandardMaterial({ map: planks, roughness: 0.78 }); m.userData.outlineParameters = { visible: false }; return m; }, [planks]);
  const blobMat = useMemo(() => new THREE.MeshBasicMaterial({ map: blob, color: "#3a2a1c", transparent: true, opacity: 0.3, depthWrite: false }), [blob]);
  const glassGeo = useMemo(() => {
    const m = new Mesher();
    for (const c of WIN.xs) m.box([WIN.w - 8, WIN.y1 - WIN.y0 - 6, 0.6], [c, (WIN.y0 + WIN.y1) / 2, z0 - 11], "#ffffff", { sharp: true });
    return m.build();
  }, []);
  useEffect(() => () => { for (const x of [shell, furn, desk, chair, planks, blob, floorMat, blobMat, glassGeo]) x.dispose(); }, [shell, furn, desk, chair, planks, blob, floorMat, blobMat, glassGeo]);
  const desks = useRef<THREE.InstancedMesh>(null), chairs = useRef<THREE.InstancedMesh>(null), blobs = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    DESKS.forEach((d, i) => {
      if (desks.current) place(desks.current, i, [d.at[0], 0, d.at[1]], [0, d.yaw, 0]);
      const s = seatOf(i);
      // 빈 의자는 책상에 조금 밀어 넣는다
      if (chairs.current) place(chairs.current, i, [s.at[0], 0, s.at[1]], [0, s.yaw + (i % 4 === 3 ? 0.14 : 0), 0]);
    });
    BLOBS.forEach(([x, z, w, d], i) => { if (blobs.current) place(blobs.current, i, [x, 1.1, z], [-Math.PI / 2, 0, 0], [w, d, 1]); });
    for (const r of [desks, chairs, blobs]) if (r.current) { r.current.instanceMatrix.needsUpdate = true; r.current.computeBoundingSphere(); }
  }, []);
  const P = PAINT();
  return (
    <>
      <mesh geometry={shell} material={P} receiveShadow />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]} material={floorMat} receiveShadow raycast={() => null}><planeGeometry args={[W, D]} /></mesh>
      <mesh geometry={furn} material={P} receiveShadow />
      <instancedMesh ref={desks} args={[desk, P, DESKS.length]} receiveShadow />
      <instancedMesh ref={chairs} args={[chair, P, DESKS.length]} receiveShadow />
      <instancedMesh ref={blobs} args={[undefined, blobMat, BLOBS.length]} renderOrder={2} raycast={() => null}><planeGeometry args={[1, 1]} /></instancedMesh>
      <mesh geometry={glassGeo} material={mat(PAL.glass, { opacity: 0.22, rough: 0.15, side: THREE.DoubleSide })} renderOrder={1} raycast={() => null} />
      <Label text={"오늘의 탐구\n햇빛을 알맞게 들이려면?"} w={250} h={84} at={[x0 + 3.4, 160, -20]} rotY={Math.PI / 2} bg={COL.board} fg="#f4f6ef" weight={600} />
      <Label text={"우리 반 약속\n서로 돕고 함께 배워요"} w={74} h={50} at={[x0 + 0.6, 170, -248]} rotY={Math.PI / 2} bg="#fff3c9" fg="#4a3b22" weight={600} />
      <Label text="빛 센서" w={24} h={8} at={[PIER.gear - 14, 157, z0 + 0.6]} bg="#fffdf6" fg="#3a4654" />
      <Label text="서보 모터" w={30} h={8} at={[PIER.gear, 242, z0 + 0.6]} bg="#fffdf6" fg="#3a4654" />
    </>
  );
}

/** 블라인드 살: 서보가 내린 각도만큼 눕는다 (0 닫힘 · 1 열림). 센 해가 닫힌 살을 비추면 살이 환해진다 */
export function Blind({ live }: { live: Live }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const m = useMemo(() => {
    const x = new THREE.MeshStandardMaterial({ color: COL.slat, roughness: 0.6, emissive: "#ffd79a", emissiveIntensity: 0 });
    x.userData.outlineParameters = { visible: false };
    return x;
  }, []);
  const geo = useMemo(() => new THREE.BoxGeometry(WIN.w + 2, 0.7, PITCH + 0.5), []);
  useEffect(() => () => { m.dispose(); geo.dispose(); }, [m, geo]);
  const last = useRef(-1);
  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    // 살 앞뒤로 새는 햇빛: 해가 세고 살이 닫혀 있을수록 살이 빛을 머금는다
    m.emissiveIntensity = live.sun * (0.12 + 0.3 * (1 - live.open));
    if (Math.abs(live.open - last.current) < 0.0004) return;
    last.current = live.open;
    const tilt = (1 - live.open) * 1.4;
    let i = 0;
    for (let w = 0; w < WIN.xs.length; w++) for (let k = 0; k < SLATS; k++) placeAt(mesh, i++, WIN.xs[w], WIN.y1 - 3 - k * PITCH, z0 + 6, tilt);
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, m, WIN.xs.length * SLATS]} receiveShadow frustumCulled={false} raycast={() => null} />;
}

/** 서보 팔 (창 사이 기둥 위): 내린 각도 그대로 돈다 */
export function ServoHorn({ live }: { live: Live }) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => { if (g.current) g.current.rotation.z = Math.PI / 2 - live.open * Math.PI; });
  const white = mat("#f5f2ea", { rough: 0.5 });
  return (
    <group ref={g} position={[PIER.gear + 5, 262, z0 + 17.6]}>
      <mesh material={white} position={[0, 9, 0]}><boxGeometry args={[4.4, 26, 1.6]} /></mesh>
      <mesh material={mat("#e5533d")} position={[0, 19, 1]}><boxGeometry args={[2.4, 4, 0.8]} /></mesh>
    </group>
  );
}

/** 벽시계 바늘: 지금 시각 */
export function ClockHands() {
  const hands = useRef<(THREE.Group | null)[]>([]);
  // 이곳 시각과 세계 표준시의 차이(초)는 한 번만 잰다 — 매 화면 Date 를 새로 만들지 않는다
  const zone = useMemo(() => new Date().getTimezoneOffset() * 60, []);
  const last = useRef(-1);
  useFrame(() => {
    // 오늘 0시부터 지난 초 (바늘은 1초에 한 번만 움직인다)
    const sec = Math.floor(Date.now() / 1000 - zone) % 86400;
    if (sec === last.current) return;
    last.current = sec;
    const turn = -Math.PI * 2, hour = hands.current[0], minute = hands.current[1], second = hands.current[2];
    if (hour) hour.rotation.x = (((sec / 3600) % 12) / 12) * turn;
    if (minute) minute.rotation.x = (((sec / 60) % 60) / 60) * turn;
    if (second) second.rotation.x = ((sec % 60) / 60) * turn;
  });
  const dark = mat("#2a2f36", { rough: 0.5 }), red = mat(PAL.red, { rough: 0.5 });
  const spec: [V3, THREE.Material, number][] = [[[0.6, 8, 1.6], dark, 0], [[0.6, 12, 1.1], dark, 0.5], [[0.5, 13.5, 0.5], red, 1]];
  return (
    <group position={[x0 + 4, 250, -20]}>
      {spec.map(([size, m, off], k) => (
        <group key={k} ref={(g) => { hands.current[k] = g; }} position={[off * 0.5, 0, 0]}>
          <mesh material={m} position={[0, size[1] / 2 - 1, 0]}><boxGeometry args={size} /></mesh>
        </group>
      ))}
    </group>
  );
}
