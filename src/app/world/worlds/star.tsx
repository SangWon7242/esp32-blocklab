import { useMemo } from "react";
import * as THREE from "three";
import { mat } from "../kit";

let shared: THREE.ExtrudeGeometry | null = null;
/** 다섯 모 별 (반지름 10, 두께 5). 모든 별이 한 모양을 나눠 쓴다 */
function starGeometry() {
  if (shared) return shared;
  const shape = new THREE.Shape();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 4.6 : 10;
    if (i) shape.lineTo(Math.cos(a) * r, Math.sin(a) * r); else shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  shared = new THREE.ExtrudeGeometry(shape, { depth: 3, bevelEnabled: true, bevelSize: 1, bevelThickness: 1, bevelSegments: 1 });
  shared.translate(0, 0, -1.5);
  return shared;
}
export function Star({ s = 1 }: { s?: number }) {
  const geometry = useMemo(starGeometry, []);
  return <mesh geometry={geometry} scale={s} material={mat("#ffc51f", { emissive: "#ff9d00", glow: 0.55 })} castShadow dispose={null} />;
}
