import { Box } from "../kit";
import type { V3 } from "./ailab";
import { Blob } from "./realism/look";
import { M, surface } from "./realism/textures";

// 0.27배 노트북의 바닥은 81 × 56.7, 열린 덮개까지 깊이 72.9.
export function LabTable({ at, w = 96, d = 82 }: { at: V3; w?: number; d?: number }) {
  return (
    <group position={at}>
      <Blob at={[0, 0, 0]} r={w * .72} rz={d * .72} opacity={.42} />
      <Box size={[w, 4, d]} at={[0, 44, 0]} mat={surface("desk", { bump: .18 })} />
      <Box size={[w - 8, 5, d - 8]} at={[0, 39.5, 0]} mat={M.iron()} />
      {[-1, 1].map((side) => (
        <group key={side} position={[side * (w / 2 - 8), 0, 0]}>
          {[-1, 1].map((end) => (
            <Box key={end} size={[5, 37, 5]} at={[0, 18.5, end * (d / 2 - 8)]} mat={M.iron()} />
          ))}
          <Box size={[5, 3, d - 11]} at={[0, 1.5, 0]} mat={M.iron()} />
        </group>
      ))}
    </group>
  );
}
