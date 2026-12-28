import type { RefObject } from "react";
import * as THREE from "three";
import { box, extrude, face, join, LIFT, rect, rounded, type CarMats, type P2 } from "./carModel";
import { Cyl } from "./kit";

/*
 * 마을버스 모형. 차(carModel.tsx)와 같은 방법으로 짓는다 — 창문은 차체 면에 얹은 얇은 면이라 튀어나오지 않는다.
 * 길이 640 · 폭 212 · 높이 272, 앞이 +x, 타는 문은 오른쪽(+z), 바닥이 y = 0. 크기는 쓰는 곳에서 맞춘다.
 */
const L = 320, W = 212, H = 272, WHEEL_R = 46, ARCH_R = 55;
const WHEEL_X: P2 = [-190, 142];

type BusGeo = { body: THREE.BufferGeometry; glass: THREE.BufferGeometry; dark: THREE.BufferGeometry; head: THREE.BufferGeometry; tail: THREE.BufferGeometry; band: THREE.BufferGeometry };
let geo: BusGeo | undefined;

function build(): BusGeo {
  const s = new THREE.Shape();
  s.moveTo(-L, 52); s.lineTo(-L, H - 16); s.lineTo(-L + 16, H); s.lineTo(L - 34, H); s.lineTo(L, H - 26); s.lineTo(L, 52); s.lineTo(L - 12, 36);
  for (const x of [WHEEL_X[1], WHEEL_X[0]]) { s.lineTo(x + ARCH_R, 36); s.lineTo(x + ARCH_R, WHEEL_R); s.absarc(x, WHEEL_R, ARCH_R, 0, Math.PI, false); s.lineTo(x - ARCH_R, 36); }
  s.lineTo(-L + 12, 36); s.lineTo(-L, 52);

  const flank = (pts: P2[], z: number, lift = LIFT) => face(pts, ([x, y]) => [x, y, z * (W / 2 + lift)], [0, 0, z]);
  const nose = (z0: number, z1: number, y0: number, y1: number, r = 6) => face(rounded(rect(z0, z1, y0, y1), r), ([z, y]) => [L + LIFT, y, z], [1, 0, 0]);
  const rear = (z0: number, z1: number, y0: number, y1: number, r = 6) => face(rounded(rect(z0, z1, y0, y1), r), ([z, y]) => [-L - LIFT, y, z], [-1, 0, 0]);
  const pane = (x0: number, x1: number, y0 = 138, y1 = 226) => rounded(rect(x0, x1, y0, y1), 9);
  const row = [-300, -208, -116, -24, 68, 160].map((x) => [x, x + 84] as const);
  const glass = join([
    ...row.map(([a, b]) => flank(pane(a, b), -1)), flank(pane(252, 306), -1),
    // 타는 쪽은 앞바퀴 앞이 문이다
    ...row.slice(0, -1).map(([a, b]) => flank(pane(a, b), 1)), flank(pane(160, 200), 1),
    flank(pane(212, 254, 58), 1), flank(pane(260, 302, 58), 1),
    nose(-90, 90, 122, 216, 14), rear(-78, 78, 150, 224, 12),
  ]);
  const dark = join([
    box([L * 1.86, 40, W - 62], [0, 50, 0]),
    nose(-66, 66, 222, 242, 4), nose(-52, 52, 56, 74), rear(-62, 62, 56, 72),
    ...[-1, 1].map((z) => box([10, 30, 16], [L - 14, 190, z * (W / 2 + 7)])),
  ]);
  // 옆구리 띠: 바퀴집 위로 지나간다
  const band = join([flank(rect(-L + 6, L - 6, 108, 126), -1, 0.5), flank(rect(-L + 6, 206, 108, 126), 1, 0.5)]);
  return {
    body: extrude(s, W), glass, dark, band,
    head: join([-1, 1].map((z) => nose(Math.min(z * 62, z * 94), Math.max(z * 62, z * 94), 80, 100))),
    tail: join([-1, 1].map((z) => rear(Math.min(z * 66, z * 94), Math.max(z * 66, z * 94), 86, 122))),
  };
}

export function BusModel({ mats, band, wheels }: { mats: CarMats; band: THREE.Material; wheels?: RefObject<(THREE.Group | null)[]> }) {
  const g = (geo ??= build());
  return (
    <group>
      <mesh geometry={g.body} material={mats.body} castShadow receiveShadow dispose={null} />
      <mesh geometry={g.band} material={band} dispose={null} />
      <mesh geometry={g.glass} material={mats.glass} dispose={null} />
      <mesh geometry={g.dark} material={mats.dark} dispose={null} />
      <mesh geometry={g.head} material={mats.head} dispose={null} />
      <mesh geometry={g.tail} material={mats.tail} dispose={null} />
      {[-1, 1].flatMap((sz, a) => WHEEL_X.map((x, b) => (
        <group key={`${sz}${x}`} position={[x, WHEEL_R, sz * (W / 2 - 17)]} ref={(w) => { if (wheels) wheels.current[a * 2 + b] = w; }}>
          <Cyl r={WHEEL_R} h={32} at={[0, 0, 0]} rot={[Math.PI / 2, 0, 0]} mat={mats.tire} seg={26} />
          <Cyl r={25} h={33.4} at={[0, 0, 0]} rot={[Math.PI / 2, 0, 0]} mat={mats.hub} seg={8} />
        </group>
      )))}
    </group>
  );
}
