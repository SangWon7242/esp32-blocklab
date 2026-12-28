import { useRef } from "react";
import type { Group } from "three";
import { taxiSpeed } from "@/track/world/arrivals";
import { newRun, useTick } from "../api";
import { At, Box, Cyl, Ground, Slab, Tree, ease, mat, useOwnMat } from "../kit";
import { gold, ink, ivory, orange, pair, seq, teal } from "./everyday/kit";
import { Airplane } from "./airplane";

const LANE = -300, PLANE = 3.4, START = -190, EDGE = 470;

/** 유도 신호(LED)를 따라 움직이는 비행기. 활주로 끝을 지나면 다시 들어온다 */
function Taxi() {
  const body = useRef<Group>(null), prop = useRef<Group>(null), speed = useRef(0), seen = useRef({ run: -1 });
  const lamp = useOwnMat("#5b6675", { emissive: "#ffb13d" });
  useTick((s, dt, w) => {
    const g = body.current;
    if (!g) return;
    if (newRun(w, seen.current)) { g.position.x = START; speed.current = 0; }
    if (!s.running) return;
    const pins = s.sim?.outputs.pins;
    speed.current = ease(speed.current, taxiSpeed({ red: pins?.[13] ?? 0, yellow: pins?.[14] ?? 0, green: pins?.[16] ?? 0 }), dt, 3);
    g.position.x += speed.current * dt;
    if (g.position.x > EDGE) g.position.x = -EDGE;
    if (prop.current) prop.current.rotation.x += dt * (9 + speed.current * 0.2);
    lamp.emissiveIntensity = speed.current > 3 ? 2 : 0;
  });
  return (
    <group ref={body} position={[START, 19.2 * PLANE, LANE]} scale={PLANE}>
      <Airplane prop={prop} lamp={lamp} />
    </group>
  );
}

/** 공항 주기장: 콘크리트 바닥 · 노란 유도선 · 격납고 · 관제탑 */
export function Apron() {
  return (
    <>
      <Ground r={1700} y={-10} color="#83ba74" />
      <Slab size={[1500, 900]} at={[0, -40]} color="#a5adb2" y={-4} />
      {seq(9).map((i) => <Slab key={i} size={[2, 900]} at={[(i - 4) * 160, -40]} color="#929aa0" y={-3.4} />)}
      <Slab size={[1500, 5]} at={[0, LANE]} color={gold} y={-3} />
      {seq(15).map((i) => <Slab key={i} size={[46, 5]} at={[(i - 7) * 96, -176]} color={ivory} y={-3} />)}
      {/* 격납고 */}
      <At at={[-150, 0, -520]}>
        <Box size={[360, 150, 120]} at={[0, 75, 0]} mat={mat("#dfe5e6")} />
        <Box size={[376, 14, 134]} at={[0, 156, 0]} mat={mat(teal)} />
        {seq(4).map((i) => <Box key={i} size={[74, 112, 4]} at={[(i - 1.5) * 80, 57, 61]} mat={mat(i % 2 ? "#8fa3ad" : "#9db0b9")} />)}
      </At>
      {/* 관제탑 */}
      <At at={[262, 0, -500]}>
        <Cyl at={[0, 105, 0]} r={24} r2={18} h={210} mat={mat(ivory)} />
        <Cyl at={[0, 226, 0]} r={34} r2={44} h={34} mat={mat("#35566e")} seg={8} />
        <Cyl at={[0, 248, 0]} r={48} h={9} mat={mat(teal)} seg={8} />
        <Cyl at={[0, 268, 0]} r={1.6} h={34} mat={mat(ink)} />
      </At>
      {/* 바람 자루 */}
      <At at={[214, -4, -60]}>
        <Cyl at={[0, 62, 0]} r={2} h={124} mat={mat(ink)} />
        {seq(4).map((i) => <Cyl key={i} at={[8 + i * 13, 118 - i * 1.6, 0]} rot={[0, 0, -Math.PI / 2 - 0.12]} r={8 - i * 1.3} r2={9.3 - i * 1.3} h={13} mat={mat(i % 2 ? ivory : orange)} />)}
      </At>
      {pair.flatMap((k) => seq(3).map((i) => <Tree key={k + ":" + i} at={[k * (430 + i * 85), -8, -640]} s={0.8} />))}
      <Taxi />
    </>
  );
}
