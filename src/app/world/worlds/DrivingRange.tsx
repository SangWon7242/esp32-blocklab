import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { beside, cones, drive, gates, ROAD, startCar, stars, track, type Stick } from "@/track/world/drive";
import type { ViewerState } from "../../track/wiring3d/store";
import { newRun, setBanner, setFact, useTick } from "../api";
import { At, Box, Car, Cyl, Ground, Person, Slab, Tree, ease, mat, useOwnMat } from "../kit";
import { Star } from "./star";

/** 길 위에 까는 띠 (안쪽 a ~ 바깥쪽 b) */
function ribbon(a: number, b: number, y: number) {
  const pos: number[] = [], index: number[] = [], n = track.length;
  for (let i = 0; i < n; i++) {
    const [ax, az] = beside(i, a), [bx, bz] = beside(i, b);
    pos.push(ax, y, az, bx, y, bz);
    const p = i * 2, q = ((i + 1) % n) * 2;
    index.push(p, p + 1, q, q, p + 1, q + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(index);
  return g;
}

const KERBS = track.length * 2;
function Road() {
  const surface = useMemo(() => ribbon(-ROAD, ROAD, 1), []);
  const edges = useMemo(() => [-1, 1].map(k => ribbon(k * ROAD - 2, k * ROAD - 1, 1.15)), []);
  const asphalt = useMemo(() => new THREE.MeshStandardMaterial({ color: "#46525f", roughness: 0.92, side: THREE.DoubleSide }), []);
  const kerb = useRef<THREE.InstancedMesh>(null), dash = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new THREE.Object3D(), red = new THREE.Color("#e8553a"), white = new THREE.Color("#fff6e4");
    const put = (mesh: THREE.InstancedMesh | null, k: number, i: number, side: number, long: number) => {
      const n = track.length, [ax, az] = beside(i, side), [bx, bz] = beside((i + 1) % n, side);
      o.position.set((ax + bx) / 2, side ? 1.4 : 1.3, (az + bz) / 2);
      o.rotation.y = Math.atan2(az - bz, bx - ax);
      o.scale.set(Math.hypot(bx - ax, bz - az) * long, 1, 1);
      o.updateMatrix();
      mesh?.setMatrixAt(k, o.matrix);
    };
    track.forEach((_, i) => {
      [-1, 1].forEach((side, k) => { put(kerb.current, i * 2 + k, i, side * (ROAD + 2.5), 1.06); kerb.current?.setColorAt(i * 2 + k, (i >> 1) % 2 ? red : white); });
      if (i % 3 === 0) put(dash.current, i / 3, i, 0, 1.32);
    });
    for (const m of [kerb.current, dash.current]) if (m) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); }
    return () => { surface.dispose(); edges.forEach(g => g.dispose()); asphalt.dispose(); };
  }, [surface, asphalt, edges]);
  return (
    <>
      {edges.map((edge,i) => <mesh key={i} geometry={edge} receiveShadow><meshStandardMaterial color="#eeeadd" side={THREE.DoubleSide}/></mesh>)}
      <mesh geometry={surface} material={asphalt} receiveShadow />
      <instancedMesh ref={kerb} args={[undefined, undefined, KERBS]} receiveShadow><boxGeometry args={[1, 2.4, 6]} /><meshStandardMaterial roughness={0.8} /></instancedMesh>
      <instancedMesh ref={dash} args={[undefined, undefined, track.length / 3]}><boxGeometry args={[1, 0.3, 1.1]} /><meshStandardMaterial color="#dfe6ea" roughness={0.9} /></instancedMesh>
    </>
  );
}

/** 문마다 길 양쪽의 깃발. 다음에 지날 문만 노랗게 서고 위에 화살표가 뜬다 */
function Gate({ index }: { index: number }) {
  const at = Math.round(((index + 1) * track.length) / gates.length) % track.length;
  const finish = index === gates.length - 1;
  const paint = useOwnMat("#93a3ae", { emissive: "#ff9d00" });
  const arrow = useRef<THREE.Group>(null), clock = useRef(0);
  useTick((_s, dt, w) => {
    const next = Number(w.facts.gates ?? 0) === index;
    paint.color.set(next ? "#ffc51f" : "#93a3ae");
    paint.emissiveIntensity = next ? 0.6 : 0;
    clock.current += dt;
    if (arrow.current) { arrow.current.visible = next; arrow.current.position.y = 46 + Math.sin(clock.current * 5) * 5; }
  });
  const [cx, cz] = gates[index];
  return (
    <>
      {[-1, 1].map((side) => {
        const [x, z] = beside(at, side * (ROAD + 10));
        return (
          <At key={side} at={[x, 0, z]}>
            <Cyl r={1.6} h={36} at={[0, 18, 0]} mat={mat("#fff6e4")} />
            <mesh position={[8, 30, 0]} rotation={[0, 0, -Math.PI / 2]} material={paint} castShadow><coneGeometry args={[6, 14, 3]} /></mesh>
          </At>
        );
      })}
      <group ref={arrow} position={[cx, 46, cz]} visible={false}>
        <mesh rotation={[Math.PI, 0, 0]} material={paint}><coneGeometry args={[9, 17, 4]} /></mesh>
      </group>
      {finish && Array.from({ length: 18 }, (_, i) => (
        <Slab key={i} size={[6, 6]} at={[cx + (Math.floor(i / 9) - 0.5) * 6, cz + ((i % 9) - 4) * 6]} color={(i + Math.floor(i / 9)) % 2 ? "#20262d" : "#ffffff"} y={1.7} />
      ))}
    </>
  );
}

function RoadCone({ index, state }: { index: number; state: { current: ReturnType<typeof startCar> } }) {
  const g = useRef<THREE.Group>(null);
  useTick((_s, dt) => {
    if (!g.current) return;
    const down = state.current.down.has(index);
    g.current.rotation.z = ease(g.current.rotation.z, down ? 1.5 : 0, dt, 12);
    g.current.position.y = ease(g.current.position.y, down ? 5 : 1, dt, 12);
  });
  const [x, z] = cones[index];
  return (
    <group ref={g} position={[x, 1, z]}>
      <Cyl r={8} h={2} at={[0, 1, 0]} mat={mat("#e2571d")} seg={4} />
      <Cyl r={6} r2={1.4} h={19} at={[0, 11, 0]} mat={mat("#ff6a1f")} />
      <Cyl r={4.4} r2={2.9} h={5.4} at={[0, 11.5, 0]} mat={mat("#fff6e4")} />
    </group>
  );
}

/** 구경꾼: 바퀴를 마치면 손을 흔든다 */
function Fan({ at, turn, shirt, cheer }: { at: [number, number, number]; turn: number; shirt: string; cheer: { current: number } }) {
  const gait = useRef({ speed: 0, wave: 0 });
  useTick(() => { gait.current.wave = cheer.current > 0 ? 1 : 0; });
  return <At at={at} rotY={turn}><Person scale={0.27} gait={gait} look={{ shirt }} /></At>;
}

/** 지금 조이스틱 값. 실제 보드에서는 코드가 읽은 축만 안다 (X 만 읽으면 y 는 null) */
function stickOf(s: ViewerState): Stick | undefined {
  const d = s.devices.find((v) => v.kind === "joystick"), w = s.world;
  const j = d && s.sim?.inputs.joy[d.part];
  if (!s.running || !d || !j || !w) return undefined;
  if (!w.real) return j;
  const x = w.measured?.has(`joystick-${d.part}:x`), y = w.measured?.has(`joystick-${d.part}:y`);
  return x || y ? { x: x ? j.x : 0, y: y ? j.y : null } : undefined;
}

/** 주행장 둘레의 나무 (x · z · 크기). 앞쪽은 길을 가리지 않게 비워 둔다 */
const OUTSIDE = Array.from({ length: 34 }, (_, i): [number, number, number] => {
  const t = i / 33, side = t < 0.5 ? -1 : 1, k = t < 0.5 ? t * 2 : (t - 0.5) * 2;
  return i % 2 ? [side * (330 + (i % 5) * 46), 230 - k * 560, 0.34 + (i % 4) * 0.05] : [side * (30 + k * 420), -262 - (i % 3) * 58, 0.36 + (i % 4) * 0.06];
});

export function DrivingRange() {
  const car = useRef(startCar()), seen = useRef({ run: -1 }), body = useRef<THREE.Group>(null), wheels = useRef(0);
  const starRefs = useRef<(THREE.Group | null)[]>([]), clock = useRef(0), cheer = useRef(0), best = useRef(0);
  useTick((s, dt, w) => {
    if (newRun(w, seen.current)) { car.current = startCar(); cheer.current = 0; }
    const c = car.current, stick = stickOf(s), laps = c.laps;
    drive(c, stick, dt);
    if (c.laps > laps) { cheer.current = 4; best.current = best.current ? Math.min(best.current, c.last.time) : c.last.time; }
    cheer.current = Math.max(0, cheer.current - (s.running ? dt : 0));
    clock.current += dt;
    wheels.current = c.speed / 0.13;
    if (body.current) {
      body.current.position.set(c.x, c.grass && c.speed ? 1.6 + Math.sin(clock.current * 38) * 0.7 : 1.6, c.z);
      body.current.rotation.set(0, c.yaw + (c.stun ? Math.sin(c.stun * 30) * 0.16 : 0), 0);
    }
    starRefs.current.forEach((g, i) => {
      if (!g) return;
      const k = ease(g.scale.x, c.got.has(i) ? 0.001 : 1, dt, 14);
      g.scale.setScalar(k);
      g.visible = k > 0.02;
      g.rotation.y = clock.current * 2.2 + i;
      g.position.y = 15 + Math.sin(clock.current * 3 + i) * 2 + (1 - k) * 26;
    });
    setFact(s, "laps", c.laps);
    setFact(s, "gates", c.passed);
    setFact(s, "stars", c.got.size);
    setFact(s, "cones", c.down.size);
    setFact(s, "lastStars", c.last.stars);
    setFact(s, "lastCones", c.last.cones);
    setFact(s, "lapTime", c.time);
    setFact(s, "best", best.current);
    setFact(s, "carX", Math.round(c.x));
    setFact(s, "carZ", Math.round(c.z));
    setFact(s, "carSpeed", Math.round(c.speed));
    const wheel = stick?.y === null;
    if (cheer.current) setBanner(s, `완주! ${c.last.time.toFixed(1)}초`, `별 ${c.last.stars} / ${stars.length} · 쓰러뜨린 콘 ${c.last.cones} · 최고 ${best.current.toFixed(1)}초`);
    else if (!c.rolling) setBanner(s, "조이스틱을 밀면 출발!", !stick && w.real ? "보드의 조이스틱 값을 기다리고 있어요" : wheel ? "지금 코드는 X 만 읽어요. 조이스틱은 핸들이 되고, 차는 저절로 나아가요" : "노란 깃발을 따라 한 바퀴 돌아요");
    else if (c.grass) setBanner(s, "잔디예요", "느려졌어요. 길로 돌아가요");
    else setBanner(s);
  });
  return (
    <>
      <Ground r={2600} color="#7db560" y={-1} />
      <Slab size={[540, 390]} at={[0, 0]} color="#8cc46e" />
      {OUTSIDE.map(([x, z, s], i) => <Tree key={i} at={[x, 0, z]} s={s} kind={i % 3 ? "round" : "pine"} />)}
      <Road />
      {gates.map((_, i) => <Gate key={i} index={i} />)}
      {stars.map(([x, z], i) => <group key={i} position={[x, 15, z]} ref={(g) => { starRefs.current[i] = g; }}><Star s={0.95} /></group>)}
      {cones.map((_, i) => <RoadCone key={i} index={i} state={car} />)}
      {/* 중앙 잔디는 차가 코스를 벗어날 수 있어 장애물을 두지 않는다. 관람석은 경계 밖이다. */}
      {[-1,1].map(k=><At key={k} at={[k*135,0,-220]}>
        <Slab size={[177,60]} at={[0,0]} y={0} color="#79838d"/>
        {[0,1,2].map(row=><At key={row} at={[0,0,17-16*row]}>
          <Box size={[155,7+row*7,16]} at={[0,3.5+3.5*row,0]} mat={mat("#dae0df")}/>
          {[-1,0,1].map(seat=><Box key={seat} size={[46,3,11]} at={[seat*50,8+row*7,0]} mat={mat((row+seat)%2?"#3978b6":"#efa14b")}/>)}
        </At>)}
        {[-1,1].map(x=><Box key={x} size={[2,42,2]} at={[x*74,21,-23]} mat={mat("#394956")}/>)}
        <Box size={[165,3,22]} at={[0,43,-20]} mat={mat("#2b5279")}/>
      </At>)}
      {[-1,1].map(k=><At key={k} at={[k*85,0,13]}>
        {[0,1,2].map(i=><Slab key={i} size={[11,34]} at={[i*18-18,0]} y={.7} rotY={-.4} color={i===0?"#ffb540":"#eef4db"}/>)}
      </At>)}
      {([[-60, 176, "#1584c9"], [-34, 180, "#d9480f"], [30, 178, "#7a4fc0"], [58, 176, "#2f9e44"]] as const).map(([x, z, shirt]) => <Fan key={x} at={[x, 0, z]} turn={Math.PI} shirt={shirt} cheer={cheer} />)}
      <group ref={body} scale={0.13}><Car speed={wheels} look={{ color: "#ff5a1f", roofBox: "#fff1c7" }} lights={0.6} /></group>
    </>
  );
}
