import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { extrude, join } from "../../../track/wiring3d/carModel";
import { canvasTexture } from "../../../track/wiring3d/materials";
import { mat } from "../../kit";
import type { Pos } from "./kit";

/*
 * 가구와 가게 물건을 짓는 모양: 푹신한 상자 · 돌려 깎은 그릇 · 한 덩어리로 묶은 작은 상자들 · 그림 판.
 * 같은 모양은 한 번만 만들어 나눠 쓴다 (장면을 닫아도 남겨 둔다).
 */
const cache = new Map<string, THREE.BufferGeometry>();
function once(key: string, build: () => THREE.BufferGeometry) {
  let g = cache.get(key);
  if (!g) cache.set(key, (g = build()));
  return g;
}
type Skin = { c?: string; m?: THREE.Material };
const skin = ({ c = "#ffffff", m }: Skin) => m ?? mat(c);

/** 모서리가 둥근 상자 (이불 · 쿠션 · 빵 · 여행 가방). r: 모서리 반지름 */
export function Soft({ p, d, r = 5, rot, ...look }: { p: Pos; d: Pos; r?: number; rot?: Pos } & Skin) {
  const round = Math.min(r, Math.min(...d) / 2 - 0.05);
  const g = once(`soft|${d}|${round}`, () => new RoundedBoxGeometry(...d, 5, round));
  return <mesh geometry={g} position={p} rotation={rot} material={skin(look)} castShadow receiveShadow dispose={null} />;
}

/** 옆모습 [반지름, 높이] 을 한 바퀴 돌린 모양 (컵 · 갓 · 받침). 아래에서 위로 적는다 */
export function Turn({ p, pts, rot, seg = 28, ...look }: { p: Pos; pts: [number, number][]; rot?: Pos; seg?: number } & Skin) {
  const g = once(`turn|${pts}|${seg}`, () => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg));
  return <mesh geometry={g} position={p} rotation={rot} material={skin(look)} castShadow receiveShadow dispose={null} />;
}

export type Piece = { p: Pos; d: Pos; rot?: Pos };
/** 같은 색 상자 여럿을 한 덩어리로 (책 · 살 · 선반). 상자마다 따로 그리지 않아 가볍다 */
export function Bunch({ of, ...look }: { of: Piece[] } & Skin) {
  const g = once("bunch|" + JSON.stringify(of), () =>
    join(of.map(({ p, d, rot = [0, 0, 0] }) => new THREE.BoxGeometry(...d).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot))).translate(...p))),
  );
  return <mesh geometry={g} material={skin(look)} castShadow receiveShadow dispose={null} />;
}

/** 옆모습 [x, y] 를 두께 w 로 민 판 (가운데가 z = 0). flat: 모서리를 깎지 않는다 */
export function Cut({ pts, w, p = [0, 0, 0], rot, flat = false, ...look }: { pts: [number, number][]; w: number; p?: Pos; rot?: Pos; flat?: boolean } & Skin) {
  const g = once(`cut|${pts}|${w}|${flat}`, () => {
    const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    return flat ? new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2) : extrude(s, w);
  });
  return <mesh geometry={g} position={p} rotation={rot} material={skin(look)} castShadow receiveShadow dispose={null} />;
}

/** 그림을 그린 판 (빛을 받는 종이). onMaterial 을 주면 스스로 빛나는 화면이 되고, 처음에는 꺼져 있다 (color 로 밝힌다) */
export function Painted({ p, w, h, paint, rot, onMaterial }: { p: Pos; w: number; h: number; paint: (g: CanvasRenderingContext2D, w: number, h: number) => void; rot?: Pos; onMaterial?: (m: THREE.MeshBasicMaterial) => void }) {
  const [tex, m] = useMemo(() => {
    const t = canvasTexture(768, (768 * h) / w, paint);
    const x = onMaterial ? new THREE.MeshBasicMaterial({ map: t, color: "#000000" }) : new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 });
    x.userData.outlineParameters = { visible: false };
    return [t, x];
    // 그림은 처음 한 번만 그린다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, h]);
  useEffect(() => {
    if (m instanceof THREE.MeshBasicMaterial) onMaterial?.(m);
    return () => { tex.dispose(); m.dispose(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tex, m]);
  return <mesh position={p} rotation={rot} material={m} receiveShadow raycast={() => null}><planeGeometry args={[w, h]} /></mesh>;
}
