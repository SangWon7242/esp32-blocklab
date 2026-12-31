import { ModelBoundary } from "../../track/wiring3d/diorama/ModelBoundary";
import { useGLTF } from "@react-three/drei";
import { Suspense, useMemo } from "react";
import { modelUrl } from "../../track/wiring3d/diorama/ailab";
import { Ground, Slab, Tree } from "../kit";
import { Block, Motion, pair, seq, ink, ivory, teal } from "./everyday/kit";

export const interiors = {
  "08-access-control": "Security",
  "09-oled-access": "Science",
  "31-safe-fan": "Playroom",
  "39-sensor-board": "Stacks",
  "45-secret-safe": "Archive",
  "54-hand-vote": "Council",
  "61-parcel-box": "Parcel",
} as const;

type VenueName = (typeof interiors)[keyof typeof interiors] | "Skyline";

function Model({ name }: { name: VenueName }) {
  const { nodes } = useGLTF(modelUrl("venues.glb"));
  const scene = useMemo(() => {
    const model = nodes[name].clone(true);
    model.traverse((child) => {
      child.castShadow = child.receiveShadow = true;
      // 배경은 작품 뒤에 있어도 회전한 시점에서 센서 드래그를 가로채면 안 된다.
      child.raycast = () => {};
    });
    return model;
  }, [nodes, name]);
  return <primitive object={scene} dispose={null} />;
}

export function Venue({ name }: { name: VenueName }) {
  const fallback = name === "Skyline" ? null : <Block p={[0, 138, -230]} d={[1040, 284, 10]} c="#a2b6bb" />;
  return (
    <ModelBoundary url={modelUrl("venues.glb")} fallback={fallback}>
      <Suspense fallback={fallback}>
        <Model name={name} />
      </Suspense>
    </ModelBoundary>
  );
}

export function Interior({ name }: { name: Exclude<VenueName, "Skyline"> }) {
  const floor = name === "Archive" ? "#62727a" : name === "Playroom" ? "#dfb681" : "#b7b9b6";
  return (
    <>
      <Ground r={1800} y={-1.6} color={floor} />
      <Venue name={name} />
      {seq(12).map((i) => (
        <Slab key={i} at={[0, i * 50 - 200]} size={[1100, 0.8]} y={-1.2} color="#a1a19a" />
      ))}
    </>
  );
}

export function Rail({ z, width = 960 }: { z: number; width?: number }) {
  const count = Math.ceil(width / 56);
  return (
    <group position={[0, 0, z]}>
      {seq(count + 1).map((i) => (
        <Block key={i} p={[(i / count - 0.5) * width, 18, 0]} d={[3, 40, 3]} c={ink} />
      ))}
      {[15, 37].map((y) => (
        <Block key={y} p={[0, y, 0]} d={[width, 3, 3]} c={y === 37 ? ivory : ink} />
      ))}
    </group>
  );
}

export function RoofGarden() {
  return (
    <>
      <Ground r={1900} y={-155} color="#829ba6" />
      <Venue name="Skyline" />
      <Block p={[0, -9, 0]} d={[920, 14, 690]} c="#8b9d9e" />
      <Rail z={-235} width={920} />
      {pair.map((side) => (
        <group key={side} position={[side * 293, 0, -75]}>
          <Block p={[0, 15, 0]} d={[58, 34, 183]} c="#ac5c3c" />
          {seq(4).map((i) => (
            <Tree key={i} at={[0, 32, i * 45 - 68]} s={0.25} />
          ))}
        </group>
      ))}
    </>
  );
}

// 도로에 가로수가 들어오지 않도록 보행로 뒤편에만 녹지를 배치한다.
export function CyclePark() {
  return (
    <>
      <Ground r={1800} y={-3} color="#719b67" />
      <Slab at={[0, -53]} size={[3000, 86]} color="#d5c6a7" y={-0.5} />
      <Rail z={-96} width={2400} />
      {seq(9).map((i) => (
        <Tree key={i} at={[(i - 4) * 112, -3, -188 - (i % 2) * 58]} s={0.52 + (i % 3) * 0.12} />
      ))}
    </>
  );
}

export function Transit({ school }: { school: boolean }) {
  return (
    <>
      <Ground r={1800} y={-7} color={school ? "#84b774" : "#499baa"} />
      <Slab size={[1400, 560]} at={[0, 170]} color="#d8ccb3" y={-0.6} />
      <Rail z={-102} width={1400} />
      {school ? (
        <>
          <Block p={[0, 86, -264]} d={[780, 180, 90]} c="#e4af78" />
          <Block p={[0, 179, -264]} d={[804, 10, 104]} c={teal} />
          {seq(13).map((i) => (
            <group key={i} position={[(i - 6) * 58, 0, -216]}>
              {[45, 112].map((y) => (
                <Block key={y} p={[0, y, 0]} d={[42, 43, 5]} c="#5e869b" />
              ))}
            </group>
          ))}
          {pair.map((k) => (
            <Tree key={k} at={[k * 232, -4, -160]} s={0.65} />
          ))}
        </>
      ) : (
        <>
          <group position={[174, -4, -345]}>
            <Block p={[0, 13, 0]} d={[211, 32, 53]} c={teal} />
            <Block p={[0, 40, 0]} d={[165, 25, 47]} c={ivory} />
            <Block p={[-26, 62, 0]} d={[84, 20, 38]} c={ivory} />
            <Block p={[15, 72, 0]} d={[15, 33, 17]} c="#cf5546" />
            {seq(9).map((i) => (
              <Block key={i} p={[(i - 4) * 16, 41, 24]} d={[10, 10, 2]} c={ink} />
            ))}
          </group>
          {seq(12).map((i) => (
            <Slab key={i} at={[i * 78 - 460, -165 - ((i * 83) % 130)]} size={[38, 3]} y={-6} color="#a7dddd" />
          ))}
        </>
      )}
      {pair.map((k) => (
        <group key={k}>
          <Slab size={[1400, 2]} at={[0, 84 + 54 * k]} y={0.8} color={ivory} />
          <Slab size={[64, 6]} at={[0, 84 + 66 * k]} y={1} color="#f7b931" />
        </group>
      ))}
    </>
  );
}

export function Garage({ rescue }: { rescue: boolean }) {
  return (
    <>
      <Ground r={1700} color="#98a5a9" y={-2} />
      <Venue name="Skyline" />
      <Block p={[0, 83, -212]} d={[970, 174, 85]} c={rescue ? "#b8c3c8" : "#dfe8db"} />
      <Block p={[0, 169, -207]} d={[990, 11, 112]} c={rescue ? "#be4739" : teal} />
      {pair.map((k) => (
        <group key={k} position={[k * 275, 0, -162]}>
          <Block p={[0, 66, 0]} d={[141, 135, 13]} c={ink} />
          <Motion
            update={(g, s) => {
              const lift = rescue ? Number(s.world?.facts.door ?? 0) : 0;
              g.scale.y = 1 - 0.95 * lift;
              g.position.y = 128 * (1 - g.scale.y);
            }}
          >
            {seq(8).map((i) => (
              <Block key={i} p={[0, 8 + 16 * i, 8]} d={[129, 14, 5]} c={i === 5 ? "#365566" : "#84949e"} />
            ))}
          </Motion>
          <Slab size={[4, 58]} at={[0, 42]} color={ivory} y={1.2} />
          {pair.map((side) => (
            <Block key={side} p={[side * 86, 16, 52]} d={[8, 35, 8]} c="#ffbf44" />
          ))}
        </group>
      ))}
    </>
  );
}

export function Athletics() {
  return (
    <>
      <Ground r={1750} color="#7aaf72" y={-2} />
      <Rail z={-97} />
      {seq(4).map((i) => (
        <group key={i} position={[0, i * 24, -142 - i * 42]}>
          <Block p={[0, 10, 0]} d={[850, 24, 43]} c="#a6b3ba" />
          {pair.map((k) => (
            <Block key={k} p={[k * 211, 25, 0]} d={[393, 7, 23]} c={i % 2 ? teal : ivory} />
          ))}
        </group>
      ))}
      <Venue name="Skyline" />
    </>
  );
}

export function Greenhouse() {
  return (
    <>
      <Ground r={1700} color="#829c70" y={-3} />
      <Block p={[0, 99, -184]} d={[700, 207, 6]} c="#a1d5ce" />
      {seq(9).map((i) => (
        <Block key={i} p={[(i - 4) * 85, 105, -179]} d={[6, 215, 7]} c={ivory} />
      ))}
      {[18, 91, 202].map((y) => (
        <Block key={y} p={[0, y, -174]} d={[700, 6, 8]} c={ivory} />
      ))}
      {pair.map((k) => (
        <group key={k} position={[k * 230, 0, 0]}>
          <Block p={[0, 99, 0]} d={[7, 204, 8]} c={ivory} />
          <Block p={[0, 199, 0]} d={[8, 8, 353]} c={teal} />
          <Block p={[-k * 115, 236, 0]} d={[244, 7, 7]} c={ivory} angle={-k * 0.3} />
        </group>
      ))}
    </>
  );
}
