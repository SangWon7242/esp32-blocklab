import { useLayoutEffect, useRef } from "react";
import * as THREE from "three";

/*
 * 등대 항구가 쓰는 모양 만들기: 울퉁불퉁한 덩어리(바위 · 언덕 · 나뭇잎) · 섬 · 배 몸통 · 지붕,
 * 그리고 같은 모양을 한 번에 여러 개 그리는 <Instances>.
 * 모두 삼각형을 따로따로 가진 모양이라(꼭짓점을 나누지 않는다) 면마다 빛이 달라 보인다 (로우폴리).
 */

export type V3 = [number, number, number];

/** 씨앗이 같으면 늘 같은 수가 나오는 난수 (장면이 열 때마다 달라지지 않게) */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const noOutline = <M extends THREE.Material>(m: M): M => { m.userData.outlineParameters = { visible: false }; return m; };

/** 꼭짓점 색을 그대로 쓰는 재질 (섬 · 배 몸통). 나눠 쓴다 */
export const VCOL = noOutline(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 }));
/** 배 몸통: 페인트라 조금 매끈하다 */
export const VCOL_PAINT = noOutline(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.55 }));

/** 삼각형을 모아 모양 하나로 (면마다 색) */
class Tris {
  pos: number[] = [];
  col: number[] = [];
  private c = new THREE.Color();
  /** center 를 주면 그 점의 바깥쪽을 보게 뒤집는다 */
  tri(a: V3, b: V3, c: V3, color: string, center?: V3) {
    if (center) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const mx = (a[0] + b[0] + c[0]) / 3 - center[0], my = (a[1] + b[1] + c[1]) / 3 - center[1], mz = (a[2] + b[2] + c[2]) / 3 - center[2];
      if (nx * mx + ny * my + nz * mz < 0) [b, c] = [c, b];
    }
    this.pos.push(...a, ...b, ...c);
    this.c.set(color);
    for (let k = 0; k < 3; k++) this.col.push(this.c.r, this.c.g, this.c.b);
  }
  quad(a: V3, b: V3, c: V3, d: V3, color: string, center?: V3) { this.tri(a, b, c, color, center); this.tri(a, c, d, color, center); }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    return g;
  }
}

/** 울퉁불퉁한 덩어리 (반지름 1). detail 0 은 각진 바위, 2 는 둥근 언덕 */
export function blobGeo(detail: number, jitter: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position as THREE.BufferAttribute;
  const r = rng(seed), seen = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    // 같은 자리의 꼭짓점은 같은 만큼 밀어야 틈이 벌어지지 않는다
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    let f = seen.get(k);
    if (f === undefined) seen.set(k, (f = 1 + (r() - 0.5) * 2 * jitter));
    p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f);
  }
  g.computeVertexNormals();
  return g;
}

/** 바닥이 y = 0 인 상자 (크기 1) */
export const UNIT_BOX = (() => { const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0); return g; })();
/** 바닥이 y = 0 인 원기둥 (반지름 1 · 높이 1) */
export const UNIT_CYL = (() => { const g = new THREE.CylinderGeometry(1, 1, 1, 10); g.translate(0, 0.5, 0); return g; })();

/** 박공지붕 (폭 1 · 높이 1 · 길이 1, 용마루가 z 쪽으로 누웠다) */
export const ROOF = (() => {
  const T = new Tris(), A: V3 = [-0.5, 0, 0.5], B: V3 = [0.5, 0, 0.5], C: V3 = [0, 1, 0.5], D: V3 = [-0.5, 0, -0.5], E: V3 = [0.5, 0, -0.5], F: V3 = [0, 1, -0.5];
  T.tri(A, B, C, "#ffffff"); T.tri(E, D, F, "#ffffff");
  T.quad(B, E, F, C, "#ffffff"); T.quad(D, A, C, F, "#ffffff");
  const g = T.build();
  g.deleteAttribute("color");
  return g;
})();

/**
 * 바다에서 솟은 바위섬. 가운데는 평평한 풀밭이고 가장자리는 절벽으로 떨어져 물에 잠긴다.
 * rx · rz 는 물속 끝까지의 반지름, h 는 풀밭 높이.
 */
export function islandGeo(o: { rx: number; rz: number; h: number; seed: number; plateau?: number; top: string[]; side: string[]; low: string }): THREE.BufferGeometry {
  const { rx, rz, h, plateau = 0.42 } = o, rings = 8, seg = 28, r = rng(o.seed), T = new Tris();
  const raw = Array.from({ length: seg }, () => 0.8 + r() * 0.4);
  const edge = raw.map((v, j) => (raw[(j + seg - 1) % seg] + v * 2 + raw[(j + 1) % seg]) / 4);
  const P: V3[][] = [];
  for (let i = 0; i <= rings; i++) {
    const f = i / rings, row: V3[] = [];
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2, rr = f * (1 + (edge[j] - 1) * Math.min(1, f * 1.5)) * (1 + (r() - 0.5) * 0.07);
      let y = h;
      if (f > plateau) {
        const t = (f - plateau) / (1 - plateau);
        y = h * (1 - Math.pow(t, 0.62)) - 80 * t * t + (r() - 0.5) * h * 0.3 * Math.sin(Math.PI * t);
      } else if (i > 0) y = h * (1 + (r() - 0.5) * 0.06);
      row.push([Math.cos(a) * rr * rx, y, Math.sin(a) * rr * rz]);
    }
    P.push(row);
  }
  const center: V3 = [0, -h * 4, 0];
  const paint = (a: V3, b: V3, c: V3) => {
    const cy = (a[1] + b[1] + c[1]) / 3, flat = Math.max(a[1], b[1], c[1]) - Math.min(a[1], b[1], c[1]) < h * 0.12;
    const pick = (list: string[]) => list[Math.floor(r() * list.length)];
    T.tri(a, b, c, cy < 16 ? o.low : flat && cy > h * 0.8 ? pick(o.top) : pick(o.side), center);
  };
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
    const j2 = (j + 1) % seg, a = P[i][j], b = P[i][j2], c = P[i + 1][j2], d = P[i + 1][j];
    if (i > 0) paint(a, b, c);
    paint(a, c, d);
  }
  return T.build();
}

/**
 * 배 몸통 (앞이 +x, 바닥이 y = 0, 갑판이 y = H). 뱃머리로 갈수록 좁아지고 살짝 들린다.
 * 위쪽 띠 · 옆 · 물에 잠기는 바닥 · 갑판을 다른 색으로 칠한다.
 */
export function hullGeo(L: number, B: number, H: number, c: { band: string; side: string; bottom: string; deck: string }): THREE.BufferGeometry {
  const T = new Tris(), N = 12;
  const half = (t: number) => (t < 0.12 ? 0.78 + 0.22 * (t / 0.12) : t < 0.55 ? 1 : Math.max(0.035, Math.pow(Math.cos(((t - 0.55) / 0.45) * Math.PI * 0.5), 0.85)));
  const sheer = (t: number) => H * (1 + 0.32 * Math.pow(Math.max(0, (t - 0.5) / 0.5), 2) + 0.05 * Math.max(0, (0.15 - t) / 0.15));
  // 단면 한 줄: [높이 비율, 폭 비율] 을 위에서 아래로
  const sec: [number, number][] = [[1, 1], [0.78, 1], [0.42, 0.95], [0.14, 0.7], [0, 0.1]];
  const ring = (k: number, side: number): V3[] => {
    const t = k / (N - 1), w = (half(t) * B) / 2, top = sheer(t);
    return sec.map(([fy, fw]): V3 => { const y = fy === 1 ? top : fy * H; return [(t - 0.5) * L + Math.pow(t, 3) * L * 0.05 * (y / H), y, side * w * fw]; });
  };
  const paint = [c.band, c.side, c.side, c.bottom];
  for (let k = 0; k < N - 1; k++) {
    const mid: V3 = [((k + 0.5) / (N - 1) - 0.5) * L, H * 0.5, 0];
    for (const side of [1, -1]) {
      const a = ring(k, side), b = ring(k + 1, side);
      for (let m = 0; m < 4; m++) T.quad(a[m], b[m], b[m + 1], a[m + 1], paint[m], mid);
    }
    const s0 = ring(k, 1), s1 = ring(k + 1, 1), p0 = ring(k, -1), p1 = ring(k + 1, -1);
    T.quad(s0[0], s1[0], p1[0], p0[0], c.deck, [mid[0], -H, 0]);
    T.quad(s0[4], s1[4], p1[4], p0[4], c.bottom, mid);
  }
  const s = ring(0, 1), p = ring(0, -1);
  for (let m = 0; m < 4; m++) T.quad(s[m], s[m + 1], p[m + 1], p[m], m === 0 ? c.band : m === 3 ? c.bottom : c.side, [0, H * 0.5, 0]);
  return T.build();
}

/** 날개를 편 갈매기 (날개 끝이 y = 1 로 들렸다 — y 크기를 바꾸면 날갯짓이 된다) */
export const GULL = (() => {
  const T = new Tris();
  T.tri([0, 0, 0.22], [1, 1, -0.05], [0, 0, -0.2], "#ffffff");
  T.tri([0, 0, -0.2], [-1, 1, -0.05], [0, 0, 0.22], "#ffffff");
  T.tri([-0.07, -0.02, 0.34], [0.07, -0.02, 0.34], [0, -0.02, -0.34], "#ffffff");
  const g = T.build();
  g.deleteAttribute("color");
  return g;
})();

export type Inst = { p: V3; s?: V3 | number; r?: V3; c?: string };

/** 인스턴스 하나의 자리 · 방향 · 크기를 적는다 */
const tmp = new THREE.Object3D(), tmpColor = new THREE.Color();
export function placeInst(m: THREE.InstancedMesh, i: number, it: Inst) {
  tmp.position.set(it.p[0], it.p[1], it.p[2]);
  tmp.rotation.set(it.r?.[0] ?? 0, it.r?.[1] ?? 0, it.r?.[2] ?? 0);
  if (typeof it.s === "number" || it.s === undefined) tmp.scale.setScalar(it.s ?? 1);
  else tmp.scale.set(it.s[0], it.s[1], it.s[2]);
  tmp.updateMatrix();
  m.setMatrixAt(i, tmp.matrix);
}

/** 매 화면 움직이는 인스턴스용: 숫자만 받아 적는다 (객체 · 배열을 새로 만들지 않는다). ry 는 y 축으로 돈 각도 */
export function placeNum(m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0) {
  tmp.position.set(x, y, z);
  tmp.rotation.set(0, ry, 0);
  tmp.scale.set(sx, sy, sz);
  tmp.updateMatrix();
  m.setMatrixAt(i, tmp.matrix);
}

/** 같은 모양 여러 개를 한 번에 그린다 (자리는 처음 한 번만 정한다). c 는 그 하나의 색 — 재질 색은 흰색이어야 한다 */
export function Instances({ geo, material, items, cast = true, receive = true }: { geo: THREE.BufferGeometry; material: THREE.Material; items: readonly Inst[]; cast?: boolean; receive?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    items.forEach((it, i) => {
      placeInst(m, i, it);
      if (it.c) m.setColorAt(i, tmpColor.set(it.c));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [items]);
  return <instancedMesh ref={ref} args={[geo, material, items.length]} castShadow={cast} receiveShadow={receive} raycast={() => null} />;
}

/** 자리 (x, y, z) 에서 y 축으로 rotY 만큼 돈 물건 안의 점 → 장면의 점 */
export function local(at: V3, rotY: number, p: V3): V3 {
  const c = Math.cos(rotY), s = Math.sin(rotY);
  return [at[0] + p[0] * c + p[2] * s, at[1] + p[1], at[2] - p[0] * s + p[2] * c];
}
