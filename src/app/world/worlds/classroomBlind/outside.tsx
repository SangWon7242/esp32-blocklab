import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Interactable } from "../../interact";
import { Glow, Ground, PAL, Person, Slab, mat, type Gait } from "../../kit";
import { touchDay } from "./day";
import { Mesher, place, placeAt, seeded } from "./geo";
import { PAINT, PAINT_FLAT, ROOM, SKY, clamp01, lerp, sunAt, type Live } from "./live";
import { DashRing } from "./ring";

/*
 * 창밖: 운동장 · 나무 · 먼 산 · 구름 · 해.
 * 해는 저절로, 또는 끌어서 하늘 길을 오르내린다 (높이 뜰수록 햇빛이 세다). 해가 약해지면 잿빛 구름이 몰려온다.
 */

/** 운동장의 움직이지 않는 것: 골대 · 철봉 · 깃대 · 긴 의자 · 울타리 */
function yardGeo(): THREE.BufferGeometry {
  const m = new Mesher(), white = "#f7f4ec";
  for (const sx of [-1, 1]) {
    const x = sx * 640;
    for (const sz of [-1, 1]) m.cyl(3.2, 130, [x, 65, -780 + sz * 95], white, { seg: 8 });
    m.cyl(3.2, 190, [x, 130, -780], white, { seg: 8, rot: [Math.PI / 2, 0, 0] });
    for (const sz of [-1, 1]) m.cyl(2, 150, [x + sx * 36, 62, -780 + sz * 95], white, { seg: 6, rot: [0, 0, sx * 0.55] });
  }
  // 철봉 세 칸 (높이가 다르다)
  [100, 125, 150].forEach((h, k) => {
    const x = -560 + k * 86;
    m.cyl(3, h, [x, h / 2, -470], PAL.blue, { seg: 8 });
    m.cyl(2, 86, [x + 43, h - 5, -470], "#c9ced6", { seg: 8, rot: [0, 0, Math.PI / 2] });
    if (k === 2) m.cyl(3, h, [x + 86, h / 2, -470], PAL.blue, { seg: 8 });
  });
  m.cyl(3, 100, [-560 + 86 * 3, 50, -470], PAL.blue, { seg: 8 });
  // 깃대
  m.cyl(7, 12, [470, 6, -430], "#b9b2a4", { seg: 10 });
  m.cyl(2.6, 430, [470, 215, -430], "#e6e2d8", { seg: 8 });
  m.ball(5.5, [470, 432, -430], PAL.yellow, { seg: 10 });
  // 긴 의자 둘
  for (const x of [-250, 260]) {
    m.box([120, 5, 34], [x, 40, -1100], PAL.wood);
    m.box([120, 26, 4], [x, 62, -1116], PAL.wood);
    for (const sx of [-1, 1]) m.box([6, 40, 30], [x + sx * 50, 20, -1100], "#8a8f98");
  }
  // 울타리 (운동장 끝)
  for (let x = -1000; x <= 1000; x += 100) m.box([7, 86, 7], [x, 43, -1190], "#f1ece0");
  for (const y of [34, 70]) m.box([2000, 6, 4], [0, y, -1190], "#f1ece0", { sharp: true });
  return m.build();
}

/** 먼 산과 동네 건물 (안개에 흐려진다) */
function farGeo(): THREE.BufferGeometry {
  const m = new Mesher(), rnd = seeded(21);
  [[-2300, 900, "#8cc08a"], [-1100, 760, "#9ccb94"], [200, 1040, "#86bb8c"], [1500, 820, "#98c890"], [2700, 980, "#8cc08a"]].forEach(([x, r, c]) =>
    m.rock(r as number, [x as number, -80, -3300 - rnd() * 500], c as string, { detail: 1, scale: [1.5, 0.42 + rnd() * 0.16, 0.8] }));
  for (let k = 0; k < 9; k++) {
    const x = -2300 + k * 560 + rnd() * 200, h = 150 + rnd() * 170, w = 200 + rnd() * 140;
    m.box([w, h, 150], [x, h / 2, -3000], ["#efe9de", "#e4ebee", "#f2e3d3"][k % 3], { sharp: true });
    m.box([w + 14, 14, 164], [x, h + 7, -3000], ["#c98a6b", "#8fa7bd", "#b9a58a"][k % 3], { sharp: true });
  }
  return m.build();
}

/** 나무 한 그루 (kit 의 둥근 나무와 같은 생김새를 한 덩어리로) · 덤불 · 구름 */
function treeGeo(): THREE.BufferGeometry {
  const m = new Mesher();
  m.cyl(11, 110, [0, 55, 0], PAL.woodDark, { r2: 8, seg: 7 });
  ([[0, 168, 0, 70], [46, 150, 14, 46], [-44, 146, -10, 48], [8, 214, -8, 46]] as const).forEach(([x, y, z, r], k) => m.rock(r, [x, y, z], k % 2 ? "#74bf63" : "#5fae5a"));
  return m.build();
}
function bushGeo(): THREE.BufferGeometry {
  const m = new Mesher();
  ([[0, 22, 0, 30], [26, 16, 6, 22], [-24, 15, -4, 21]] as const).forEach(([x, y, z, r], k) => m.rock(r, [x, y, z], k ? "#63ad5c" : "#6fb866"));
  return m.build();
}
function cloudGeo(): THREE.BufferGeometry {
  const m = new Mesher();
  ([[0, 0, 0, 46], [44, -6, 6, 34], [-42, -8, -4, 30], [14, 16, -6, 30]] as const).forEach(([x, y, z, r]) => m.rock(r, [x, y, z], "#ffffff", { detail: 1, scale: [1, 0.62, 0.8] }));
  return m.build();
}

const TREES: [number, number, number][] = [
  [-1040, -1330, 1.1], [-800, -1380, 0.95], [-560, -1330, 1.15], [-320, -1390, 1], [-80, -1340, 1.1], [160, -1390, 0.9], [400, -1340, 1.05], [640, -1390, 1], [880, -1340, 1.15], [1120, -1380, 1],
  [-960, -620, 1.05], [-1010, -930, 1.15], [1000, -560, 1.1], [1040, -900, 1], [-640, -40, 1.1], [-700, 260, 0.95], [760, -330, 1],
];
const BUSHES: [number, number, number][] = [
  ...[-350, -280, -205, -130, -50, 30, 105, 180, 260, 335].map((x, k): [number, number, number] => [x, -352 - (k % 2) * 8, 1 + (k % 3) * 0.12]),
  [-470, -300, 1.2], [-520, -120, 1], [-500, 80, 1.3], [470, -420, 1.1], [-560, 330, 1.2], [520, 380, 1.1],
];
/** 구름: 자리 · 크기 · 흐린 날에만 나오는지 */
const CLOUDS: { at: [number, number, number]; s: number; gray: boolean }[] = [
  { at: [-900, 560, -2300], s: 3.2, gray: false }, { at: [-200, 640, -2500], s: 2.6, gray: false }, { at: [700, 600, -2400], s: 3.4, gray: false }, { at: [1500, 520, -2200], s: 2.8, gray: false },
  { at: [300, 205, -1120], s: 1.5, gray: true }, { at: [440, 262, -1135], s: 1.25, gray: true }, { at: [170, 262, -1125], s: 1.2, gray: true },
  { at: [-400, 520, -1900], s: 4, gray: true }, { at: [300, 600, -2000], s: 4.6, gray: true }, { at: [1000, 500, -1900], s: 4.2, gray: true }, { at: [-1200, 480, -2000], s: 4, gray: true },
];

export function Outside({ live }: { live: Live }) {
  const yard = useMemo(yardGeo, []), far = useMemo(farGeo, []), tree = useMemo(treeGeo, []), bush = useMemo(bushGeo, []), cloud = useMemo(cloudGeo, []);
  const cloudMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1, flatShading: true, emissive: "#ffffff", emissiveIntensity: 0.42 }), []);
  useEffect(() => () => { for (const x of [yard, far, tree, bush, cloud, cloudMat]) x.dispose(); }, [yard, far, tree, bush, cloud, cloudMat]);
  const trees = useRef<THREE.InstancedMesh>(null), bushes = useRef<THREE.InstancedMesh>(null), clouds = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    TREES.forEach(([x, z, s], i) => { if (trees.current) place(trees.current, i, [x, 0, z], [0, i * 1.7, 0], s); });
    BUSHES.forEach(([x, z, s], i) => { if (bushes.current) place(bushes.current, i, [x, 0, z], [0, i * 2.1, 0], s); });
    for (const r of [trees, bushes]) if (r.current) { r.current.instanceMatrix.needsUpdate = true; r.current.computeBoundingSphere(); }
  }, []);
  const white = useMemo(() => new THREE.Color("#ffffff"), []), gray = useMemo(() => new THREE.Color("#b4bcc6"), []);
  useFrame(() => {
    const mesh = clouds.current;
    if (!mesh) return;
    // 해가 약할수록 흐리다: 흰 구름은 잿빛이 되고, 잿빛 구름이 자라나 해 둘레를 덮는다
    const dull = 1 - live.k;
    cloudMat.color.copy(white).lerp(gray, dull * 0.85);
    cloudMat.emissive.copy(cloudMat.color);
    for (let i = 0; i < CLOUDS.length; i++) {
      const c = CLOUDS[i], drift = ((live.t * (c.gray ? 9 : 5) + i * 430) % 2400) - 1200;
      const s = Math.max(0.001, c.s * (c.gray ? clamp01((dull - 0.25) / 0.45) : 1));
      placeAt(mesh, i, c.at[2] > -1500 ? c.at[0] + Math.sin(live.t * 0.12 + i) * 30 : c.at[0] + drift, c.at[1], c.at[2], 0, 0, 0, s);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  const P = PAINT(), F = PAINT_FLAT();
  return (
    <>
      <Ground r={4200} color={PAL.grass} />
      <Slab size={[1900, 860]} at={[0, -800]} color={PAL.sand} />
      <Slab size={[1300, 130]} at={[-10, ROOM.z1 + 110]} color={PAL.path} />
      <Slab size={[130, 760]} at={[ROOM.x1 + 120, -20]} color={PAL.path} />
      {/* 달리기 길: 흰 줄 둘 */}
      {[330, 395].map((r) => (
        <mesh key={r} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.9, -790]} scale={[1.55, 0.72, 1]} material={mat(PAL.line, { rough: 1 })} raycast={() => null}><ringGeometry args={[r, r + 7, 56]} /></mesh>
      ))}
      <mesh geometry={yard} material={P} castShadow receiveShadow />
      <mesh geometry={far} material={F} />
      <instancedMesh ref={trees} args={[tree, F, TREES.length]} castShadow />
      <instancedMesh ref={bushes} args={[bush, F, BUSHES.length]} castShadow />
      <instancedMesh ref={clouds} args={[cloud, cloudMat, CLOUDS.length]} frustumCulled={false} raycast={() => null} />
    </>
  );
}

const RAYS = 12;

/** 해가 다니는 하늘 면 (끄는 면) */
const SKY_PLANE = new THREE.Plane(new THREE.Vector3(0, 0, 1), -SKY.z);

/** 하늘의 해: 저절로 뜨고 지고(day.ts), 끌어서 길을 따라 올리고 내릴 수도 있다. 실제 보드 모드에서는 실물 빛 센서가 잰 밝기 자리에 선다 */
export function SunInSky({ live, shown }: { live: Live; shown: boolean }) {
  const g = useRef<THREE.Group>(null), spin = useRef<THREE.InstancedMesh>(null), power = useRef(0.6);
  const disc = useMemo(() => new THREE.MeshBasicMaterial({ color: "#fff1a6", fog: false, toneMapped: false }), []);
  const dotMat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.55, depthWrite: false, fog: false }), []);
  const rayGeo = useMemo(() => new THREE.BoxGeometry(7, 26, 3), []);
  useEffect(() => () => { disc.dispose(); dotMat.dispose(); rayGeo.dispose(); }, [disc, dotMat, rayGeo]);
  const dots = useRef<THREE.InstancedMesh>(null);
  const tmp = useMemo(() => ({ v: new THREE.Vector3(), weak: new THREE.Color("#f3a56b"), strong: new THREE.Color("#fff1a6") }), []);
  useLayoutEffect(() => {
    const n = 15;
    for (let i = 0; i < n; i++) { const p = sunAt(i / (n - 1), tmp.v); if (dots.current) place(dots.current, i, [p.x, p.y, p.z - 6], [0, 0, 0], i === 0 || i === n - 1 ? 1.5 : 1); }
    if (dots.current) { dots.current.instanceMatrix.needsUpdate = true; dots.current.computeBoundingSphere(); }
  }, [tmp]);
  useFrame(({ camera }) => {
    const k = live.k;
    // 카메라가 해의 길 바로 앞이나 뒤로 가면 길 점을 지운다 (커다란 흰 동그라미로 보이지 않게)
    dotMat.opacity = 0.55 * clamp01((camera.position.z - SKY.z - 120) / 260);
    if (g.current) g.current.position.copy(sunAt(k, tmp.v));
    disc.color.copy(tmp.weak).lerp(tmp.strong, k);
    power.current = 0.12 + 0.75 * k;
    const mesh = spin.current;
    if (!mesh) return;
    // 햇살: 해가 셀수록 길다
    for (let i = 0; i < RAYS; i++) {
      const a = (i / RAYS) * Math.PI * 2 + live.t * 0.22, r = 62 + 16 * k + (i % 2) * 5;
      placeAt(mesh, i, Math.sin(a) * r, Math.cos(a) * r, 0, 0, 0, -a, 1, lerp(0.25, 1.15, k) * (i % 2 ? 0.7 : 1), 1);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  /** 해가 가야 할 곳(하늘 면 위의 점 — 잡은 곳 차이를 뺀 자리)에서 가장 가까운 길 위의 자리로 */
  const drag = (p: THREE.Vector3) => {
    const a = Math.atan2(p.y - SKY.cy, p.x - SKY.cx);
    live.k = clamp01((a - SKY.a0) / (SKY.a1 - SKY.a0));
    live.sun = live.k * live.k;
    // 학생이 해를 옮겼다: 저절로 흐르던 하루는 잠깐 쉬었다가 이 자리에서 이어 간다
    touchDay(live.day);
  };
  return (
    <>
      <instancedMesh ref={dots} args={[undefined, dotMat, 15]} raycast={() => null} visible={shown}><sphereGeometry args={[5, 8, 6]} /></instancedMesh>
      <group ref={g} visible={shown}>
        {shown && (
          <Interactable hint="해 — 끌어서 올리면 햇빛이 세져요. 내리면 흐려져요" realHint="실제 보드 모드예요. 진짜 빛 센서를 손으로 가리거나 불빛을 비춰 봐요" virtual plane={SKY_PLANE}
            onHold={(down) => { live.grab = down; }} onDrag={(d) => drag(d.to)}>
            <mesh material={disc}><sphereGeometry args={[46, 24, 16]} /></mesh>
            <mesh material={HIT}><sphereGeometry args={[82, 10, 8]} /></mesh>
            <DashRing r={92} blink />
          </Interactable>
        )}
        <instancedMesh ref={spin} args={[rayGeo, disc, RAYS]} frustumCulled={false} raycast={() => null} />
        <Glow at={[0, 0, 4]} size={560} color="#ffe6a0" power={power} />
      </group>
    </>
  );
}
/** 보이지 않지만 손가락에는 잡히는 재질 (작은 물건을 넉넉하게 잡게) */
export const HIT = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });

/** 운동장을 도는 아이 둘 */
export function Runners({ live }: { live: Live }) {
  const kids = useRef<(THREE.Group | null)[]>([]);
  const gaits = [useRef<Gait>({ speed: 150 }), useRef<Gait>({ speed: 120 })];
  useFrame(() => {
    for (let i = 0; i < kids.current.length; i++) {
      const k = kids.current[i];
      if (!k) continue;
      const a = live.t * (i ? 0.19 : 0.24) + i * 2.6, rx = (i ? 395 : 330) * 1.55 + 14, rz = (i ? 395 : 330) * 0.72 + 6;
      k.position.set(Math.cos(a) * rx, 0, -790 + Math.sin(a) * rz);
      k.rotation.y = Math.atan2(-Math.sin(a) * rx, Math.cos(a) * rz);
    }
  });
  const looks = [{ shirt: PAL.red, pants: "#3b4654", cap: PAL.yellow }, { shirt: PAL.yellow, pants: PAL.navy, hair: "#5a3d2b" }];
  return (
    <>
      {looks.map((look, i) => (
        <group key={i} ref={(g) => { kids.current[i] = g; }}><Person look={look} gait={gaits[i]} scale={0.92} /></group>
      ))}
    </>
  );
}

/** 깃대의 깃발: 바람에 펄럭인다 */
export function Flag({ live }: { live: Live }) {
  const geo = useMemo(() => new THREE.PlaneGeometry(96, 58, 10, 1), []);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame(() => {
    const p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 48; p.setZ(i, Math.sin(x * 0.085 - live.t * 4.2) * (x / 96) * 9); }
    p.needsUpdate = true;
  });
  return <mesh geometry={geo} position={[470 + 50, 392, -430]} material={mat(PAL.blue, { side: THREE.DoubleSide, rough: 0.9 })} raycast={() => null} />;
}
