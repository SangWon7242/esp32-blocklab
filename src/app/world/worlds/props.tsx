import { ModelBoundary } from "../../track/wiring3d/diorama/ModelBoundary";
import { useGLTF } from "@react-three/drei";
import { Suspense, useMemo } from "react";
import type { Material, Mesh } from "three";
import { modelUrl } from "../../track/wiring3d/diorama/ailab";

/** world_props.glb 의 물건 (cm, 바닥이 y = 0). 만드는 법과 출처: scripts/blender_props.py · public/blocklab/models/CREDITS.md */
export type PropName = "Track" | "Tent" | "FireLogs" | "FireStones" | "Log" | "LogStack" | "Stump";

/** 한 물건의 재질 하나를 장면이 만든 것으로 바꿀 수 있다 (swap: 재질 이름 → 재질) */
function Loaded({ name, swap }: { name: PropName; swap?: Record<string, Material> }) {
  const { nodes } = useGLTF(modelUrl("world_props.glb"));
  const object = useMemo(() => {
    const copy = nodes[name].clone(true);
    copy.traverse((child) => {
      child.castShadow = child.receiveShadow = true;
      const mesh = child as Mesh;
      if (mesh.isMesh) mesh.material = swap?.[(mesh.material as Material).name] ?? mesh.material;
    });
    return copy;
  }, [nodes, name, swap]);
  return <primitive object={object} dispose={null} />;
}

export function Prop(p: { name: PropName; swap?: Record<string, Material> }) {
  return <ModelBoundary url={modelUrl("world_props.glb")}><Suspense fallback={null}><Loaded {...p} /></Suspense></ModelBoundary>;
}
