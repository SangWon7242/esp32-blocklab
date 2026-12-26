import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mat } from "../../kit";

/*
 * 같은 모양을 한 번에 그리는 조각 (상자 · 둥근 기둥 · 나뭇잎 덩이).
 * 가게 · 길 · 선반의 물건처럼 수가 많은 것은 색만 다른 한 묶음으로 그려 draw call 을 아낀다.
 */

type V3 = [number, number, number];
/** p 가운데 자리 · s 크기 · c 색 · r 돌린 각 */
export type Piece = { p: V3; s: V3; c: string; r?: V3 };

const BOX = new THREE.BoxGeometry(1, 1, 1);
const ROUND = new THREE.CylinderGeometry(0.5, 0.5, 1, 14);
const BLOB = new THREE.IcosahedronGeometry(0.5, 0);
const RING = new THREE.TorusGeometry(0.5, 0.036, 6, 22);
const SHAPES = { box: BOX, round: ROUND, blob: BLOB, ring: RING } as const;

/** 재질 종류: solid 보통 · glass 유리 · lit 스스로 빛나는 것 (등 · 화면) · leaf 나뭇잎 */
type Kind = "solid" | "glass" | "lit" | "leaf";
const LIT = new THREE.MeshBasicMaterial({ color: "#ffffff" });
LIT.userData.outlineParameters = { visible: false };
function material(kind: Kind): THREE.Material {
  if (kind === "glass") return mat("#ffffff", { opacity: 0.34, rough: 0.08, metal: 0.1 });
  if (kind === "lit") return LIT;
  if (kind === "leaf") return mat("#ffffff", { flat: true, rough: 0.95 });
  return mat("#ffffff", { rough: 0.84 });
}

export function Pieces({ items, shape = "box", kind = "solid", cast = false }: { items: Piece[]; shape?: keyof typeof SHAPES; kind?: Kind; cast?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const m = useMemo(() => material(kind), [kind]);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const o = new THREE.Object3D(), col = new THREE.Color();
    items.forEach((it, k) => {
      o.position.set(...it.p);
      o.scale.set(...it.s);
      o.rotation.set(...(it.r ?? [0, 0, 0]));
      o.updateMatrix();
      mesh.setMatrixAt(k, o.matrix);
      mesh.setColorAt(k, col.set(it.c));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);
  return <instancedMesh ref={ref} args={[SHAPES[shape], m, items.length]} castShadow={cast} receiveShadow={kind === "solid"} raycast={() => null} />;
}

/** 0~1 고른 수 (장면이 열 때마다 같은 모습이 되게 씨앗으로 만든다) */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
