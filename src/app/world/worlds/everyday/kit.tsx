import { useRef, useState, type ReactNode } from "react";
import type { Group, PointLight } from "three";
import { response } from "@/track/world/response";
import type { ViewerState } from "../../../track/wiring3d/store";
import { useTick } from "../../api";
import { Plant, type PlantKind } from "../../../track/wiring3d/plants";
import { At, Ball, Box, Ground, Label, Slab, Tree, Cloud, mat, useOwnMat } from "../../kit";
export const ink = "#203653",
  ivory = "#fff3d5",
  teal = "#248b92",
  orange = "#fa7338",
  wood = "#b57447",
  gold = "#ffbd3e";
export const seq = (n: number) => Array.from({ length: n }, (_, i) => i);
export const pair = [-1, 1];
export type Pos = [number, number, number];
export function out(s: ViewerState) {
  return s.running && s.sim ? response(s.devices, s.sim.outputs) : undefined;
}
export function Block({ p, d, c, angle = 0 }: { p: Pos; d: Pos; c: string; angle?: number }) {
  return <Box at={p} size={d} mat={mat(c)} rot={[0, 0, angle]} />;
}
export function Sign({ p, text, w = 113, h = 20, c = ink }: { p: Pos; text: string; w?: number; h?: number; c?: string }) {
  return <Label text={text} at={p} w={w} h={h} bg={c} fg="#ffffff" glow={0.25} />;
}
export function Meter({ p, read, w = 116, h = 28 }: { p: Pos; read: (s: ViewerState) => string; w?: number; h?: number }) {
  const [text, set] = useState("—"),
    last = useRef("—"),
    time = useRef(0);
  useTick((s, dt) => {
    time.current += dt;
    if (time.current < 0.12) return;
    time.current = 0;
    const next = s.running ? read(s) : "—";
    if (next !== last.current) set((last.current = next));
  });
  return <Sign p={p} text={text} w={w} h={h} />;
}
export function Light({
  p,
  d = [28, 22, 12],
  color = "#ffcc58",
  round = false,
  shine = false,
  read = (s) => out(s)?.leds[0] ?? 0,
}: {
  p: Pos;
  d?: Pos;
  color?: string;
  round?: boolean;
  shine?: boolean;
  read?: (s: ViewerState) => number;
}) {
  const bulb = useOwnMat("#444958", { emissive: color }),
    light = useRef<PointLight>(null);
  useTick((s) => {
    const power = read(s);
    bulb.emissiveIntensity = power * 2.5;
    if (light.current) light.current.intensity = power * 14000;
  });
  return (
    <>
      {round ? <Ball r={d[0] / 2} at={p} mat={bulb} /> : <Box size={d} at={p} mat={bulb} />}
      {shine && (
        <pointLight ref={light} position={[p[0], p[1] - d[1] / 2 - 5, p[2] + d[2] / 2]} color={color} intensity={0} distance={155} />
      )}
    </>
  );
}
export function RGB({ p, d }: { p: Pos; d: Pos }) {
  const bulb = useOwnMat("#323549", { emissive: "#ffffff" }),
    light = useRef<PointLight>(null);
  useTick((s) => {
    const [r = 0, g = 0, b = 0] = out(s)?.rgb ?? [];
    bulb.emissive.setRGB(r, g, b);
    bulb.emissiveIntensity = 2;
    if (light.current) light.current.color.copy(bulb.emissive);
  });
  return (
    <>
      <Box size={d} at={p} mat={bulb} />
      <pointLight ref={light} position={[p[0], p[1] - 14, p[2] + 15]} distance={196} intensity={24000} />
    </>
  );
}
export function Motion({
  children,
  update,
}: {
  children: ReactNode;
  update: (g: Group, s: ViewerState, dt: number, t: number) => void;
}) {
  const g = useRef<Group>(null),
    clock = useRef({ run: -1, t: 0 });
  useTick((s, dt, w) => {
    if (!g.current) return;
    if (clock.current.run !== w.run) {
      clock.current = { run: w.run, t: 0 };
      g.current.rotation.set(0, 0, 0);
      g.current.position.set(0, 0, 0);
    }
    if (s.running) clock.current.t += dt;
    update(g.current, s, s.running ? dt : 0, clock.current.t);
  });
  return <group ref={g}>{children}</group>;
}
export function Park({ sea = false }: { sea?: boolean }) {
  return (
    <>
      <Ground r={1700} color={sea ? "#3298b6" : "#83ba74"} y={-4} />
      {pair.map((k) => (
        <group key={k}>
          <Cloud at={[k * 310, 235, -530]} s={0.6} />
          {!sea && seq(4).map((i) => <Tree key={i} at={[k * (236 + 47 * (i % 2)), 0, i * 135 - 264]} s={0.62} kind="pine" />)}
        </group>
      ))}
      {!sea && seq(6).map((i) => <Tree key={i} at={[i * 116 - 286, -4, -352]} s={0.66 + (i % 3) * 0.2} />)}
    </>
  );
}
/** pane: 창밖의 하늘 색 · plant: 구석의 화분 (없으면 false) */
export function Room({ wall = "#aed6d6", floor = "#dbac72", window = true, pane = "#68acce", plant = "rubber" }: { wall?: string; floor?: string; window?: boolean; pane?: string; plant?: PlantKind | false }) {
  return (
    <>
      <Ground r={1400} color={floor} y={-0.5} />
      <Block p={[0, 146, -125]} d={[1180, 302, 9]} c={wall} />
      <Block p={[0, 13, -118]} d={[1180, 27, 8]} c={ink} />
      <Block p={[0, 215, -116]} d={[1180, 14, 20]} c={ivory} />
      {seq(13).map((i) => (
        <Block key={i} p={[0, -4, i * 29 - 107]} d={[1180, 8, 28.5]} c={floor} />
      ))}
      {pair.map(k => <group key={k}>
        <Block p={[k*284,113,-117]} d={[12,226,11]} c={ivory}/>
        <Block p={[k*387,103,-118]} d={[162,125,7]} c={ink}/>
        <Block p={[k*387,103,-113]} d={[151,115,4]} c={pane}/>
        <Block p={[k*387,103,-109]} d={[6,118,5]} c={ivory}/>
        <Block p={[k*387,45,-106]} d={[166,7,18]} c={ivory}/>
      </group>)}
      {window && (
        <At at={[-133, 133, -118]}>
          <Block p={[0, 0, 0]} d={[120, 100, 6]} c={ivory} />
          <Block p={[0, 0, 4]} d={[109, 90, 4]} c={pane} />
          <Block p={[0, 0, 8]} d={[6, 98, 5]} c={ivory} />
          <Block p={[0, 0, 8]} d={[119, 6, 5]} c={ivory} />
          <Block p={[0, -50, 9]} d={[134, 8, 22]} c={wood} />
        </At>
      )}
      {plant && (
        <At at={[165, 0, -63]} s={1.12}>
          <Plant kind={plant} />
        </At>
      )}
    </>
  );
}
export function Table({ w = 245 }: { w?: number }) {
  return (
    <>
      <Block p={[0, 55, 0]} d={[w, 9, 95]} c={wood} />
      {pair.map((x) => pair.map((z) => <Block key={x + "-" + z} p={[x * (w / 2 - 14), 27, z * 35]} d={[10, 54, 10]} c={ink} />))}
    </>
  );
}
export function Booth({ text, c = orange, indoor }: { text: string; c?: string; indoor?: boolean }) {
  return (
    <>
      {indoor ? <Room wall="#9fbcbf" window={false} plant={false}/> : <Park />}
      <Slab size={[580, 305]} at={[0, 0]} color="#f1ce99" />
      {pair.map((k) => (
        <Block key={k} p={[k * 130, 90, -32]} d={[11, 180, 11]} c={wood} />
      ))}
      {seq(13).map((i) => (
        <Block key={i} p={[24 * (i - 6), 174, -27]} d={[24, 15, 116]} c={i % 2 ? ivory : c} />
      ))}
      <Sign p={[0, 172, 32]} text={text} w={160} h={24} />
      <Block p={[0, 25, 0]} d={[270, 50, 97]} c={c} />
      <Block p={[0, 52, 0]} d={[286, 7, 103]} c={ivory} />
    </>
  );
}
