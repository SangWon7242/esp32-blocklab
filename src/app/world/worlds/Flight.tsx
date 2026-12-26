import { useRef, useState } from "react";
import { useThree } from "@react-three/fiber";
import type { Group } from "three";
import { FINISH, flightOver, flightSpeed, fly, heightOf, RING, startFlight, type FlightState, type Hazard } from "@/track/world/flight";
import type { Tilt } from "@/track/sim/engine";
import { newRun, setBanner, setFact, unmeasured, useTick } from "../api";
import { At, Ball, Box, Cloud, Cyl, Ground, Slab, Tree, ease, mat, useOwnMat } from "../kit";
import { Star } from "./star";

/*
 * 비행기의 자세는 센서의 앞뒤 · 옆 기울기 그대로다 (오르내리는 것은 앞뒤 기울기만 정한다).
 * 비행기는 화면 안 제자리에서 높이만 바뀌고, 하늘길이 다가온다 (x = 물건의 자리 - 날아간 거리).
 * 섬 · 구름은 지나간 것을 앞으로 다시 보내 끝없이 이어진다. 멀리 있는 것일수록 천천히 지나간다.
 */
const AHEAD = 620, BEHIND = -470;
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const loop = (x: number, from: number, span: number) => from + ((((x - from) % span) + span) % span);

function Plane({ x, game, pose, lamp }: { x: number; game: { current: FlightState }; pose: { current: Tilt }; lamp: ReturnType<typeof useOwnMat> }) {
  const body = useRef<Group>(null), prop = useRef<Group>(null), clock = useRef(0), bank = useRef(0);
  useTick((s, dt) => {
    const g = game.current, p = body.current;
    if (s.running) clock.current += dt;
    if (prop.current) prop.current.rotation.x += dt * (g.running ? 34 : 7);
    if (!p) return;
    const idle = g.running ? 0 : Math.sin(clock.current * 2.2) * 4;
    p.position.y = g.y + idle;
    p.rotation.z = ease(p.rotation.z, (pose.current.pitch * Math.PI) / 180, dt, 12);
    bank.current = ease(bank.current, (-pose.current.roll * Math.PI) / 180, dt, 12);
    p.rotation.x = bank.current + (g.safe ? Math.sin(g.safe * 22) * 0.5 : 0);
    p.visible = !g.safe || Math.floor(g.safe * 12) % 3 !== 0;
  });
  const red = mat("#e8553a"), cream = mat("#fff3dc"), dark = mat("#2b3a4c");
  return (
    <group ref={body} position={[x, 70, 0]}>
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

/** 몬스터: 둥근 털뭉치에 뿔 · 날개. 비행기 쪽을 노려보며 오르내린다 */
function Monster({ color }: { color: string }) {
  const wings = useRef<(Group | null)[]>([]), clock = useRef(0);
  useTick((_s, dt) => {
    clock.current += dt;
    wings.current.forEach((w, i) => { if (w) w.rotation.x = (i ? 1 : -1) * (0.25 + Math.sin(clock.current * 9) * 0.55); });
  });
  const skin = mat(color), white = mat("#ffffff"), dark = mat("#241a33");
  return (
    <group rotation={[0, 0.62, 0]}>
      <Ball at={[0, 0, 0]} r={17} mat={skin} />
      {[-1, 1].map((side, i) => (
        <group key={side}>
          <Cyl at={[-2, 17, side * 8]} rot={[side * 0.35, 0, 0]} r={3.4} r2={0.6} h={11} mat={mat("#ffd35c")} />
          <Ball at={[-13, 4.5, side * 6.4]} r={5.4} mat={white} />
          <Ball at={[-17.2, 4, side * 6]} r={2.5} mat={dark} />
          <Box size={[2, 2.2, 9]} at={[-16, 10.6, side * 6.6]} mat={dark} rot={[side * -0.45, 0, 0]} />
          <group ref={(g) => { wings.current[i] = g; }} position={[3, 3, side * 14]}>
            <Box size={[16, 2, 20]} at={[0, 0, side * 10]} mat={skin} />
            <Box size={[9, 1.8, 10]} at={[2, 0, side * 23]} mat={skin} />
          </group>
        </group>
      ))}
      <Box size={[2, 5.5, 13]} at={[-15.4, -6.5, 0]} mat={dark} />
      {[-1, 0, 1].map((k) => <Box key={k} size={[2.4, 2.6, 2.4]} at={[-16, -5, k * 4]} mat={white} />)}
    </group>
  );
}

function Obstacle({ hazard, color }: { hazard: Hazard; color: string }) {
  if (hazard.kind === "monster") return <Monster color={color} />;
  if (hazard.kind === "storm") return (
    <>
      {([[0, 0, 0, 19], [-19, -3, 4, 13], [19, -4, 2, 14], [-7, 10, -4, 14], [10, 9, 3, 13]] as const).map(([x, y, z, r], i) => <Ball key={i} at={[x, y, z]} r={r} mat={mat(i % 2 ? "#59627a" : "#6b7590")} />)}
      <Box size={[5, 15, 3]} at={[-2, -22, 9]} mat={mat("#ffd43b", { emissive: "#ffb300", glow: 1 })} rot={[0, 0, -0.5]} />
      <Box size={[5, 14, 3]} at={[-1, -31, 9]} mat={mat("#ffd43b", { emissive: "#ffb300", glow: 1 })} rot={[0, 0, -0.5]} />
    </>
  );
  // 바위: 원점이 꼭대기다
  const h = hazard.y + 8;
  return (
    <>
      <Cyl at={[0, -h / 2, 0]} r={5 + h * 0.18} r2={5} h={h} mat={mat("#8a7466")} seg={7} />
      <Cyl at={[0, -7, 0]} r={8} r2={5.2} h={15} mat={mat("#fff7ea")} seg={7} />
      <Cyl at={[17, -h * 0.68, 9]} r={13} r2={3} h={h * 0.62} mat={mat("#75604f")} seg={6} />
    </>
  );
}

/** 바다에 뜬 작은 섬 */
function Island({ big }: { big: boolean }) {
  return (
    <group scale={big ? 1.5 : 1}>
      <Cyl at={[0, 1, 0]} r={64} r2={56} h={5} mat={mat("#efd9a4")} seg={20} />
      <Cyl at={[-4, 7, 0]} r={47} r2={38} h={9} mat={mat("#7fbf6a")} seg={18} />
      <Tree at={[-18, 10, -6]} s={0.2} /><Tree at={[12, 10, -12]} s={0.27} />
      {big ? <Cyl at={[2, 18, 12]} r={8} r2={7} h={18} mat={mat("#fff3dc")} /> : <Tree at={[4, 10, 14]} s={0.17} />}
      {big && <Cyl at={[2, 31, 12]} r={11} r2={0.5} h={11} mat={mat("#e8553a")} />}
    </group>
  );
}

const MONSTERS = ["#8d5bd6", "#2f9e8f", "#d6568c"];

const LEVEL: Tilt = { pitch: 0, roll: 0 };

export function Flight() {
  const pose = useRef(LEVEL);
  const seen = useRef({ run: -1 }), game = useRef(startFlight()), clock = useRef(0), pop = useRef<number[]>([]);
  const [course, show] = useState(game.current.course);
  const rings = useRef<(Group | null)[]>([]), stars = useRef<(Group | null)[]>([]), hazards = useRef<(Group | null)[]>([]);
  const near = useRef<(Group | null)[]>([]), far = useRef<(Group | null)[]>([]), waves = useRef<Group>(null), runway = useRef<Group>(null);
  // 비행기가 서는 자리: 폰처럼 좁은 화면에서는 가운데 쪽으로 당겨 화면 끝에 잘리지 않게 한다
  const home = useThree((s) => (s.size.width < s.size.height ? -72 : -150));
  const lamp = useOwnMat("#5b6675", { emissive: "#ffb13d" });
  useTick((s, dt, w) => {
    if (newRun(w, seen.current)) {
      game.current = startFlight(w.run + 1);
      pop.current = [];
      show(game.current.course);
    }
    const g = game.current;
    const gyro = s.devices.find((d) => d.kind === "gyro"), led = s.devices.find((d) => d.kind === "led");
    const live = Boolean(s.running && s.sim && gyro && !unmeasured(s, gyro));
    const tilt = (live && gyro && s.sim?.inputs.gyro[gyro.part]) || LEVEL;
    if (live) fly(g, tilt.pitch, dt);
    pose.current = flightOver(g) ? LEVEL : tilt;
    const over = flightOver(g), won = over && g.lives > 0;
    // 날개 끝 등은 코드가 켠 LED 그대로다
    lamp.emissiveIntensity = s.running && led && s.sim?.outputs.pins[led.pin] ? 2.8 : 0;
    clock.current += dt;
    const t = clock.current, put = (o: Group | null, x: number) => {
      if (!o) return false;
      o.position.x = home + x - g.x;
      return (o.visible = o.position.x > BEHIND && o.position.x < AHEAD);
    };
    g.course.rings.forEach((r, i) => {
      const o = rings.current[i];
      if (!put(o, r.x) || !o) return;
      const k = (pop.current[i] = ease(pop.current[i] ?? 0, g.passed.has(i) ? 1 : 0, dt, 7));
      o.position.y = r.y;
      o.scale.setScalar(1 + k * 0.7);
      if (k > 0.95) o.visible = false;
      if (g.missed.has(i)) o.scale.setScalar(0.8);
    });
    g.course.stars.forEach((r, i) => {
      const o = stars.current[i];
      if (!put(o, r.x) || !o) return;
      const k = ease(o.scale.x, g.got.has(i) ? 0.001 : 1, dt, 14);
      o.scale.setScalar(k);
      o.position.y = r.y + Math.sin(t * 3 + i) * 2 + (1 - k) * 34;
      o.rotation.y = Math.sin(t * 2.4 + i) * 0.8;
      if (k < 0.02) o.visible = false;
    });
    g.course.hazards.forEach((h, i) => {
      const o = hazards.current[i];
      if (put(o, h.x) && o) { o.position.y = heightOf(h, g.running ? g.time : t); o.rotation.z = g.hit.has(i) && h.kind !== "rock" ? ease(o.rotation.z, 0.9, dt, 6) : 0; }
    });
    put(runway.current, FINISH);
    // 출발 전에도 구름은 천천히 흐른다
    const drift = g.x + t * 6;
    near.current.forEach((o, i) => { if (o) o.position.x = loop(i * 330 - drift, -760, 1650); });
    far.current.forEach((o, i) => { if (o) o.position.x = loop(i * 300 - drift * 0.35, -1200, 2700); });
    if (waves.current) waves.current.position.x = -((drift * 1) % 120);
    setFact(s, "rings", g.passed.size);
    setFact(s, "stars", g.got.size);
    setFact(s, "lives", g.lives);
    setFact(s, "finished", won);
    setFact(s, "height", Math.round(g.y));
    setFact(s, "far", Math.round(g.x));
    setFact(s, "speed", Math.round(flightSpeed(g)));
    const score = `링 ${g.passed.size} / ${g.course.rings.length} · 별 ${g.got.size} / ${g.course.stars.length}`;
    if (won) setBanner(s, "활주로 도착!", score, true);
    else if (over) setBanner(s, "세 번 부딪혔어요", score, true);
    else if (!g.running) setBanner(s, "앞을 들면 이륙!", !live && w.real ? "보드의 기울기 값을 기다리고 있어요" : "들면 떠오르고, 숙이면 내려와요");
    else if (g.safe) setBanner(s, "쿵!", `남은 기회 ${g.lives}번`);
    else setBanner(s);
  });
  return (
    <>
      <Ground r={3200} color="#4db4d8" y={-6} />
      <group ref={waves}>
        {range(40).map((i) => <Slab key={i} at={[(i % 14) * 120 - 700 + (i % 3) * 37, 190 - (i % 5) * 120]} size={[42, 3]} color="#8fd4ea" y={-4} />)}
      </group>
      {range(5).map((i) => <group key={i} ref={(g) => { near.current[i] = g; }} position={[0, -5, -150 - (i % 2) * 130]}><Island big={i % 2 === 0} /></group>)}
      {range(9).map((i) => <group key={i} ref={(g) => { far.current[i] = g; }}><Cloud at={[0, 190 + (i % 3) * 95, -620 - (i % 2) * 160]} s={0.8 + (i % 3) * 0.3} drift={0} /></group>)}
      <Plane x={home} game={game} pose={pose} lamp={lamp} />
      {course.rings.map((_, i) => (
        <group key={i} ref={(g) => { rings.current[i] = g; }} rotation={[0, 0.95, 0]} visible={false}>
          <mesh material={mat("#ffc51f", { emissive: "#ff9d00", glow: 0.4 })} castShadow><torusGeometry args={[RING + 4, 4, 12, 40]} /></mesh>
          <mesh material={mat("#e8553a")}><torusGeometry args={[RING + 4, 4.3, 12, 8, Math.PI / 5]} /></mesh>
          <mesh material={mat("#e8553a")} rotation={[0, 0, Math.PI]}><torusGeometry args={[RING + 4, 4.3, 12, 8, Math.PI / 5]} /></mesh>
        </group>
      ))}
      {course.stars.map((_, i) => <group key={i} ref={(g) => { stars.current[i] = g; }} visible={false}><Star s={1} /></group>)}
      {course.hazards.map((h, i) => <group key={`${h.kind}${h.x}`} ref={(g) => { hazards.current[i] = g; }} visible={false}><Obstacle hazard={h} color={MONSTERS[i % 3]} /></group>)}
      <group ref={runway} visible={false}>
        <Box size={[520, 14, 130]} at={[190, 2, 0]} mat={mat("#6aa95c")} />
        <Slab size={[480, 58]} at={[190, 0]} color="#46525f" y={9.6} />
        {range(9).map((i) => <Slab key={i} size={[26, 4]} at={[i * 50 - 10, 0]} color="#ffffff" y={10} />)}
        <At at={[110, 9, -46]}><Cyl at={[0, 32, 0]} r={10} r2={7} h={64} mat={mat("#fff3dc")} /><Box size={[30, 18, 30]} at={[0, 72, 0]} mat={mat("#4f86a6")} /><Box size={[36, 5, 36]} at={[0, 84, 0]} mat={mat("#e8553a")} /></At>
      </group>
    </>
  );
}
