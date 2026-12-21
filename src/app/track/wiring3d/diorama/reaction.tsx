import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Ball, Box, Cyl } from "../kit";
import { canvasTexture, noOutline, toon, toonOwn } from "../materials";
import { useViewerApi } from "../store";
import { pinLevel, simOut } from "./common";
import { PressPad } from "./controls";
import { Sign } from "./pieces";
import { Corner, Desk } from "./rooms";
import * as THREE from "three";

export const REACTION_ROOM = { w: 260, d: 200 };
const BUTTONS = [14, 27, 26, 25, 33];
const LEDS = [13, 16, 17, 23, 32];

/** 짝 LED: 꺼지면 흐린 분홍, 켜지면 빨갛게 빛난다 */
function Lamp({ pin, x }: { pin: number; x: number }) {
  const api = useViewerApi();
  const mat = useMemo(() => toonOwn({ color: "#f3d9d9", emissive: "#ff2a1a", emissiveIntensity: 0 }), []);
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame(() => {
    const on = pinLevel(api.getState(), pin);
    mat.emissiveIntensity = on * 3;
    mat.color.set(on > 0.5 ? "#ff3b30" : "#f3d9d9");
  });
  return <group>
    <Cyl r={6.5} h={2} at={[x, 13, -2]} mat={toon("#495057")} />
    <Ball r={5} at={[x, 15, -2]} mat={mat} />
  </group>;
}

function Display() {
  const api = useViewerApi();
  const tex = useMemo(() => canvasTexture(256, 80, () => {}), []);
  const mat = useMemo(() => noOutline(new THREE.MeshBasicMaterial({ map: tex })), [tex]);
  const last = useRef<string | null | undefined>(undefined);
  useEffect(() => () => { tex.dispose(); mat.dispose(); }, [tex, mat]);
  useFrame(() => {
    const s = api.getState(), value = simOut(s)?.tm ?? null;
    if (value === last.current) return;
    last.current = value;
    const cv = tex.image as HTMLCanvasElement, g = cv.getContext("2d")!;
    g.fillStyle = "#10151a"; g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = "#ff5555"; g.font = "bold 60px monospace"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(value ?? "", cv.width / 2, cv.height / 2);
    tex.needsUpdate = true;
    s.invalidate();
  });
  return <group position={[0, 32, -28]}>
    <Box size={[78, 28, 5]} at={[0, 0, -3]} mat={toon("#343a40")} />
    <mesh material={mat} raycast={() => null}><planeGeometry args={[72, 22]} /></mesh>
  </group>;
}

export function ReactionBoard() {
  return <group>
    <Corner w={260} d={200} h={140} />
    <Desk w={220} d={140} top={48} />
    <group position={[0, 48, 0]}>
      <Box size={[196, 12, 96]} at={[0, 6, 0]} mat={toon("#c89b65")} />
      <Box size={[190, 2, 90]} at={[0, 12, 0]} mat={toon("#e7f5ff")} />
      <Display />
      {BUTTONS.map((pin, i) => <group key={pin}>
        <Lamp pin={LEDS[i]} x={-72 + i * 36} />
        <PressPad pin={pin} at={[-72 + i * 36, 14, 23]} label={`${i + 1}번 버튼`} color="#1971c2" size={9} />
        <Sign w={12} h={8} at={[-72 + i * 36, 21, 38]} paint={(g, w, h) => { g.fillStyle = "#1864ab"; g.font = `bold ${h}px system-ui`; g.textAlign = "center"; g.fillText(String(i + 1), w / 2, h * 0.85); }} />
      </group>)}
      <Cyl r={7} h={5} at={[76, 16, -27]} mat={toon("#212529")} />
    </group>
    <Sign w={150} h={16} at={[0, 115, -91]} paint={(g, w, h) => { g.fillStyle = "#1864ab"; g.font = `bold ${h * 0.75}px system-ui`; g.textAlign = "center"; g.fillText("불이 켜지면 짝 버튼을 눌러요", w / 2, h * 0.8); }} />
  </group>;
}
