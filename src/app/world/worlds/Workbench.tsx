import { useRef } from "react";
import type { Group } from "three";
import { Blob } from "../../track/wiring3d/diorama/realism/look";
import { M, surface } from "../../track/wiring3d/diorama/realism/textures";
import type { FieldId } from "@/track/world/field";
import { useTick, type CameraShot } from "../api";
import { Box, Cyl } from "../kit";
import { FieldStage } from "./FieldStage";

// 모형과 시뮬레이터를 그대로 두고 주변 세트만 전환한다.
export const focusFirst = (id: FieldId) =>
  [
    "31-safe-fan",
    "44-smart-plant",
    "45-secret-safe",
    "55-mirror-arm",
    "56-sorting-gate",
    "61-parcel-box",
  ].includes(id);
export function productShot(id: FieldId): CameraShot {
  const view: CameraShot = { id: "product", name: "작품 확대", pos: [73, 184, 326], look: [0, 68, 0] };
  switch (id) {
    case "31-safe-fan":
      return { ...view, pos: [89, 178, 316], look: [-7, 96, 12] };
    case "37-mood-light":
      return { ...view, pos: [104, 104, 214], look: [36, 46, 0] };
    case "44-smart-plant":
      return { ...view, pos: [63, 181, 346], look: [0, 88, -4] };
    case "45-secret-safe":
      return { ...view, pos: [44, 156, 225], look: [0, 84, 1] };
    case "61-parcel-box":
      return { ...view, pos: [-69, 151, 295], look: [-9, 48, 4] };
    case "55-mirror-arm":
      return { ...view, pos: [62, 184, 395], look: [0, 55, 0] };
    case "56-sorting-gate":
      return { ...view, pos: [32, 209, 409], look: [3, 52, 0] };
    case "08-access-control":
    case "09-oled-access":
      return { ...view, pos: [38, 130, 360], look: [0, 67, -15] };
    case "34-street-lamp":
      return { ...view, pos: [95, 195, 394], look: [0, 92, 0] };
    default:
      return view;
  }
}

export function Workbench({ id, w, d }: { id: FieldId; w: number; d: number }) {
  const lab = useRef<Group>(null),
    site = useRef<Group>(null);
  const first = focusFirst(id);
  useTick((_s, _dt, world) => {
    const show = world.cam ? world.cam.shot() === "작품 확대" : first;
    if (lab.current) lab.current.visible = show;
    if (site.current) site.current.visible = !show;
  });
  return (
    <>
      <group ref={site} visible={!first}>
        <FieldStage id={id} />
      </group>
      <group ref={lab} visible={first}>
        <mesh
          position={[0, -10.1, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
          material={surface("concrete", { repeat: [12, 12], color: "#9aabba", bump: 0.12 })}
        >
          <planeGeometry args={[3400, 3400]} />
        </mesh>
        <Blob at={[0, -10, 0]} r={w * 0.96} rz={d} opacity={0.64} />
        <Box at={[0, -6, 0]} size={[w + 14, 8, d + 14]} mat={M.iron()} />
        <Box at={[0, -1.6, 0]} size={[w + 16, 3, d + 16]} mat={surface("steel", { metal: 0.48, rough: 0.35, bump: 0.1 })} />
        {[-1, 1].flatMap((x) =>
          [-1, 1].map((z) => (
            <Cyl key={x + ":" + z} r={2} h={0.7} at={[x * (w / 2 + 4), 0.2, z * (d / 2 + 4)]} mat={M.iron()} seg={6} />
          )),
        )}
      </group>
    </>
  );
}
