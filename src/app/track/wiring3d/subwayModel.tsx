import * as THREE from "three";
import { box, extrude, face, join, LIFT, rect, rounded, type P2 } from "./carModel";
import { Cyl } from "./kit";

/*
 * 지하철 한 칸. 차(carModel.tsx)와 같은 방법으로 짓는다 — 창문 · 문은 옆면에 얹은 얇은 면이라 튀어나오지 않는다.
 * 길이 280 · 폭 124 · 높이 190, 앞이 +x, 선로 윗면이 y = 0, 문턱이 y = 36.
 */
export const SUBWAY_LENGTH = 280;
const L = SUBWAY_LENGTH / 2, W = 124, H = 190;
const DOORS = [-84, 0, 84], WHEELS = [-104, -72, 72, 104];

type Geo = { body: THREE.BufferGeometry; door: THREE.BufferGeometry; glass: THREE.BufferGeometry; dark: THREE.BufferGeometry; band: THREE.BufferGeometry; lamp: THREE.BufferGeometry };
export type SubwayMats = Record<keyof Geo, THREE.Material>;
const cache = new Map<boolean, Geo>();

function build(head: boolean): Geo {
  // 머리 칸은 앞이 비스듬하다: (L, 70) 에서 (L - 38, H)
  const nose = (y: number) => (head ? L - (38 * (y - 70)) / (H - 70) : L);
  const s = new THREE.Shape();
  s.moveTo(-L, 26); s.lineTo(-L, H - 12); s.lineTo(-L + 12, H); s.lineTo(head ? nose(H) : L - 12, H);
  if (!head) s.lineTo(L, H - 12);
  s.lineTo(L, head ? 70 : 26); s.lineTo(L - (head ? 6 : 0), 26); s.lineTo(-L, 26);

  const both = (pts: P2[], lift: number) => [-1, 1].map((z) => face(pts, ([x, y]) => [x, y, z * (W / 2 + lift)], [0, 0, z]));
  const doors = head ? DOORS.slice(0, 2).concat(66) : DOORS;
  const panes: P2[] = head ? [[-132, -108], [-60, -24], [24, 42]] : [[-132, -108], [-60, -24], [24, 60], [108, 132]];
  const tan = 38 / (H - 70), len = Math.hypot(38, H - 70);
  const slope = (z0: number, z1: number, y0: number, y1: number, r: number) =>
    face(rounded(rect(z0, z1, y0, y1), r), ([z, y]) => [nose(y) + ((H - 70) / len) * LIFT, y + (38 / len) * LIFT, z], [1, tan, 0]);
  const flat = (z0: number, z1: number, y0: number, y1: number) => face(rounded(rect(z0, z1, y0, y1), 4), ([z, y]) => [L + LIFT, y, z], [1, 0, 0]);
  return {
    body: extrude(s, W),
    door: join(doors.flatMap((x) => both(rounded(rect(x - 21, x + 21, 36, 154), 4), LIFT))),
    glass: join([
      ...doors.flatMap((x) => [-1, 1].flatMap((k) => both(rounded(rect(x + k * 10 - 7, x + k * 10 + 7, 86, 142), 4), LIFT * 2))),
      ...panes.flatMap(([a, b]) => both(rounded(rect(a, b, 92, 142), 6), LIFT)),
      ...(head ? [slope(-46, 46, 92, 160, 9)] : []),
    ]),
    dark: join([
      box([SUBWAY_LENGTH - 26, 18, W - 34], [0, 20, 0]),
      ...doors.flatMap((x) => both(rect(x - 0.7, x + 0.7, 37, 153), LIFT * 2)),
      ...(head ? [slope(-34, 34, 166, 180, 3)] : []),
      // 칸 사이 통로
      box([14, 118, 62], [-L - 5, 94, 0]),
    ]),
    // 옆구리 띠는 문을 피해 지나간다
    band: join([...both(rect(-L + 7, doors[0] - 21, 62, 76), LIFT), ...both(rect(doors[0] + 21, doors[1] - 21, 62, 76), LIFT), ...both(rect(doors[1] + 21, doors[2] - 21, 62, 76), LIFT), ...both(rect(doors[2] + 21, L - 8, 62, 76), LIFT)]),
    lamp: head ? join([-1, 1].map((z) => flat(Math.min(z * 30, z * 50), Math.max(z * 30, z * 50), 44, 56))) : box([0.1, 0.1, 0.1], [0, 60, 0]),
  };
}

export function SubwayModel({ head = false, mats }: { head?: boolean; mats: SubwayMats }) {
  let g = cache.get(head);
  if (!g) cache.set(head, (g = build(head)));
  return (
    <group>
      <mesh geometry={g.body} material={mats.body} castShadow receiveShadow dispose={null} />
      {(["door", "glass", "dark", "band", "lamp"] as const).map((k) => <mesh key={k} geometry={g[k]} material={mats[k]} dispose={null} />)}
      {WHEELS.flatMap((x) => [-1, 1].map((z) => <Cyl key={`${x}${z}`} r={14} h={9} at={[x, 14, z * 38]} rot={[Math.PI / 2, 0, 0]} mat={mats.dark} seg={18} />))}
      {[-62, 34].map((x) => (
        <mesh key={x} position={[x, H + 5, 0]} material={mats.door} castShadow><boxGeometry args={[58, 10, 66]} /></mesh>
      ))}
    </group>
  );
}
