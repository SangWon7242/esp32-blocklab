import { ModelBoundary } from "./ModelBoundary";
import { useGLTF } from "@react-three/drei";
import { Suspense, useMemo } from "react";
import { modelUrl } from "./ailab";

type ModelName = "Library" | "Chick" | "Nursery" | "Harbor" | "Classroom" | "Reading" | "Gym"
  | "Memory" | "Orbit" | "Sprint" | "Pulse" | "Reflex" | "WalkerCoat" | "Grip" | "Leg" | "Hood";

function Assembly({ name }: { name: ModelName }) {
  const { nodes } = useGLTF(modelUrl("lesson_sets.glb"));
  const object = useMemo(() => {
    const copy = nodes[name].clone(true);
    copy.traverse(child => { child.castShadow = child.receiveShadow = true; });
    return copy;
  }, [nodes, name]);
  return <primitive object={object} dispose={null} />;
}

export function LessonModel({ name }: { name: ModelName }) {
  return <ModelBoundary url={modelUrl("lesson_sets.glb")}><Suspense fallback={null}><Assembly name={name} /></Suspense></ModelBoundary>;
}
