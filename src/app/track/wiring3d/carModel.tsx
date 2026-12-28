import { type ReactNode, type RefObject } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Cyl } from "./kit";
import { toon } from "./materials";

/*
 * 자동차 모형 하나. 배선 3D · 현장 모형 · 체험 월드가 모두 이것을 쓴다.
 * 길이 380 · 폭 166 · 높이 138(승용) · 176(승합 · 트럭), 앞이 +x, 바닥이 y = 0. 크기는 쓰는 곳에서 scale 로 맞춘다.
 *
 * 창문은 차체에 붙인 상자가 아니라 차체의 기울어진 면 위에 그대로 얹은 얇은 면이다 (면에서 0.6 만 띄운다). 그래서 튀어나오지 않는다.
 */

export type CarKind = "car" | "van" | "truck";
export type CarMats = { body: THREE.Material; glass: THREE.Material; dark: THREE.Material; tire: THREE.Material; hub: THREE.Material; head: THREE.Material; tail: THREE.Material };
export type P2 = [number, number];
type P3 = [number, number, number];

const L = 190, W = 166, BEVEL = 6;
/** 유리 · 등을 차체 면에서 띄우는 두께 */
export const LIFT = 0.6;
const WHEEL_R = 32, ARCH_R = 38, WHEEL_X: P2 = [-110, 114];
/** 차체 어깨 높이 (여기부터 위가 지붕과 창) */
const BELT = 86;
/** 지붕 옆모습: 아래 뒤 · 앞, 위 뒤 · 앞 */
const CABIN = {
  car: { h: 138, base: [-132, 74] as P2, top: [-86, 16] as P2, w: 152 },
  van: { h: 176, base: [-182, 108] as P2, top: [-172, 54] as P2, w: 156 },
};

/** 옆모습을 폭만큼 밀어낸다. 모서리를 둥글려도 겉 크기는 그대로다 */
export function extrude(shape: THREE.Shape, w: number): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shape, { depth: w - BEVEL * 2, bevelEnabled: true, bevelSize: BEVEL, bevelThickness: BEVEL, bevelOffset: -BEVEL, bevelSegments: 3, curveSegments: 14 });
  g.translate(0, 0, -(w - BEVEL * 2) / 2);
  return g;
}

/** 모서리를 둥글린 다각형 */
export function rounded(pts: P2[], r: number): P2[] {
  return pts.flatMap((p, i) => {
    const toward = (q: P2): P2 => {
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.min(r, d / 2) / d;
      return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
    };
    const a = toward(pts[(i + pts.length - 1) % pts.length]), b = toward(pts[(i + 1) % pts.length]);
    return [0, 0.25, 0.5, 0.75, 1].map((t): P2 => [0, 1].map((k) => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * p[k] + t * t * b[k]) as P2);
  });
}

/** 평평한 다각형을 3D 면으로. out 쪽이 겉이다 */
export function face(pts: P2[], to: (p: P2) => P3, out: P3): THREE.BufferGeometry {
  const tris = THREE.ShapeUtils.triangulateShape(pts.map(([x, y]) => new THREE.Vector2(x, y)), []);
  const v = pts.map((p) => new THREE.Vector3(...to(p)));
  const pos: number[] = [];
  const n = new THREE.Vector3(), o = new THREE.Vector3(...out);
  for (const [a, b, c] of tris) {
    n.subVectors(v[b], v[a]).cross(new THREE.Vector3().subVectors(v[c], v[a]));
    for (const p of n.dot(o) >= 0 ? [v[a], v[b], v[c]] : [v[a], v[c], v[b]]) pos.push(p.x, p.y, p.z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
export const rect = (x0: number, x1: number, y0: number, y1: number): P2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

export function box(size: P3, at: P3): THREE.BufferGeometry {
  return new THREE.BoxGeometry(...size).translate(...at);
}
export function join(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const flat = list.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    n.deleteAttribute("uv");
    return n;
  });
  const out = mergeGeometries(flat)!;
  new Set([...list, ...flat]).forEach((g) => g.dispose());
  return out;
}

type CarGeo = { body: THREE.BufferGeometry; glass: THREE.BufferGeometry; dark: THREE.BufferGeometry; head: THREE.BufferGeometry; tail: THREE.BufferGeometry };
const cache = new Map<CarKind, CarGeo>();

function build(kind: CarKind): CarGeo {
  const c = CABIN[kind === "car" ? "car" : "van"];
  // 아래 차체: 트렁크 · 보닛 · 범퍼와 바퀴집
  const s = new THREE.Shape();
  s.moveTo(-L, 34); s.lineTo(-L, 76); s.lineTo(-L + 8, BELT); s.lineTo(c.base[1], BELT); s.lineTo(L - 16, 76); s.lineTo(L, 66); s.lineTo(L, 34); s.lineTo(L - 8, 26);
  for (const x of [WHEEL_X[1], WHEEL_X[0]]) { s.lineTo(x + ARCH_R, 26); s.lineTo(x + ARCH_R, WHEEL_R); s.absarc(x, WHEEL_R, ARCH_R, 0, Math.PI, false); s.lineTo(x - ARCH_R, 26); }
  s.lineTo(-L + 8, 26); s.lineTo(-L, 34);
  // 지붕: 위로 갈수록 좁아진다
  const low = BELT - 8;
  const slope = (k: 0 | 1, y: number) => c.base[k] + ((c.top[k] - c.base[k]) * (y - BELT)) / (c.h - BELT);
  const half = (y: number) => (c.w / 2) * (1 - (0.15 * (y - BELT)) / (c.h - BELT));
  const r = new THREE.Shape();
  r.moveTo(slope(0, low), low); r.lineTo(slope(1, low), low); r.lineTo(c.top[1], c.h); r.lineTo(c.top[0], c.h); r.lineTo(slope(0, low), low);
  const cabin = extrude(r, c.w), p = cabin.getAttribute("position");
  for (let i = 0; i < p.count; i++) p.setZ(i, (p.getZ(i) * half(p.getY(i))) / (c.w / 2));
  cabin.computeVertexNormals();
  const mirrorX = c.base[1] - 16;
  const body = join([extrude(s, W), cabin, ...[-1, 1].map((z) => box([9, 11, 12], [mirrorX, BELT + 9, z * (W / 2 + 1)]))]);

  // 창: 옆 창은 기둥을 사이에 두고 나눈다
  const y0 = BELT + 7, y1 = c.h - 11, gap = 9, post = 4;
  const cuts = kind === "car" ? [-26] : kind === "van" ? [28, -66] : [28];
  const edges = [Infinity, ...cuts, -Infinity];
  const side: P2[][] = [];
  for (let i = 0; i + 1 < edges.length; i++) {
    if (kind === "truck" && i > 0) break; // 트럭의 짐칸은 막혀 있다
    const right = (y: number) => Math.min(slope(1, y) - gap, edges[i] - post), left = (y: number) => Math.max(slope(0, y) + gap, edges[i + 1] + post);
    side.push(rounded([[left(y0), y0], [right(y0), y0], [right(y1), y1], [left(y1), y1]], 7));
  }
  const glass = side.flatMap((pts) => [-1, 1].map((z) => face(pts, ([x, y]) => [x, y, z * (half(y) + LIFT)], [0, 0, z])));
  for (const k of [0, 1] as const) {
    if (k === 0 && kind === "truck") continue;
    // 앞 · 뒤 유리: 기울어진 면 위의 (가로, 높이)
    const dx = c.top[k] - c.base[k], dy = c.h - BELT, d = Math.hypot(dx, dy), out = k ? 1 : -1;
    const nx = (out * dy) / d, ny = (-out * dx) / d;
    const w0 = half(y0) - 12, w1 = half(y1) - 12;
    glass.push(face(rounded([[-w0, y0], [w0, y0], [w1, y1], [-w1, y1]], 9), ([z, y]) => [slope(k, y) + nx * LIFT, y + ny * LIFT, z], [nx, ny, 0]));
  }

  // 검은 선과 그릴 · 바닥
  const line = (x: number, a: number, b: number) => [-1, 1].map((z) => face(rect(x - 0.8, x + 0.8, a, b), ([u, v]) => [u, v, z * (W / 2 + 0.4)], [0, 0, z]));
  const handle = (x: number) => [-1, 1].map((z) => box([15, 3.4, 3], [x, 73, z * (W / 2)]));
  const front = (z0: number, z1: number, a: number, b: number) => face(rounded(rect(z0, z1, a, b), 4), ([z, y]) => [L + LIFT, y, z], [1, 0, 0]);
  const rear = (z0: number, z1: number, a: number, b: number) => face(rounded(rect(z0, z1, a, b), 4), ([z, y]) => [-L - LIFT, y, z], [-1, 0, 0]);
  const dark = join([
    box([L * 1.8, 34, W - 56], [0, 38, 0]),
    ...line(mirrorX - 4, 34, BELT - 7), ...line(kind === "car" ? -26 : 28, 34, BELT - 7), ...(kind === "car" ? line(-68, 72, BELT - 7) : []),
    ...handle(kind === "car" ? -10 : 42), ...(kind === "car" ? handle(-54) : []),
    front(-36, 36, 48, 61), front(-60, 60, 35.5, 42), rear(-60, 60, 35.5, 42),
  ]);
  const head = join([-1, 1].map((z) => front(Math.min(z * 44, z * 74), Math.max(z * 44, z * 74), 48, 62)));
  const tail = join([-1, 1].map((z) => rear(Math.min(z * 46, z * 74), Math.max(z * 46, z * 74), 54, 69)));
  return { body, glass: join(glass), dark, head, tail };
}

/** 모양은 한 번만 만들어 모든 차가 나눠 쓴다 */
export function carGeometry(kind: CarKind = "car"): CarGeo {
  let g = cache.get(kind);
  if (!g) cache.set(kind, (g = build(kind)));
  return g;
}

export const carHeight = (kind: CarKind) => CABIN[kind === "car" ? "car" : "van"].h;

export function CarModel({ kind = "car", mats, wheels, children }: { kind?: CarKind; mats: CarMats; wheels?: RefObject<(THREE.Group | null)[]>; children?: ReactNode }) {
  const g = carGeometry(kind);
  return (
    <group>
      <mesh geometry={g.body} material={mats.body} castShadow receiveShadow dispose={null} />
      <mesh geometry={g.glass} material={mats.glass} dispose={null} />
      <mesh geometry={g.dark} material={mats.dark} dispose={null} />
      <mesh geometry={g.head} material={mats.head} dispose={null} />
      <mesh geometry={g.tail} material={mats.tail} dispose={null} />
      {[-1, 1].flatMap((sz, a) => WHEEL_X.map((x, b) => (
        <group key={`${sz}${x}`} position={[x, WHEEL_R, sz * (W / 2 - 12)]} ref={(w) => { if (wheels) wheels.current[a * 2 + b] = w; }}>
          <Cyl r={WHEEL_R} h={24} at={[0, 0, 0]} rot={[Math.PI / 2, 0, 0]} mat={mats.tire} seg={22} />
          <Cyl r={17} h={25.6} at={[0, 0, 0]} rot={[Math.PI / 2, 0, 0]} mat={mats.hub} seg={6} />
        </group>
      )))}
      {children}
    </group>
  );
}

/** 배선 3D · 현장 모형의 만화풍 재질 */
export function toyCarMats(color: string): CarMats {
  return {
    body: toon(color), glass: toon("#2f4a63", { outline: false }), dark: toon("#343a40", { outline: false }), tire: toon("#212529"), hub: toon("#dee2e6", { outline: false }),
    head: toon("#fff3bf", { emissive: "#ffd43b", emissiveIntensity: 0.6, outline: false }), tail: toon("#c92a2a", { emissive: "#c92a2a", emissiveIntensity: 0.4, outline: false }),
  };
}
