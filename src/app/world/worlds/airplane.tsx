import type { Ref } from "react";
import type { Group, Material } from "three";
import { Ball, Box, Cyl, mat } from "../kit";

/** 프로펠러 비행기 (길이 50 · 날개 78, 앞이 +x, 몸통 가운데가 원점, 바퀴 바닥은 y = -19). 16강 비행과 52강 공항이 함께 쓴다 */
export function Airplane({ prop, lamp }: { prop?: Ref<Group>; lamp: Material }) {
  const red = mat("#e8553a"), cream = mat("#fff3dc"), dark = mat("#2b3a4c");
  return (
    <group>
      <Cyl at={[-3, 0, 0]} rot={[0, 0, -Math.PI / 2]} r={4.5} r2={9.5} h={44} mat={red} />
      <Cyl at={[21, 0, 0]} rot={[0, 0, -Math.PI / 2]} r={9.8} r2={8} h={7} mat={cream} />
      <Box size={[14, 2.4, 78]} at={[4, 6, 0]} mat={cream} />
      {[-1, 1].map((side) => <Box key={side} size={[14, 2.6, 12]} at={[4, 6, side * 34]} mat={red} />)}
      <Box size={[9, 1.8, 30]} at={[-22, 3, 0]} mat={cream} />
      <Box size={[9, 15, 2]} at={[-23, 9, 0]} mat={red} rot={[0, 0, 0.2]} />
      <Ball at={[-5, 12, 0]} r={6.2} mat={mat("#f2c49b")} />
      <Cyl at={[-5.4, 16, 0]} r={6.6} r2={5} h={5} mat={mat("#7d4a2e")} />
      {[-1, 1].map((side) => <Cyl key={side} at={[0.4, 13, side * 2.7]} rot={[0, 0, Math.PI / 2]} r={2.1} h={1.6} mat={dark} />)}
      <Box size={[9, 6, 1]} at={[5, 11, 0]} mat={mat("#bfe6f5")} />
      <Box size={[13, 1.8, 1.8]} at={[-11, 13, 0]} mat={mat("#ffc51f")} rot={[0, 0, 0.12]} />
      {[-1, 1].map((side) => <group key={side}><Box size={[2, 9, 2]} at={[8, -10, side * 9]} mat={dark} /><Cyl at={[8, -15, side * 9]} rot={[Math.PI / 2, 0, 0]} r={4.2} h={3} mat={dark} /></group>)}
      <group ref={prop} position={[26, 0, 0]}>
        <Ball at={[0, 0, 0]} r={3.2} mat={mat("#ffc51f")} />
        <Box size={[1.6, 34, 4.4]} at={[0, 0, 0]} mat={dark} />
      </group>
      {/* 날개 끝 등 = 코드가 켠 LED */}
      {[-1, 1].map((side) => <Ball key={side} at={[4, 8, side * 40]} r={3.4} mat={lamp} />)}
    </group>
  );
}
