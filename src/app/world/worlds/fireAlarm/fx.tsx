import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Glow } from "../../kit";
import { HEADS, SPOT, WALL, WALL_Y, clamp01, useStep, type FireState } from "./layout";

/*
 * 불 · 연기 · 소화 가루 · 스프링클러 물. 모두 방 기준 자리에서 그린다 (경보 장치와 함께 옮겨 다닌다).
 * 값은 FireState 를 읽기만 한다 — 불을 키우고 끄는 일은 장면(fireAlarm.tsx)이 한다.
 */

const dummy = new THREE.Object3D();
const hide = (m: THREE.InstancedMesh, i: number) => { dummy.position.set(0, -500, 0); dummy.scale.setScalar(0.0001); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); };
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/* ── 불꽃 ── */

/** 불꽃 한 가닥: [둘레 자리(각도) · 가운데에서 떨어진 정도 · 높이 · 굵기 · 겹(0 바깥 ~ 2 속)] */
const TONGUES: [number, number, number, number, number][] = [
  [0.2, 1, 0.8, 1, 0], [1.5, 0.9, 0.95, 1.05, 0], [2.8, 1, 0.75, 0.95, 0], [4.1, 0.85, 0.9, 1, 0], [5.3, 1, 0.7, 0.9, 0],
  [0.9, 0.45, 1.1, 0.9, 1], [3.2, 0.5, 1.2, 0.85, 1], [5.0, 0.4, 1.05, 0.8, 1],
  [2.0, 0.12, 0.8, 0.55, 2], [4.4, 0.1, 0.9, 0.5, 2],
];
const TONGUE_COLOR = ["#ff5a1f", "#ff9a1f", "#ffe27a"];

export function Fire({ st }: { st: FireState }) {
  const mesh = useRef<THREE.InstancedMesh>(null), light = useRef<THREE.PointLight>(null), halo = useRef<THREE.Group>(null);
  const power = useRef(0), t = useRef(0), shown = useRef(0);
  const { geo, mat } = useMemo(() => {
    const pts = [[0, 0], [0.3, 0.1], [0.44, 0.3], [0.34, 0.58], [0.15, 0.84], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y));
    return { geo: new THREE.LatheGeometry(pts, 7), mat: new THREE.MeshBasicMaterial({ toneMapped: false }) };
  }, []);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const c = new THREE.Color();
    TONGUES.forEach((tg, i) => { m.setColorAt(i, c.set(TONGUE_COLOR[tg[4]])); hide(m, i); });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, []);
  useStep(st, (dt) => {
    const m = mesh.current;
    if (!m) return;
    t.current += dt;
    // 보이는 크기는 살짝 늦게 따라간다 (꺼질 때 뚝 끊기지 않게)
    shown.current += (st.fire - shown.current) * Math.min(1, dt * 9);
    const f = shown.current < 0.004 ? 0 : shown.current, time = t.current;
    const spread = 7 + 44 * Math.pow(f, 0.8), tall = 26 + 118 * Math.pow(f, 0.72), wide = 11 + 30 * Math.pow(f, 0.7);
    for (let i = 0; i < TONGUES.length; i++) {
      if (!f) { hide(m, i); continue; }
      const tg = TONGUES[i], ang = tg[0], far = tg[1], hk = tg[2], wk = tg[3], layer = tg[4];
      const ph = i * 1.7, flick = 0.84 + 0.16 * Math.sin(time * (7.5 + i * 1.1) + ph) + 0.07 * Math.sin(time * 19 + ph * 2.3);
      dummy.position.set(Math.cos(ang) * spread * far, 0, Math.sin(ang) * spread * far * 0.45 + layer * 2.5);
      dummy.rotation.set(0.1 * Math.cos(time * 2.6 + ph), 0, 0.16 * Math.sin(time * 3.4 + ph));
      dummy.scale.set(wide * wk * (1.12 - 0.12 * flick) * 2, tall * hk * flick, wide * wk * 1.7);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
    const beat = 0.85 + 0.15 * Math.sin(time * 11) * Math.sin(time * 7.3);
    power.current = f ? Math.min(0.5, 0.1 + f * 0.42) * beat : 0;
    if (halo.current) halo.current.scale.setScalar(0.5 + f * 1.1);
    if (light.current) light.current.intensity = f ? (26000 + 120000 * f) * beat : 0;
  });
  return (
    <group position={SPOT}>
      <instancedMesh ref={mesh} args={[geo, mat, TONGUES.length]} frustumCulled={false} raycast={() => null} />
      <group ref={halo} position={[0, 40, 12]}><Glow at={[0, 0, 0]} size={300} color="#ffa63d" power={power} /></group>
      <pointLight ref={light} position={[0, 70, 40]} color="#ff9a3c" intensity={0} distance={900} decay={2} />
    </group>
  );
}

/* ── 연기 ── */

const RISE = 40, HANG = 12;
/** 방 안에 머무는 연기 덩이의 자리 (불이 커질수록 짙어진다) */
const HANG_AT: [number, number, number, number][] = [
  [-120, 228, -110, 70], [-30, 240, -90, 84], [70, 232, -120, 76], [150, 244, -70, 66], [-160, 250, -20, 62], [-60, 262, 10, 80],
  [40, 252, -10, 72], [130, 262, 40, 64], [-110, 204, -60, 58], [10, 208, -130, 60], [100, 200, -40, 54], [-20, 290, -60, 90],
];

export function Smoke({ st }: { st: FireState }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const p = useRef(Array.from({ length: RISE }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 9, life: 1, size: 0 })));
  const acc = useRef(0), t = useRef(0);
  const { geo, mat, thin, thick } = useMemo(() => ({
    geo: new THREE.IcosahedronGeometry(1, 1),
    mat: new THREE.MeshStandardMaterial({ color: "#a3a6ab", transparent: true, opacity: 0.6, depthWrite: false, roughness: 1, flatShading: true }),
    thin: new THREE.Color("#a9acb1"), thick: new THREE.Color("#6a6d74"),
  }), []);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    for (let i = 0; i < RISE + HANG; i++) hide(m, i);
    m.instanceMatrix.needsUpdate = true;
  }, []);
  useStep(st, (dt) => {
    const m = mesh.current;
    if (!m) return;
    t.current += dt;
    const f = st.fire, fan = st.o.fan;
    // 피어오르는 연기: 불이 클수록 많이
    acc.current += dt * (f > 0 ? 3 + 10 * f + (st.tooLate ? 5 : 0) : 0);
    for (let i = 0; i < RISE; i++) {
      const q = p.current[i];
      if (q.age >= q.life) {
        if (acc.current < 1) continue;
        acc.current -= 1;
        const sp = 6 + 40 * f;
        q.x = SPOT[0] + rnd(-sp, sp); q.y = SPOT[1] + 24 + 70 * f + rnd(0, 20); q.z = SPOT[2] + rnd(-sp, sp) * 0.4;
        q.vx = rnd(-8, 14); q.vy = rnd(46, 78); q.vz = rnd(-4, 12);
        q.age = 0; q.life = rnd(2.8, 4.4); q.size = (13 + 24 * f) * rnd(0.8, 1.25);
      }
      // 환풍기가 돌면 그쪽으로 빨려 가며 빨리 사라진다
      q.age += dt * (fan ? 2.1 : 1);
      if (fan) { q.vx += (WALL.fan - q.x) * dt * 1.6; q.vy += (WALL_Y - q.y) * dt * 1.2; q.vz += (-160 - q.z) * dt * 1.2; }
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      q.vy *= 1 - dt * 0.25;
    }
    for (let i = 0; i < RISE; i++) {
      const q = p.current[i], k = q.age / q.life;
      if (k >= 1) { hide(m, i); continue; }
      const env = Math.min(1, q.age / 0.45) * (1 - THREE.MathUtils.smoothstep(k, 0.62, 1));
      dummy.position.set(q.x, q.y, q.z);
      dummy.rotation.set(q.age * 0.5, i, q.age * 0.3);
      dummy.scale.setScalar(Math.max(0.0001, q.size * (1 + k * 1.5) * env));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    // 방 안에 깔리는 연기
    const dense = clamp01(st.smoke / 1.25);
    for (let k = 0; k < HANG; k++) {
      const at = HANG_AT[k], size = at[3], i = RISE + k, on = clamp01(dense * 1.6 - k * 0.05);
      if (on < 0.02) { hide(m, i); continue; }
      dummy.position.set(at[0] + Math.sin(t.current * 0.4 + k) * 12, at[1] + Math.sin(t.current * 0.6 + k * 2) * 7, at[2] + Math.cos(t.current * 0.35 + k) * 8);
      dummy.rotation.set(t.current * 0.1 + k, t.current * 0.14 + k * 2, 0);
      dummy.scale.set(size * on * 1.25, size * on * 0.8, size * on);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
    mat.color.copy(thin).lerp(thick, clamp01((st.smoke - 0.55) / 0.6));
    mat.opacity = 0.56 + 0.2 * clamp01((st.smoke - 0.55) / 0.6);
  });
  return <instancedMesh ref={mesh} args={[geo, mat, RISE + HANG]} frustumCulled={false} raycast={() => null} renderOrder={2} />;
}

/* ── 소화 가루 · 김 ── */

const DUST = 20;
type Dust = { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; size: number };

/** 쉬는 알갱이 하나를 (x, y, z) 에서 날린다. aim 이면 불 쪽으로 (소화 가루), 아니면 위로 (김) */
function puff(pool: Dust[], x: number, y: number, z: number, aim: boolean) {
  let q: Dust | null = null;
  for (let i = 0; i < pool.length; i++) if (pool[i].age >= pool[i].life) { q = pool[i]; break; }
  if (!q) return;
  q.x = x; q.y = y; q.z = z;
  if (aim) {
    const T = rnd(0.45, 0.7);
    q.vx = (SPOT[0] + rnd(-30, 30) - q.x) / T; q.vy = (SPOT[1] + rnd(10, 70) - q.y) / T; q.vz = (SPOT[2] + rnd(-10, 20) - q.z) / T;
    q.life = T + rnd(0.3, 0.6); q.size = rnd(14, 24);
  } else {
    q.vx = rnd(-22, 22); q.vy = rnd(50, 90); q.vz = rnd(-6, 20);
    q.life = rnd(0.7, 1.2); q.size = rnd(10, 18);
  }
  q.age = 0;
}

/** 소화기를 뿌리면 흰 가루가 불 쪽으로 날아가고, 물이 불에 닿으면 흰 김이 오른다 */
export function Powder({ st }: { st: FireState }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const p = useRef<Dust[]>(Array.from({ length: DUST }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 9, life: 1, size: 0 })));
  const seen = useRef(0), acc = useRef(0);
  const { geo, mat } = useMemo(() => ({
    geo: new THREE.IcosahedronGeometry(1, 1),
    mat: new THREE.MeshStandardMaterial({ color: "#ffffff", transparent: true, opacity: 0.86, depthWrite: false, roughness: 1, flatShading: true, emissive: "#ffffff", emissiveIntensity: 0.25 }),
  }), []);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    for (let i = 0; i < DUST; i++) hide(m, i);
    m.instanceMatrix.needsUpdate = true;
  }, []);
  useStep(st, (dt) => {
    const m = mesh.current;
    if (!m) return;
    // 소화기: 한 번 누를 때마다 한 무더기
    if (st.puff !== seen.current) { seen.current = st.puff; for (let k = 0; k < 14; k++) puff(p.current, st.puffAt[0], st.puffAt[1], st.puffAt[2], true); }
    // 물이 불에 닿는 동안 김
    acc.current += dt * (st.o.pump && st.fire > 0 ? 9 : 0);
    while (acc.current >= 1) { acc.current -= 1; puff(p.current, SPOT[0] + rnd(-24, 24), SPOT[1] + rnd(6, 30), SPOT[2] + rnd(-6, 12), false); }
    for (let i = 0; i < DUST; i++) {
      const q = p.current[i];
      if (q.age >= q.life) { hide(m, i); continue; }
      q.age += dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      const k = q.age / q.life;
      dummy.position.set(q.x, q.y, q.z);
      dummy.rotation.set(k * 2, i, k);
      dummy.scale.setScalar(Math.max(0.0001, q.size * (0.5 + k * 1.3) * (1 - THREE.MathUtils.smoothstep(k, 0.6, 1))));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[geo, mat, DUST]} frustumCulled={false} raycast={() => null} renderOrder={3} />;
}

/* ── 스프링클러 물 ── */

const DROPS = 72;

export function Water({ st }: { st: FireState }) {
  const mesh = useRef<THREE.InstancedMesh>(null), cones = useRef<(THREE.Mesh | null)[]>([]);
  const p = useRef(Array.from({ length: DROPS }, () => ({ x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, live: false })));
  const acc = useRef(0), flow = useRef(0);
  const { geo, mat, spray, cone } = useMemo(() => ({
    geo: new THREE.SphereGeometry(1, 6, 5),
    mat: new THREE.MeshBasicMaterial({ color: "#9fdcff", toneMapped: false }),
    spray: new THREE.MeshBasicMaterial({ color: "#bfe9ff", transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    cone: new THREE.ConeGeometry(92, 168, 18, 1, true),
  }), []);
  useEffect(() => () => { geo.dispose(); mat.dispose(); spray.dispose(); cone.dispose(); }, [geo, mat, spray, cone]);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    for (let i = 0; i < DROPS; i++) hide(m, i);
    m.instanceMatrix.needsUpdate = true;
  }, []);
  useStep(st, (dt) => {
    const m = mesh.current;
    if (!m) return;
    const on = st.o.pump;
    flow.current += ((on ? 1 : 0) - flow.current) * Math.min(1, dt * 6);
    spray.opacity = flow.current * 0.2;
    for (let k = 0; k < cones.current.length; k++) { const c = cones.current[k]; if (c) c.visible = flow.current > 0.03; }
    acc.current += dt * (on ? 70 : 0);
    for (let i = 0; i < DROPS; i++) {
      const q = p.current[i];
      if (!q.live && acc.current >= 1) {
        acc.current -= 1;
        const h = HEADS[i % HEADS.length], a = rnd(0, Math.PI * 2), sp = rnd(10, 105);
        q.x = h[0]; q.y = h[1] - 6; q.z = h[2];
        q.vx = Math.cos(a) * sp; q.vz = Math.sin(a) * sp; q.vy = rnd(-60, -20);
        q.live = true;
      }
      if (!q.live) { hide(m, i); continue; }
      q.vy -= 620 * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      // 조리대(실험대) 위에 떨어지면 거기서, 아니면 바닥에서 사라진다
      const floor = q.z < -108 && q.x < 108 ? 96 : 5;
      if (q.y < floor) { q.live = false; hide(m, i); continue; }
      dummy.position.set(q.x, q.y, q.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(2.3, 7.5, 2.3);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    if (!on) acc.current = 0;
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={mesh} args={[geo, mat, DROPS]} frustumCulled={false} raycast={() => null} />
      {HEADS.map((h, k) => (
        <mesh key={k} ref={(x) => { cones.current[k] = x; }} geometry={cone} material={spray} position={[h[0], h[1] - 90, h[2]]} visible={false} raycast={() => null} renderOrder={2} />
      ))}
    </>
  );
}
