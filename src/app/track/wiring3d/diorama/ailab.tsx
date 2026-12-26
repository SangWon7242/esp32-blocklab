import { useEffect, useMemo, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { canvasTexture, noOutline } from "../materials";
import { useViewerApi, type ViewerState } from "../store";

/*
 * 피지컬 AI 현장 모형이 함께 쓰는 것 (51~53장): SolidCraft 로 만든 실물 모델(public/blocklab/models/, mm, Z 위)을 부품 이름으로
 * 꺼내 쓰는 훅과, 화면에 「AI 눈」 이 본 것을 그리는 노트북(laptop_webcam.glb).
 */

const BASE = `${import.meta.env.BASE_URL ?? "/"}blocklab/models/`;
export const modelUrl = (file: string) => `${BASE}${file}`;
export const LAPTOP_URL = modelUrl("laptop_webcam.glb");

export type V3 = [number, number, number];
/** 모델(mm, Z 위) → 장면(Y 위): x 그대로, 모델 z → 위, 모델 −y → 앞(+z) */
export const Z_UP_TO_Y_UP: V3 = [-Math.PI / 2, 0, 0];

/** 모델의 부품(바디)을 이름 → 복제본으로 (외곽선 끔, 그림자) */
export function useModelParts(url: string): Map<string, THREE.Object3D> {
  const gltf = useGLTF(url);
  return useMemo(() => {
    const root = gltf.scene.children[0] ?? gltf.scene;
    const out = new Map<string, THREE.Object3D>();
    for (const child of root.children) {
      const c = child.clone(true);
      c.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = true;
        m.receiveShadow = true;
        (Array.isArray(m.material) ? m.material : [m.material]).forEach((mat) => noOutline(mat));
      });
      out.set(child.name, c);
    }
    return out;
  }, [gltf]);
}

/**
 * 부품의 재질을 제 것으로 떼어 내 돌려준다 (모델 재질은 복제본끼리 함께 쓰므로 그대로 바꾸면 다른 곳까지 빛난다).
 * 처음 부를 때 한 번만 떼고(userData.ownMaterial) 그 뒤로는 같은 것을 준다 — 그리는 중(useFrame)에 불러도 된다.
 */
export function ownMaterial(part: THREE.Object3D | undefined): THREE.MeshStandardMaterial | null {
  let mat: THREE.MeshStandardMaterial | null = null;
  part?.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || mat) return;
    if (!m.userData.ownMaterial) {
      const src = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
      m.material = noOutline(src.clone());
      m.userData.ownMaterial = true;
    }
    mat = m.material as THREE.MeshStandardMaterial;
  });
  return mat;
}

export type ScreenPaint = (g: CanvasRenderingContext2D, w: number, h: number, s: ViewerState) => void;

/**
 * 웹캠 노트북. 화면에 paint 가 그린 것을 띄운다. signature 가 바뀔 때만 다시 그린다(입력 · 출력이 바뀔 때).
 * 화면 가운데(모델 mm): 앞면 y ≈ 125, z ≈ 117, 18° 뒤로 젖힘. 화면 크기 276 × 184 mm
 */
export function AiLaptop({ at, rotY = 0, s, signature, paint, title = "AI 눈" }: { at: V3; rotY?: number; s: number; signature: (st: ViewerState) => string; paint: ScreenPaint; title?: string }) {
  const keys = useMemo(() => canvasTexture(532, 192, (g) => {
    g.fillStyle = "#68737d";
    g.fillRect(0, 0, 532, 192);
    g.fillStyle = "#18222f";
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 14; col++) {
        const space = row === 5 && col === 4;
        g.fillRect(38 * col + 2, 32 * row + 2, space ? 224 : 34, 28);
        if (space) col += 5;
      }
    }
  }), []);
  useEffect(() => () => keys.dispose(), [keys]);
  const parts = useModelParts(LAPTOP_URL);
  const api = useViewerApi();
  const canvas = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 384;
    c.height = 256;
    return c;
  }, []);
  const tex = useMemo(() => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [canvas]);
  const mat = useMemo(() => noOutline(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })), [tex]);
  useEffect(() => () => { tex.dispose(); mat.dispose(); }, [tex, mat]);
  const shown = useRef<string | null>(null);
  useFrame(() => {
    const st = api.getState();
    const sig = signature(st);
    if (sig === shown.current) return;
    shown.current = sig;
    const g = canvas.getContext("2d");
    if (!g) return;
    g.fillStyle = "#101820";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = "#e9ecef";
    g.font = "bold 26px sans-serif";
    g.textAlign = "left";
    g.fillText(title, 20, 38);
    paint(g, canvas.width, canvas.height, st);
    tex.needsUpdate = true;
    st.invalidate();
  });
  return (
    <group position={at} rotation={[0, rotY, 0]}>
      <group rotation={Z_UP_TO_Y_UP} scale={s}>
        <mesh position={[0, 30, 16.6]} receiveShadow>
          <planeGeometry args={[266, 96]} />
          <meshStandardMaterial map={keys} roughness={.6} />
        </mesh>
        <mesh position={[0, -61, 16.5]}>
          <planeGeometry args={[100, 62]} />
          <meshStandardMaterial color="#97a1ac" metalness={.32} />
        </mesh>
        {[...parts.values()].map((m) => <primitive key={m.uuid} object={m} />)}
      </group>
      <mesh position={[0, 117.2 * s + 0.4, -125.1 * s + 0.6]} rotation={[-(18 * Math.PI) / 180, 0, 0]} material={mat}>
        <planeGeometry args={[270 * s, 178 * s]} />
      </mesh>
    </group>
  );
}

/** 화면에 높이 막대 하나 (0~100) */
export function drawBar(g: CanvasRenderingContext2D, x: number, y: number, label: string, value: number, color: string) {
  g.fillStyle = "#adb5bd";
  g.font = "18px sans-serif";
  g.textAlign = "left";
  g.fillText(label, x, y + 15);
  g.fillStyle = "#2b3440";
  g.fillRect(x + 78, y, 200, 18);
  g.fillStyle = color;
  g.fillRect(x + 78, y, 2 * Math.max(0, Math.min(100, value)), 18);
  g.fillStyle = "#ffffff";
  g.font = "bold 18px sans-serif";
  g.textAlign = "right";
  g.fillText(String(value), x + 330, y + 15);
}
