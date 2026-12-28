import { useMemo, useRef } from "react";
import { Color, MeshBasicMaterial, type PointLight, Vector3 } from "three";
import { KnobDial, PressPad } from "../../track/wiring3d/diorama/controls";
import { useTick } from "../api";
import { At, Ball, Box, Cyl, Person, Slab, mat, useOwnMat } from "../kit";
import { Park, ink, out, pair, seq, teal, wood } from "./everyday/kit";
import { Prop } from "./props";

const STAR = new MeshBasicMaterial({ color: "#fff6cf", fog: false });
const LAMP: [number, number, number] = [62, 0, 34];

/**
 * 밤 야영장 (37강 무드등). 캠핑등은 RGB LED 가 낸 색 그대로 빛나고, 텐트 천이 그 빛을 받아 물든다.
 * 색 손잡이 · 모드 버튼은 등이 놓인 나무 상자에 있다.
 */
export function Camp() {
  const shade = useOwnMat("#f7f2e6", { emissive: "#ffffff", opacity: 0.94 });
  const cloth = useOwnMat("#e9dcc0", { emissive: "#ffffff", rough: 0.85 });
  const light = useRef<PointLight>(null), color = useMemo(() => new Color(), []);
  const swap = useMemo(() => ({ f2a03d: cloth }), [cloth]);
  useTick((s) => {
    const [r = 0, g = 0, b = 0] = out(s)?.rgb ?? [];
    const power = Math.max(r, g, b);
    color.setRGB(r, g, b);
    shade.emissive.copy(color);
    shade.emissiveIntensity = 1.7;
    cloth.emissive.copy(color);
    cloth.emissiveIntensity = 0.42;
    if (light.current) {
      light.current.color.copy(color);
      light.current.intensity = power * 52000;
    }
    if (s.world) s.world.facts.night = 0.62;
  });
  return (
    <>
      <Park />
      <Slab size={[430, 250]} at={[10, 10]} color="#9b8a63" y={-3} />
      <At at={[-14, 0, -62]} rotY={Math.PI + 0.32}><Prop name="Tent" swap={swap} /></At>
      {/* 캠핑등과 나무 상자 */}
      <At at={LAMP}>
        <Box size={[74, 34, 48]} at={[0, 17, 0]} mat={mat(wood)} />
        {[9, 25].map((y) => <Box key={y} size={[75, 1.4, 49]} at={[0, y, 0]} mat={mat("#7d4e30")} cast={false} />)}
        <At at={[-14, 34, -5]}>
          <Cyl at={[0, 3, 0]} r={13} h={6} mat={mat(ink)} />
          <Cyl at={[0, 20, 0]} r={10.5} h={28} mat={shade} />
          {seq(4).map((i) => <Cyl key={i} at={[Math.cos(i * 1.571 + 0.78) * 11.4, 20, Math.sin(i * 1.571 + 0.78) * 11.4]} r={0.9} h={29} mat={mat(ink)} />)}
          <Cyl at={[0, 37, 0]} r={9} r2={13} h={7} mat={mat(ink)} />
          <mesh position={[0, 41, 0]} material={mat(ink)}><torusGeometry args={[8, 1, 8, 24, Math.PI]} /></mesh>
          <pointLight ref={light} position={[0, 24, 14]} intensity={0} distance={330} />
        </At>
        <KnobDial pin={39} at={[12, 34, 12]} label="색 손잡이 (가변저항)" />
        <PressPad pin={14} at={[28, 34, 12]} label="모드 버튼" color="#ae3ec9" size={7} />
      </At>
      {/* 모닥불 자리 (불은 껐다 — 등의 색만 보이게) */}
      <At at={[-62, 0, 74]} s={0.86}>
        <Prop name="FireStones" />
        <Prop name="FireLogs" />
      </At>
      <At at={[-118, 0, 92]} rotY={0.5}><Prop name="Log" /></At>
      <At at={[150, 0, -66]} rotY={0.25}><Prop name="LogStack" /></At>
      <At at={[136, 0, 66]}><Prop name="Stump" /></At>
      <At at={[154, 0, 14]} s={0.66} rotY={-0.75}><Person look={{ shirt: teal, cap: "#d95f43" }} /></At>
      {/* 별 */}
      {seq(26).map((i) => {
        const v = new Vector3((i * 137) % 1300 - 600, 250 + ((i * 71) % 300), -900);
        return <Ball key={i} at={[v.x, v.y, v.z]} r={1.6 + (i % 3) * 0.7} mat={STAR} />;
      })}
      {pair.map((k) => <Box key={k} size={[2, 0.8, 30]} at={[-14 + k * 128, 0.4, -60]} mat={mat("#d9c9a0")} cast={false} />)}
    </>
  );
}
