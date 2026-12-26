import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Car, Label, PAL, useOwnMat } from "../../kit";
import { bakedMat, Builder } from "./build";
import { ENGINE_FAR, LANE_FAR, LANE_NEAR, useStep, type FireState } from "./layout";

/*
 * 길 위의 것: 경보가 한동안 울리면 달려오는 소방차, 가끔 지나가는 자동차.
 * 소방차는 FireState.engine · engineX 를 따라 그린다 (coming → here → leaving → away, 셈은 logic.ts).
 */

const FAR = ENGINE_FAR;

function engineBody(): THREE.BufferGeometry {
  const b = new Builder(), red = "#e03c2d", dark = "#2b3138", silver = "#c9d3da", white = "#fbf9f4";
  b.box([588, 28, 176], [0, 50, 0], dark);
  // 운전석
  b.box([150, 172, 190], [218, 150, 0], red);
  b.box([4, 74, 166], [294.5, 182, 0], "#2f4a63");
  for (const sz of [-1, 1]) b.box([84, 62, 3], [226, 186, sz * 95], "#2f4a63");
  b.box([18, 28, 194], [296, 52, 0], white);
  for (const sz of [-1, 1]) b.box([4, 16, 34], [303, 84, sz * 62], "#fff3cf");
  // 짐칸 · 옆 덧문 · 흰 띠
  b.box([424, 152, 190], [-82, 140, 0], red);
  for (const sz of [-1, 1]) {
    for (const x of [-222, -100, 22]) b.box([106, 92, 3], [x, 150, sz * 95], silver);
    b.box([580, 14, 2.4], [0, 86, sz * 95.6], white);
  }
  // 사다리 · 호스 감개
  for (const sz of [-1, 1]) b.box([410, 8, 8], [-74, 226, sz * 32], silver);
  for (let k = 0; k < 10; k++) b.box([6, 6, 60], [-258 + k * 41, 226, 0], silver);
  for (const x of [-250, 100]) b.box([10, 12, 80], [x, 218, 0], dark);
  b.cyl(30, 60, [-262, 150, 0], dark, { seg: 12, rot: [Math.PI / 2, 0, 0] });
  // 바퀴
  for (const x of [212, -110, -214]) for (const sz of [-1, 1]) {
    b.cyl(44, 30, [x, 44, sz * 84], "#22262b", { seg: 16, rot: [Math.PI / 2, 0, 0] });
    b.cyl(20, 32, [x, 44, sz * 84], silver, { seg: 8, rot: [Math.PI / 2, 0, 0] });
  }
  b.box([70, 10, 150], [218, 240, 0], dark);
  return b.done();
}

export function FireEngine({ st }: { st: FireState }) {
  const g = useRef<THREE.Group>(null), t = useRef(0);
  const geo = useMemo(engineBody, []);
  useEffect(() => () => geo.dispose(), [geo]);
  const lampA = useOwnMat("#ff4a3a", { emissive: "#ff2a1a", glow: 0, rough: 0.3 }), lampB = useOwnMat("#4a8cff", { emissive: "#2a6cff", glow: 0, rough: 0.3 });
  useStep(st, (dt) => {
    t.current += dt;
    // 어디에 있는지는 logic.ts 가 정한다 (멈춘 동안에는 달리지 않는다). 여기서는 그리기와 경광등만
    const busy = st.engine === "coming" || st.engine === "here";
    const blink = Math.sin(t.current * 14) > 0;
    lampA.emissiveIntensity = busy ? (blink ? 3 : 0.2) : 0.1;
    lampB.emissiveIntensity = busy ? (blink ? 0.2 : 3) : 0.1;
    if (g.current) { g.current.visible = st.engine !== "away"; g.current.position.x = st.engineX; }
  });
  return (
    <group ref={g} position={[-FAR, 0, LANE_NEAR]} scale={0.86} visible={false}>
      <mesh geometry={geo} material={bakedMat()} castShadow receiveShadow raycast={() => null} />
      {[-1, 1].map((sz) => <mesh key={sz} position={[218, 252, sz * 44]} material={sz < 0 ? lampA : lampB} raycast={() => null}><boxGeometry args={[36, 14, 34]} /></mesh>)}
      <Label text="119" w={74} h={36} at={[-100, 205, 96.6]} bg="#e03c2d" fg="#ffffff" />
    </group>
  );
}

/** 먼 차로를 가끔 지나가는 자동차 (동네가 살아 있게) */
export function Passing() {
  const cars = useRef<(THREE.Group | null)[]>([]), speeds = [useRef(0), useRef(0)];
  const s = useRef({ who: 0, x: 1400, wait: 0 });
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05), k = s.current;
    if (k.wait > 0) { k.wait -= dt; if (k.wait <= 0) { k.who = 1 - k.who; k.x = FAR; } }
    else { k.x -= 430 * dt; if (k.x < -FAR) k.wait = 3 + (Math.abs(Math.sin(k.x)) * 4); }
    for (let i = 0; i < cars.current.length; i++) {
      const c = cars.current[i];
      if (!c) continue;
      const on = i === k.who && k.wait <= 0;
      c.visible = on;
      speeds[i].current = on ? 430 : 0;
      if (on) c.position.x = k.x;
    }
  });
  return (
    <>
      <group ref={(c) => { cars.current[0] = c; }} position={[1400, 0, LANE_FAR]} rotation={[0, Math.PI, 0]}><Car look={{ color: PAL.blue }} speed={speeds[0]} /></group>
      <group ref={(c) => { cars.current[1] = c; }} position={[FAR, 0, LANE_FAR]} rotation={[0, Math.PI, 0]} visible={false}><Car look={{ color: PAL.yellow, kind: "van" }} speed={speeds[1]} /></group>
    </>
  );
}
