import { useEffect, useMemo } from "react";
import { type ThreeEvent } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import type { Scene3D } from "@/track/wiring3d";
import { BB_H, type Layout } from "./layout";
import { noOutline } from "./materials";

/*
 * 브레드보드 3D — 선생님이 모델링한 400칸 브레드보드(public/blocklab/models/breadboard_400.glb, mm, 30열 · a~j · 위아래 + − 줄) 그대로.
 *
 * 배선도(scripts/wiring/parts.mjs breadboard)가 이 모델과 같은 실물 비율로 그린다(2.54mm = 구멍 간격). 그래서 모델을 자르거나 늘이지 않고
 * 1열 · a 줄 구멍을 배선도 구멍에 맞춰 같은 배율로 놓기만 한다. + − 줄 색(위 바깥 + · 아래 안쪽 +)도 배선도와 같다.
 * 열 번호만 다르다: 모델은 왼쪽이 30, 배선도 · 수업 글은 왼쪽이 1 — 번호 글자를 열마다 옮겨 배선도와 같게(왼쪽 1 → 오른쪽 30) 놓는다.
 * + − 줄만 있는 띠(배선도 railStrip — 실물에서 떼어 낸 전원 줄)는 모델의 위쪽 + − 줄 띠만 잘라 쓴다.
 * 이 모양이 아닌 보드(예전 배선도)는 손으로 그린 브레드보드 그대로.
 */
export const BREADBOARD_GLB_URL = `${import.meta.env.BASE_URL ?? "/"}blocklab/models/breadboard_400.glb`;

type BB = Scene3D["breadboards"][number];

/** 모델 치수(mm): 1열 x · a 줄 y(+ 가 위 = 먼 쪽) · 위 + − 줄 · 띠를 자를 높이 · 열 번호 줄 · 윗면 높이 */
const M = { col1: -36.83, rail1: -35.56, rowA: 13.97, railTOut: 23.85, stripCut: 18.1, numTop: 15.9, numBot: -16.8, h: 8.5 } as const;
const PITCH_MM = 2.54;

function full(bb: BB) {
  const xs = [...new Set(bb.holes.map(([x]) => x))].sort((a, b) => a - b);
  const ys = [...new Set(bb.holes.map(([, y]) => y))].sort((a, b) => a - b);
  return { xs, ys, pitch: xs.length > 1 ? xs[1] - xs[0] : 0 };
}

/** + − 줄만 있는 띠: 구멍 a~j 없이 줄 둘, 실물처럼 25구멍 */
function strip(bb: BB) {
  if (bb.holes.length > 0 || bb.rails.length !== 2) return null;
  const rails = [...bb.rails].sort((a, b) => a.y - b.y);
  const xs = rails[0].xs;
  if (xs.length !== 25 || rails[1].xs.length !== 25) return null;
  return { x0: xs[0], y0: rails[0].y, pitch: xs[1] - xs[0] };
}

/** 이 브레드보드를 모델로 그릴 수 있나 (배선도가 실물 400칸 모양으로 그린 것) */
export function canUseGlbBreadboard(bb: BB): boolean {
  if (strip(bb)) return true;
  const { xs, ys, pitch } = full(bb);
  return bb.holes.length === 300 && xs.length === 30 && ys.length === 10 && pitch > 0 && bb.rails.length === 4;
}

export function BreadboardGlbBody({ bb, L, onPointerMove, onPointerOut }: {
  bb: BB; L: Layout;
  onPointerMove: (e: ThreeEvent<PointerEvent>) => void; onPointerOut: () => void;
}) {
  const gltf = useGLTF(BREADBOARD_GLB_URL);

  const meshes = useMemo(() => {
    const st = strip(bb);
    const f = st ? null : full(bb);
    const pitch = st ? st.pitch : f!.pitch;
    const k = pitch / PITCH_MM; // px / mm
    // 모델 (x, y) mm → 배선도 (x, y) px. 띠는 위 + 줄을 띠의 + 줄에
    const X = st ? (mx: number) => st.x0 + (mx - M.rail1) * k : (mx: number) => f!.xs[0] + (mx - M.col1) * k;
    const Y = st ? (my: number) => st.y0 + (M.railTOut - my) * k : (my: number) => f!.ys[0] + (M.rowA - my) * k;
    const hs = BB_H / M.h;

    const root = gltf.scene.children[0] ?? gltf.scene;
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const rel = new THREE.Matrix4();
    const out: THREE.Mesh[] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      rel.multiplyMatrices(inv, m.matrixWorld);
      const g = m.geometry.clone();
      g.applyMatrix4(rel);
      g.computeBoundingBox();
      const bbox = g.boundingBox!;
      const cx = (bbox.min.x + bbox.max.x) / 2, cy = (bbox.min.y + bbox.max.y) / 2;
      const isBody = m.name === "Breadboard";
      // 띠: 위 + − 줄 띠 밖의 글자 · 선은 버리고, 기판은 자를 높이로 눌러 잘라 낸다
      if (st && !isBody && cy < M.stripCut) { g.dispose(); return; }
      // 열 번호 글자: 모델은 왼쪽이 30 — 열 i(0부터)의 번호(30 − i)를 열 29 − i 로 옮겨 왼쪽 1 → 오른쪽 30 으로
      let dx = 0;
      if (!isBody && /^Label/.test(m.name) && (Math.abs(cy - M.numTop) < 0.6 || Math.abs(cy - M.numBot) < 0.6)) {
        const i = Math.round((cx - M.col1) / PITCH_MM);
        if (i >= 0 && i < 30) dx = (29 - 2 * i) * PITCH_MM;
      }
      const pos = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) + dx;
        const y = st && isBody ? Math.max(M.stripCut, pos.getY(i)) : pos.getY(i);
        const z = pos.getZ(i);
        pos.setXYZ(i, L.X(X(x)), Math.max(0, z) * hs + (isBody ? 0 : 0.05), L.Z(Y(y)));
      }
      pos.needsUpdate = true;
      g.computeVertexNormals();
      g.computeBoundingBox();
      g.computeBoundingSphere();
      const mats = (Array.isArray(m.material) ? m.material : [m.material]).map((mat) => noOutline(mat));
      const mesh = new THREE.Mesh(g, mats.length === 1 ? mats[0] : mats);
      mesh.castShadow = isBody;
      mesh.receiveShadow = true;
      out.push(mesh);
    });
    return out;
  }, [gltf, bb, L]);
  useEffect(() => () => { for (const m of meshes) m.geometry.dispose(); }, [meshes]);

  return (
    <group onPointerMove={onPointerMove} onPointerOut={onPointerOut}>
      {meshes.map((m) => <primitive key={m.uuid} object={m} />)}
    </group>
  );
}
