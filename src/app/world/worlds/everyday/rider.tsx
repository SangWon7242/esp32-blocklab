import { useRef } from "react";
import type { Group } from "three";
import { useTick } from "../../api";
import { At, Ball, Box, mat } from "../../kit";
import { gold, ink, ivory, orange, pair, teal } from "./kit";
import { Bike } from "./transport";

type P = [number, number];
/** 두 점 사이를 잇는 팔 · 다리 */
function lay(g: Group | null, a: P, b: P) {
  if (!g) return;
  g.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, g.position.z);
  g.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]);
}
const HIP: P = [-19, 122], SHOULDER: P = [6, 180], GRIP: P = [43, 130], CRANK: P = [3, 41];
const BONE = 53, PEDAL = 14, WHEEL = 39;
/** 무릎: 엉덩이와 발에서 같은 길이만큼 떨어진 앞쪽 점 */
function knee(foot: P): P {
  const dx = foot[0] - HIP[0], dy = foot[1] - HIP[1], d = Math.min(Math.hypot(dx, dy), BONE * 2 - 0.1), h = Math.sqrt(BONE * BONE - (d * d) / 4);
  return [HIP[0] + dx / 2 - (dy / d) * h, HIP[1] + dy / 2 + (dx / d) * h];
}
const span = (a: P, b: P) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const tilt = (a: P, b: P) => Math.atan2(b[1] - a[1], b[0] - a[0]);

/** 안장에 앉아 페달을 밟는 사람. 자전거가 나아간 거리(turned, 자전거 단위)만큼 바퀴와 다리가 돈다 */
export function RidingBike({ travelled }: { travelled: () => number }) {
  const wheels = useRef<(Group | null)[]>([]), thighs = useRef<(Group | null)[]>([]), shins = useRef<(Group | null)[]>([]), shoes = useRef<(Group | null)[]>([]);
  useTick(() => {
    const d = travelled();
    wheels.current.forEach((w) => { if (w) w.rotation.z = -d / WHEEL; });
    [0, 1].forEach((k) => {
      const a = -d / (WHEEL * 2.2) + k * Math.PI;
      const foot: P = [CRANK[0] + Math.cos(a) * PEDAL, CRANK[1] + Math.sin(a) * PEDAL], ankle: P = [foot[0] - 3, foot[1] + 7], joint = knee(ankle);
      lay(thighs.current[k], HIP, joint);
      lay(shins.current[k], joint, ankle);
      shoes.current[k]?.position.set(foot[0] + 4, foot[1] + 3, shoes.current[k]!.position.z);
    });
  });
  const torso = mid(HIP, SHOULDER), arm = mid(SHOULDER, GRIP);
  const navy = mat("#2e4364"), skin = mat("#f2c49b");
  return (
    <>
      <Bike night wheels={wheels} />
      {pair.map((z, k) => (
        <group key={z}>
          <group ref={(g) => { thighs.current[k] = g; }} position={[0, 90, z * 11]}><Box size={[BONE + 8, 15, 14]} at={[0, 0, 0]} mat={navy} /></group>
          <group ref={(g) => { shins.current[k] = g; }} position={[0, 60, z * 11]}><Box size={[BONE + 4, 12, 12]} at={[0, 0, 0]} mat={navy} /></group>
          <group ref={(g) => { shoes.current[k] = g; }} position={[0, 40, z * 11]}><Box size={[24, 8, 13]} at={[0, 0, 0]} mat={mat(ivory)} /></group>
          <At at={[arm[0], arm[1], z * 19]}><Box size={[span(SHOULDER, GRIP), 10, 10]} at={[0, 0, 0]} rot={[0, 0, tilt(SHOULDER, GRIP)]} mat={mat(teal)} /></At>
          <Ball r={6} at={[GRIP[0], GRIP[1], z * 19]} mat={skin} />
        </group>
      ))}
      <Box size={[span(HIP, SHOULDER) + 14, 26, 36]} at={[torso[0], torso[1], 0]} rot={[0, 0, tilt(HIP, SHOULDER)]} mat={mat(teal)} />
      <Box size={[40, 13, 28]} at={[torso[0] - 19, torso[1] + 9, 0]} rot={[0, 0, tilt(HIP, SHOULDER)]} mat={mat(orange)} />
      <Ball r={18} at={[16, 209, 0]} mat={skin} />
      {/* 안전모 */}
      <Ball r={20.5} at={[14, 214, 0]} scale={[1.08, 0.82, 1]} mat={mat(gold)} />
      <Box size={[14, 3, 26]} at={[33, 211, 0]} mat={mat(ink)} />
      {pair.map((z) => <Ball key={z} r={2.2} at={[32, 206, z * 6.5]} mat={mat("#2a2f36")} />)}
    </>
  );
}
