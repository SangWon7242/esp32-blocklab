import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { extrude, join } from "./carModel";

/*
 * 물건을 짓는 모양: 푹신한 상자 · 돌려 깎은 그릇 · 한 덩어리로 묶은 작은 상자들 · 옆모습을 민 판.
 * 배선 3D 의 부품과 체험 월드의 가구가 함께 쓴다. 같은 모양은 한 번만 만들어 나눠 쓴다 (장면을 닫아도 남겨 둔다).
 */
export type Pos = [number, number, number];
type Common = { p?: Pos; rot?: Pos; m: THREE.Material; cast?: boolean };
const cache = new Map<string, THREE.BufferGeometry>();
export function once(key: string, build: () => THREE.BufferGeometry) {
  let g = cache.get(key);
  if (!g) cache.set(key, (g = build()));
  return g;
}
export function Solid({ g, p, rot, m, cast = true }: Common & { g: THREE.BufferGeometry }) {
  return <mesh geometry={g} position={p} rotation={rot} material={m} castShadow={cast} receiveShadow dispose={null} />;
}

/** 모서리가 둥근 상자. r: 모서리 반지름 */
export function Soft({ d, r = 5, ...rest }: Common & { d: Pos; r?: number }) {
  const round = Math.min(r, Math.min(...d) / 2 - 0.05);
  return <Solid g={once(`soft|${d}|${round}`, () => new RoundedBoxGeometry(...d, 5, round))} {...rest} />;
}

/** 옆모습 [반지름, 높이] 을 한 바퀴 돌린 모양. 아래에서 위로 적는다 */
export function Turn({ pts, seg = 28, ...rest }: Common & { pts: [number, number][]; seg?: number }) {
  return <Solid g={once(`turn|${pts}|${seg}`, () => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg))} {...rest} />;
}

export type Piece = { p: Pos; d: Pos; rot?: Pos };
/** 같은 재질 상자 여럿을 한 덩어리로. 상자마다 따로 그리지 않아 가볍다 */
export function Bunch({ of, ...rest }: Common & { of: Piece[] }) {
  const g = once("bunch|" + JSON.stringify(of), () =>
    join(of.map(({ p, d, rot = [0, 0, 0] }) => new THREE.BoxGeometry(...d).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot))).translate(...p))),
  );
  return <Solid g={g} {...rest} />;
}

/** 옆모습 [x, y] 를 두께 w 로 민 판 (가운데가 z = 0). flat: 모서리를 깎지 않는다 */
export function Cut({ pts, w, flat = false, ...rest }: Common & { pts: [number, number][]; w: number; flat?: boolean }) {
  const g = once(`cut|${pts}|${w}|${flat}`, () => {
    const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    return flat ? new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2) : extrude(s, w);
  });
  return <Solid g={g} {...rest} />;
}
