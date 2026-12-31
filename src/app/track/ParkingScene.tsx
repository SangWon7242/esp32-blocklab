import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Component, type ReactNode, useLayoutEffect, useRef } from "react";
import type { Group } from "three";
import { canShow3D } from "@/track/wiring3d";
import { parkingFrame } from "@/track/parkingReplay";
import { CarModel, toyCarMats } from "./wiring3d/carModel";

type Props = { distances: number[]; sensor: number; actual: string; step: number };
type Vec = [number, number, number];

function Block({ at, size, color, lit = false }: { at: Vec; size: Vec; color: string; lit?: boolean }) {
  return (
    <mesh position={at} receiveShadow>
      <boxGeometry args={size} />
      {lit ? <meshBasicMaterial color={color} /> : <meshStandardMaterial color={color} />}
    </mesh>
  );
}

function Car({ x, present }: { x: number; present: boolean }) {
  const body = useRef<Group>(null);
  const wheels = useRef<(Group | null)[]>([]);
  const target = present ? 0 : 8;
  const initial = useRef(target);
  useFrame(({ invalidate }, dt) => {
    const car = body.current;
    if (!car) return;
    const remaining = target - car.position.z;
    if (!remaining) return;
    const travel = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? remaining
      : Math.sign(remaining) * Math.min(Math.abs(remaining), 10 * Math.min(dt, 0.05));
    car.position.z += travel;
    for (const wheel of wheels.current) if (wheel) wheel.rotation.z += travel / 0.32;
    invalidate();
  });
  return (
    <group ref={body} position={[x, 0.02, initial.current]}>
      <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1.09, 2.06, 1]}>
        <circleGeometry args={[1, 32]} />
        <meshBasicMaterial color="#0c1622" transparent opacity={0.5} />
      </mesh>
      <group rotation={[0, Math.PI / 2, 0]} scale={0.01}>
        <CarModel wheels={wheels} mats={toyCarMats(x < 0 ? "#eb5246" : "#2584ef")} />
      </group>
    </group>
  );
}

function CameraFit() {
  const { camera, size, invalidate } = useThree();
  useLayoutEffect(() => {
    camera.zoom = Math.min(size.width / 10.4, size.height / 8);
    camera.lookAt(0, 0.48, 0);
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size, invalidate]);
  return null;
}

// 학생 코드가 반환한 수를 전광판에 표시한다. 목표값으로 대신하지 않는다.
function Sign({ value }: { value: string }) {
  const segments: Record<string, string> = { "0": "abcdef", "1": "bc", "2": "abdeg", "-": "g", "?": "abge" };
  const color = value === "0" ? "#ff6258" : value === "?" ? "#ffce57" : "#57f9c6";
  return (
    <group position={[3.65, 1.75, -1.65]} rotation={[-0.47, 0, 0]}>
      <Block at={[0, 0, 0]} size={[1.6, 1.95, 0.18]} color="#132431" />
      {[
        [0, 0.69],
        [0.4, 0.35],
        [0.4, -0.35],
        [0, -0.69],
        [-0.4, -0.35],
        [-0.4, 0.35],
        [0, 0],
      ].map(([x, y], i) => (
        <Block
          key={i}
          at={[x, y, 0.11]}
          size={x ? [0.14, 0.6, 0.04] : [0.76, 0.13, 0.04]}
          lit
          color={segments[value].includes("abcdefg"[i]) ? color : "#2a4050"}
        />
      ))}
    </group>
  );
}

function Lot({ occupied, second, mismatch, display, distance }: ReturnType<typeof parkingFrame>) {
  const length = Math.min(distance / 10, 2.6);
  return (
    <>
      <CameraFit />
      <hemisphereLight intensity={1.9} groundColor="#b1c7d3" />
      <directionalLight position={[-4, 8, 5]} intensity={2.1} castShadow />
      <Block at={[0, -0.19, 0]} size={[9, 0.38, 6.4]} color="#394f5e" />
      <Block at={[0, 0.16, -3]} size={[9, 0.32, 0.4]} color="#a4b9bc" />
      {[-3.65, -0.75, 2.15].map((x) => (
        <Block key={x} at={[x, 0.012, 0]} size={[0.085, 0.02, 5.55]} color="#faf7e6" />
      ))}
      {[-2.2, 0.7].map((x, i) => (
        <group key={x} position={[x, 0, 0]}>
          <Block at={[0, 0.02, 2.7]} size={[2.9, 0.025, 0.095]} color="#faf7e6" />
          <Block at={[0, 0.46, -2.73]} size={[1.1, 0.65, 0.27]} color="#173146" />
          {[-0.26, 0.26].map((dx) => (
            <mesh key={dx} position={[dx, 0.48, -2.55]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.16, 0.16, 0.13, 16]} />
              <meshStandardMaterial color="#c5d9d7" />
            </mesh>
          ))}
          <Block
            at={[0, 0.86, -2.73]}
            size={[1, 0.13, 0.2]}
            color={(i ? second : distance < 10) ? "#ff8059" : "#67ffcf"}
            lit
          />
          {[-0.85, 0.85].map((dx) => (
            <Block key={dx} at={[dx, 0.09, -2.25]} size={[0.62, 0.18, 0.18]} color="#ffb329" />
          ))}
        </group>
      ))}
      <Car x={-2.2} present={occupied} />
      <Car x={0.7} present={second} />
      <Block
        at={[-2.2, 0.47, -2.5 + length / 2]}
        size={[0.08, 0.07, length]}
        color={mismatch ? "#ffc23d" : "#63fdf3"}
        lit
      />
      <Block at={[3.65, 0.95, -1.74]} size={[0.2, 1.9, 0.2]} color="#cad6da" />
      <Sign value={display} />
      {[-2, -1, 0, 1, 2].map((z) => (
        <Block key={z} at={[-4.11, 0.015, z]} size={[0.44, 0.03, 0.22]} color="#ffd75a" />
      ))}
    </>
  );
}

// WebGL 초기화 실패가 파이썬 편집기와 결과표를 닫지 않게 한다.
class SceneBoundary extends Component<{ children: ReactNode; fallback: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function ParkingScene({ distances, sensor, actual, step }: Props) {
  const frame = parkingFrame(distances, sensor, actual, step);
  const description = `1번 ${frame.occupied ? "주차" : "비어 있음"}, 2번 ${frame.second ? "주차" : "비어 있음"}, 전광판 ${frame.display}`;
  const fallback = <p className="flex h-full items-center justify-center p-4 text-center">{description}</p>;
  return (
    <div className="relative h-full w-full bg-[#e1eeef]" data-testid="parking-scene" data-display={frame.display}>
      {canShow3D() ? (
        <SceneBoundary fallback={fallback}>
          <Canvas
            shadows
            orthographic
            camera={{ position: [3, 10, 11] }}
            frameloop="demand"
            dpr={[1, 1.5]}
            aria-label={description}
          >
            <Lot {...frame} />
          </Canvas>
        </SceneBoundary>
      ) : (
        fallback
      )}
      <div className="absolute bottom-1 left-2 rounded-md bg-slate-900/90 px-2 py-1 text-xs text-white">
        {frame.distance}cm {frame.mismatch ? "· 한 번 튄 신호" : ""} {step === 2 ? "· 전광판은 내 결과" : ""}
      </div>
    </div>
  );
}
