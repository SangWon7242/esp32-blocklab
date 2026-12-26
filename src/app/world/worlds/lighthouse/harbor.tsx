import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import * as THREE from "three";
import { canvasTexture } from "../../../track/wiring3d/materials";
import { useTick } from "../../api";
import { Ball, Box, Cyl, Label, LampPost, PAL, Person, Slab, mat, useOwnMat, type Gait } from "../../kit";
import { GULL, Instances, ROOF, UNIT_BOX, UNIT_CYL, VCOL, VCOL_PAINT, blobGeo, hullGeo, islandGeo, local, placeNum, rng, type Inst, type V3 } from "./parts";
import { HEAD, HEAD_H, PIER, QUAY_Y, QUAY_Z, REEF, type World } from "./state";

/*
 * 등대 항구의 풍경 (장치와 상관없이 늘 있는 것): 바다 · 뭍과 언덕 · 마을 · 잔교 · 묶어 둔 배 · 바위섬 · 하늘.
 * 같은 모양은 <Instances> 로 한 번에 그린다 (집 · 지붕 · 창 · 바위 · 나무 · 말뚝).
 * 움직이는 것(파도 · 배의 흔들림 · 구름 · 갈매기)은 W.t 시계를 따라 ref 로 고친다.
 */

/** 인스턴스마다 색을 주는 재질 (바탕은 흰색) */
const TINT = mat("#ffffff", { flat: true, rough: 0.95 });
const TINT_SMOOTH = mat("#ffffff", { rough: 0.88 });

/* ── 바다 ── */

const SEA = { size: 11200, n: 62, at: [300, 0, 900] as V3 };

export function Sea({ W }: { W: World }) {
  const { geo, base, fade } = useMemo(() => {
    const g = new THREE.PlaneGeometry(SEA.size, SEA.size, SEA.n, SEA.n);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute, r = rng(7), half = SEA.size / 2, f = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), e = Math.max(Math.abs(x), Math.abs(z)) / half;
      // 가장자리는 잔잔하게 (바깥의 평평한 바다와 이어진다)
      f[i] = Math.min(1, (1 - e) * 5);
      if (e < 0.999) p.setXYZ(i, x + (r() - 0.5) * 80, 0, z + (r() - 0.5) * 80);
    }
    return { geo: g, base: Float32Array.from(p.array as Float32Array), fade: f };
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  const water = useOwnMat("#2f8db8", { rough: 0.3, metal: 0.1, flat: true, emissive: "#123a5c", glow: 0 });
  useTick(() => {
    const p = geo.attributes.position as THREE.BufferAttribute, a = p.array as Float32Array, t = W.t;
    for (let i = 0, k = 0; i < fade.length; i++, k += 3) {
      const x = base[k], z = base[k + 2];
      a[k + 1] = fade[i] * (9 * Math.sin(x * 0.011 + t * 1.1) + 7 * Math.sin(z * 0.016 - t * 0.9 + x * 0.004) + 5 * Math.sin((x - z) * 0.023 + t * 1.7));
    }
    p.needsUpdate = true;
    // 저녁에도 바다가 새까맣지 않게
    water.emissiveIntensity = W.night * 0.55;
  });
  return (
    <>
      <mesh geometry={geo} position={SEA.at} material={water} receiveShadow raycast={() => null} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -16, 0]} material={water} raycast={() => null}><planeGeometry args={[80000, 80000]} /></mesh>
    </>
  );
}

/* ── 뭍 · 언덕 · 나무 ── */

function landGeo(): THREE.BufferGeometry {
  // 바닷가 선 (x, z): 가운데가 부두, 등대 섬 뒤로 물러나 작은 만이 된다
  const coast: [number, number][] = [[-14000, -1800], [-4400, -1720], [-3960, -1630], [-3860, QUAY_Z], [900, QUAY_Z], [1010, -1640], [2100, -1770], [2750, -2200], [3500, -2950], [5200, -3350], [14000, -3000], [14000, -14000], [-14000, -14000]];
  const s = new THREE.Shape();
  coast.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z)));
  const g = new THREE.ExtrudeGeometry(s, { depth: QUAY_Y + 140, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  g.translate(0, -140, 0);
  return g;
}

const HILLS: Inst[] = [
  { p: [-6600, 60, -5000], s: [2700, 900, 1500], c: "#86bf73" }, { p: [-3300, 60, -5300], s: [2600, 1150, 1500], r: [0, 0.6, 0], c: "#7ab567" },
  { p: [-500, 60, -5900], s: [3100, 1450, 1700], r: [0, 2.1, 0], c: "#6ea85f" }, { p: [2700, 60, -5400], s: [2400, 1000, 1500], r: [0, 4, 0], c: "#80bb6c" },
  { p: [5900, 60, -5000], s: [2700, 1200, 1600], r: [0, 1.3, 0], c: "#74ae63" }, { p: [1200, 60, -7600], s: [4200, 1900, 2000], r: [0, 3.3, 0], c: "#64a05a" },
  { p: [-5200, 60, -7800], s: [4000, 1700, 2000], r: [0, 5, 0], c: "#69a45c" },
];

/** 나무 자리 (x, z, 크기) — 마을 뒤와 언덕 발치 */
const TREES: [number, number, number][] = [
  [-2900, -2900, 1.5], [-2650, -3150, 1.2], [-1700, -2950, 1.6], [-760, -2930, 1.3], [-80, -2960, 1.7], [760, -2700, 1.4], [1050, -2350, 1.2], [-3350, -2450, 1.4],
  [-3600, -2950, 1.7], [2350, -2700, 1.5], [3000, -3300, 1.3], [-1250, -3500, 1.8], [420, -3550, 1.6], [1700, -3300, 1.5], [-4300, -2500, 1.6], [3900, -3700, 1.7],
];

function trees(): { trunks: Inst[]; leaves: Inst[] } {
  const r = rng(23), trunks: Inst[] = [], leaves: Inst[] = [], greens = ["#5fae5a", "#74bf63", "#4f9e52", "#69b35c"];
  for (const [x, z, s] of TREES) {
    trunks.push({ p: [x, QUAY_Y, z], s: [13 * s, 150 * s, 13 * s] });
    leaves.push({ p: [x, QUAY_Y + 215 * s, z], s: [105 * s, 120 * s, 105 * s], r: [0, r() * 6, 0], c: greens[Math.floor(r() * 4)] });
    leaves.push({ p: [x + 55 * s, QUAY_Y + 165 * s, z + 20 * s], s: 68 * s, r: [0, r() * 6, 0], c: greens[Math.floor(r() * 4)] });
  }
  // 등대 섬 위의 덤불
  for (const [x, z, s] of [[-170, -230, 55], [210, -420, 70], [-230, 60, 45], [240, 120, 50]]) leaves.push({ p: [HEAD[0] + x, HEAD_H + s * 0.4, HEAD[2] + z], s: [s * 1.3, s, s * 1.2], r: [0, r() * 6, 0], c: greens[Math.floor(r() * 4)] });
  return { trunks, leaves };
}

function rocks(): Inst[] {
  const r = rng(11), out: Inst[] = [], tones = ["#a39480", "#b3a48e", "#93846f", "#bfb09b", "#857764"];
  const add = (x: number, z: number, s: number, y = 0) => out.push({
    p: [x, y + s * 0.15, z], s: [s * (0.85 + r() * 0.5), s * (0.5 + r() * 0.4), s * (0.85 + r() * 0.5)], r: [r() * 3, r() * 6, r() * 3], c: tones[Math.floor(r() * tones.length)],
  });
  // 섬 물가를 빙 둘러
  for (let k = 0; k < 26; k++) {
    const a = (k / 26) * Math.PI * 2 + r() * 0.2, f = 0.74 + r() * 0.18;
    if (Math.sin(a) > -0.7) add(HEAD[0] + Math.cos(a) * 720 * f, HEAD[2] + Math.sin(a) * 1150 * f, 70 + r() * 95);
  }
  // 뱃길 앞의 암초
  add(REEF[0], REEF[2], 150); add(REEF[0] - 200, REEF[2] - 90, 110); add(REEF[0] + 215, REEF[2] + 30, 100); add(REEF[0] + 50, REEF[2] + 150, 72);
  // 방파제 (항구의 반대쪽 끝에서 바다로)
  for (let k = 0; k < 17; k++) { const t = k / 16; add(-2380 + 560 * t + (r() - 0.5) * 70, QUAY_Z + 40 + 1120 * t + (r() - 0.5) * 60, 125 + r() * 60, 26); }
  // 부두 양옆 물가
  for (let k = 0; k < 12; k++) add(980 + k * 210 + r() * 90, -1640 - Math.max(0, k - 4) * 150 + r() * 60, 80 + r() * 70);
  for (let k = 0; k < 9; k++) add(-3950 - k * 260 - r() * 90, -1650 + r() * 50, 80 + r() * 70);
  return out;
}

export function Land() {
  const land = useMemo(landGeo, []);
  useEffect(() => () => land.dispose(), [land]);
  const blob = useMemo(() => ({ hill: blobGeo(2, 0.07, 3), leaf: blobGeo(1, 0.16, 5), rock: blobGeo(1, 0.24, 9) }), []);
  useEffect(() => () => { blob.hill.dispose(); blob.leaf.dispose(); blob.rock.dispose(); }, [blob]);
  const t = useMemo(trees, []), rk = useMemo(rocks, []);
  const island = useMemo(() => islandGeo({ rx: 720, rz: 1150, h: HEAD_H, seed: 5, plateau: 0.46, top: ["#8fc46a", "#84b961", "#9acb72"], side: ["#b7a58d", "#a8967f", "#c4b39a", "#9c8b76"], low: "#6f6557" }), []);
  useEffect(() => () => island.dispose(), [island]);
  return (
    <>
      <mesh geometry={land} material={[mat(PAL.grass, { rough: 1 }), mat("#b5a892", { rough: 0.95 })]} receiveShadow raycast={() => null} />
      <Instances geo={blob.hill} material={TINT} items={HILLS} cast={false} />
      <Instances geo={UNIT_CYL} material={mat(PAL.woodDark, { flat: true })} items={t.trunks} />
      <Instances geo={blob.leaf} material={TINT} items={t.leaves} />
      <Instances geo={blob.rock} material={TINT} items={rk} />
      <mesh geometry={island} position={HEAD} material={VCOL} castShadow receiveShadow raycast={() => null} />
      {/* 부두 바닥 · 앞 턱 */}
      <Slab size={[4760, 640]} at={[-1480, QUAY_Z - 320]} color={PAL.path} y={QUAY_Y + 3} />
      <Box size={[4760, 24, 56]} at={[-1480, QUAY_Y + 6, QUAY_Z - 30]} mat={mat(PAL.curb)} cast={false} />
      {/* 방파제 끝의 작은 표지등 */}
      <Cyl r={16} r2={11} h={190} at={[-1810, 190, -360]} mat={mat(PAL.red, { rough: 0.6 })} seg={8} />
      <Ball r={17} at={[-1810, 296, -360]} mat={mat("#ff7a5c", { emissive: "#ff5a3c", glow: 1.4 })} />
    </>
  );
}

/* ── 마을 ── */

type House = { at: [number, number]; y?: number; w: number; d: number; h: number; rh: number; wall: string; roof: string; rot?: number; door?: string };
const HOUSES: House[] = [
  // 부두 앞줄
  { at: [-2620, -2330], w: 470, d: 400, h: 610, rh: 210, wall: "#eef1f0", roof: "#4f7fb3", rot: 0.05 },
  { at: [-2060, -2360], w: 380, d: 380, h: 450, rh: 190, wall: "#f3c9a8", roof: "#b5533c", rot: -0.04 },
  { at: [-1540, -2320], w: 430, d: 390, h: 560, rh: 200, wall: "#f6dfb9", roof: "#d2603f", door: "#3f6f8f" },
  { at: [-860, -2350], w: 640, d: 430, h: 370, rh: 180, wall: "#f1e3c8", roof: "#4f7fb3", door: "#8f6238" },
  { at: [560, -2350], w: 440, d: 380, h: 500, rh: 200, wall: "#f7e7a8", roof: "#d2603f", rot: -0.06, door: "#3f7a5c" },
  { at: [-3180, -2380], w: 400, d: 380, h: 420, rh: 180, wall: "#f0d5c0", roof: "#7a5a48", rot: 0.08 },
  // 뒷줄 (지붕만 살짝 보인다)
  { at: [-2330, -3050], w: 420, d: 380, h: 640, rh: 200, wall: "#f3ead9", roof: "#b5533c" },
  { at: [-1150, -3020], w: 460, d: 380, h: 600, rh: 210, wall: "#f7d9c4", roof: "#7a5a48", rot: 0.05 },
  { at: [-360, -3060], w: 400, d: 380, h: 660, rh: 200, wall: "#e6eef2", roof: "#d2603f" },
  { at: [980, -3000], w: 420, d: 380, h: 520, rh: 190, wall: "#f6dfb9", roof: "#4f7fb3", rot: -0.08 },
  // 등대지기 집 (섬 위)
  { at: [HEAD[0] - 20, HEAD[2] - 300], y: HEAD_H - 4, w: 300, d: 250, h: 220, rh: 120, wall: "#fbf9f4", roof: "#d2603f", rot: 0.12 },
];

function town() {
  const r = rng(31), bodies: Inst[] = [], roofs: Inst[] = [], lit: Inst[] = [], dark: Inst[] = [], trim: Inst[] = [];
  for (const h of HOUSES) {
    const at: V3 = [h.at[0], h.y ?? QUAY_Y, h.at[1]], rot = h.rot ?? 0;
    bodies.push({ p: at, s: [h.w, h.h, h.d], r: [0, rot, 0], c: h.wall });
    roofs.push({ p: [at[0], at[1] + h.h - 2, at[2]], s: [h.d * 1.16, h.rh, h.w * 1.08], r: [0, rot + Math.PI / 2, 0], c: h.roof });
    trim.push({ p: local(at, rot, [h.w * 0.24, h.h + h.rh * 0.3, -h.d * 0.14]), s: [46, h.rh * 0.8, 46], r: [0, rot, 0], c: "#b5674c" });
    const floors = Math.max(1, Math.round((h.h - 130) / 200)), cols = Math.max(2, Math.floor((h.w - 70) / 128));
    const win = (p: V3, turn: number) => (r() < 0.74 ? lit : dark).push({ p: local(at, rot, p), s: [64, 90, 7], r: [0, rot + turn, 0] });
    for (let fl = 0; fl < floors; fl++) {
      for (let c = 0; c < cols; c++) {
        const x = ((c + 0.5) / cols - 0.5) * (h.w - 60);
        // 1층 첫 칸은 문
        if (fl === 0 && c === 0) trim.push({ p: local(at, rot, [x, 0, h.d / 2 + 1]), s: [82, 166, 8], r: [0, rot, 0], c: h.door ?? "#7a5236" });
        else win([x, 88 + fl * 200, h.d / 2 + 1], 0);
      }
      // 옆 벽에도 창 하나씩
      win([h.w / 2 + 1, 88 + fl * 200, 20], Math.PI / 2);
      win([-h.w / 2 - 1, 88 + fl * 200, -20], Math.PI / 2);
    }
  }
  return { bodies, roofs, lit, dark, trim };
}

/** 부두에 쌓아 둔 상자 · 통 · 배 묶는 말뚝 */
function quayStuff() {
  const r = rng(47), boxes: Inst[] = [], posts: Inst[] = [], cols = ["#c58f5c", "#d9a066", "#3f86d9", "#e5533d", "#f6c544", "#4caf6a"];
  for (const [x, z] of [[-460, -1740], [-390, -1790], [-470, -1830], [180, -1660], [10, -1900], [-1240, -1700], [-1180, -1745], [-2200, -1690]]) {
    const s = 62 + r() * 34;
    boxes.push({ p: [x, QUAY_Y + 3, z], s: [s * 1.15, s, s], r: [0, r() * 1.2, 0], c: cols[Math.floor(r() * cols.length)] });
    if (r() < 0.5) boxes.push({ p: [x + 8, QUAY_Y + 3 + s, z - 6], s: [s * 0.8, s * 0.7, s * 0.8], r: [0, r() * 1.2, 0], c: cols[Math.floor(r() * cols.length)] });
  }
  for (let x = -3700; x <= 800; x += 450) if (Math.abs(x - PIER.x) > 200) posts.push({ p: [x, QUAY_Y, QUAY_Z - 36], s: [15, 46, 15], c: "#3a4048" });
  return { boxes, posts };
}

export function Town({ W, clock }: { W: World; clock: ReactNode }) {
  const t = useMemo(town, []), q = useMemo(quayStuff, []);
  const glass = useOwnMat("#3c566d", { emissive: "#ffc96b", glow: 0, rough: 0.35 });
  useTick(() => { glass.emissiveIntensity = W.lit * 1.9; });
  return (
    <>
      <Instances geo={UNIT_BOX} material={TINT_SMOOTH} items={t.bodies} />
      <Instances geo={ROOF} material={TINT} items={t.roofs} />
      <Instances geo={UNIT_BOX} material={TINT_SMOOTH} items={t.trim} />
      <Instances geo={UNIT_BOX} material={glass} items={t.lit} cast={false} />
      <Instances geo={UNIT_BOX} material={mat("#35485c", { rough: 0.35 })} items={t.dark} cast={false} />
      <Instances geo={UNIT_BOX} material={TINT_SMOOTH} items={q.boxes} />
      <Instances geo={UNIT_CYL} material={TINT_SMOOTH} items={q.posts} />
      <Label text="등대 항구" w={330} h={84} at={[-760, QUAY_Y + 292, -2129]} bg="#2c4770" fg="#fbf9f4" glow={0.25} />
      {clock}
    </>
  );
}

/* ── 시계탑: 누르면 낮과 저녁이 바뀐다 ── */

/** 해(낮)와 초승달(저녁)을 그린 둥근 판 */
function faceTexture(moon: boolean): THREE.CanvasTexture {
  return canvasTexture(192, 192, (g, w, h) => {
    g.fillStyle = moon ? "#27345c" : "#bfe3f2";
    g.fillRect(0, 0, w, h);
    g.translate(w / 2, h / 2);
    if (moon) {
      g.fillStyle = "#f6e7a8"; g.beginPath(); g.arc(0, 0, 50, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#27345c"; g.beginPath(); g.arc(22, -14, 44, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#f6e7a8";
      for (const [x, y] of [[44, 34], [58, -6], [-52, -50]]) { g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); }
    } else {
      g.strokeStyle = "#f08c2e"; g.lineWidth = 9; g.lineCap = "round";
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * 52, Math.sin(a) * 52); g.lineTo(Math.cos(a) * 72, Math.sin(a) * 72); g.stroke(); }
      g.fillStyle = "#f6c544"; g.beginPath(); g.arc(0, 0, 38, 0, Math.PI * 2); g.fill();
    }
  });
}

export function ClockTower({ W }: { W: World }) {
  const faces = useMemo(() => [false, true].map((moon) => {
    const tex = faceTexture(moon);
    const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: moon ? 0.9 : 0.15 });
    m.userData.outlineParameters = { visible: false };
    return m;
  }), []);
  useEffect(() => () => faces.forEach((m) => { m.map?.dispose(); m.dispose(); }), [faces]);
  const sun = useRef<THREE.Group>(null), moon = useRef<THREE.Group>(null);
  useTick(() => {
    if (sun.current) sun.current.visible = !W.dusk;
    if (moon.current) moon.current.visible = W.dusk;
  });
  const stone = mat("#e9dfcc", { rough: 0.9 }), dark = mat("#7a5a48", { flat: true });
  const disc = (m: THREE.Material) => [0, Math.PI / 2, Math.PI, -Math.PI / 2].map((a) => (
    <mesh key={a} position={[Math.sin(a) * 96, 640, Math.cos(a) * 96]} rotation={[0, a, 0]} material={m}><circleGeometry args={[72, 24]} /></mesh>
  ));
  return (
    <group>
      <Box size={[230, 60, 230]} at={[0, 30, 0]} mat={mat(PAL.curb)} />
      <Box size={[180, 720, 180]} at={[0, 400, 0]} mat={stone} />
      <Box size={[214, 34, 214]} at={[0, 762, 0]} mat={mat(PAL.curb)} />
      <mesh position={[0, 860, 0]} rotation={[0, Math.PI / 4, 0]} castShadow material={dark}><coneGeometry args={[158, 170, 4]} /></mesh>
      <Box size={[70, 150, 8]} at={[0, 135, 91]} mat={mat("#7a5236")} cast={false} />
      <group ref={sun}>{disc(faces[0])}</group>
      <group ref={moon}>{disc(faces[1])}</group>
    </group>
  );
}

/* ── 잔교 · 사람 · 가로등 ── */

function pierStuff() {
  const r = rng(61), planks: Inst[] = [], posts: Inst[] = [], bollards: Inst[] = [], tones = ["#c58f5c", "#b98352", "#cf9a66", "#bd8a58"];
  for (let z = PIER.z0 + 30; z < PIER.z1; z += 60) planks.push({ p: [PIER.x, PIER.y - 2, z], s: [PIER.w + 10, 9, 53], c: tones[Math.floor(r() * 4)] });
  for (let z = PIER.z0 + 110; z <= PIER.z1; z += 250) for (const sx of [-1, 1]) posts.push({ p: [PIER.x + sx * (PIER.w / 2 + 2), -110, z], s: [15, 258, 15] });
  for (let z = PIER.z0 + 235; z < PIER.z1; z += 250) bollards.push({ p: [PIER.x + PIER.w / 2 - 22, PIER.y + 6, z], s: [12, 34, 12], c: "#3a4048" });
  return { planks, posts, bollards };
}

export function Pier({ W, lit }: { W: World; lit: RefObject<number> }) {
  const p = useMemo(pierStuff, []);
  const len = PIER.z1 - PIER.z0, fisher = useRef<Gait>({ speed: 0, wave: 0 }), kid = useRef<Gait>({ speed: 0, wave: 0 });
  useTick(() => {
    // 배가 막 들어오면 손을 흔든다
    const hello = W.ship.mode === "docked" && W.ship.cheer < 6 ? 1 : 0;
    fisher.current.wave = hello;
    kid.current.wave = hello;
  });
  return (
    <>
      <Box size={[PIER.w, 16, len]} at={[PIER.x, PIER.y - 9, (PIER.z0 + PIER.z1) / 2]} mat={mat(PAL.woodDark)} />
      <Instances geo={UNIT_BOX} material={TINT_SMOOTH} items={p.planks} />
      <Instances geo={UNIT_CYL} material={mat("#7d5a3a", { flat: true })} items={p.posts} />
      <Instances geo={UNIT_CYL} material={TINT_SMOOTH} items={p.bollards} />
      <group position={[PIER.x + 40, PIER.y + 7, PIER.z1 - 130]} rotation={[0, 1.05, 0]}><Person look={{ shirt: PAL.yellow, pants: PAL.navy, cap: PAL.red }} gait={fisher} scale={1.1} /></group>
      <group position={[PIER.x - 50, PIER.y + 7, PIER.z1 - 330]} rotation={[0, 0.8, 0]}><Person look={{ shirt: PAL.pink, pants: "#5a6b7c", bag: PAL.blue }} gait={kid} scale={0.86} /></group>
      <LampPost at={[PIER.x - PIER.w / 2 + 22, PIER.y + 6, PIER.z1 - 560]} lit={lit} />
      <LampPost at={[-1420, QUAY_Y + 3, QUAY_Z - 150]} lit={lit} rotY={-Math.PI / 2} />
      <LampPost at={[330, QUAY_Y + 3, QUAY_Z - 150]} lit={lit} rotY={-Math.PI / 2} />
    </>
  );
}

/* ── 묶어 둔 작은 배 · 부표 ── */

/** 물결에 흔들린다 (자리마다 박자가 조금씩 다르다) */
function Bob({ W, at, rotY = 0, phase, amp = 1, children }: { W: World; at: V3; rotY?: number; phase: number; amp?: number; children: ReactNode }) {
  const g = useRef<THREE.Group>(null);
  useTick(() => {
    const o = g.current, t = W.t;
    if (!o) return;
    o.position.y = at[1] + Math.sin(t * 1.25 + phase) * 5 * amp;
    o.rotation.x = Math.sin(t * 1.05 + phase * 1.7) * 0.035 * amp;
    o.rotation.z = Math.cos(t * 0.85 + phase) * 0.028 * amp;
  });
  return <group position={[at[0], 0, at[2]]} rotation={[0, rotY, 0]}><group ref={g}>{children}</group></group>;
}

type BoatLook = { len: number; side: string; band: string; cabin?: string; mast?: boolean };

function Boat({ look }: { look: BoatLook }) {
  const { len, side, band, cabin, mast } = look, B = len * 0.36, H = len * 0.2;
  const hull = useMemo(() => hullGeo(len, B, H, { band, side, bottom: "#a8483a", deck: "#d9b98a" }), [len, B, H, band, side]);
  useEffect(() => () => hull.dispose(), [hull]);
  return (
    <group position={[0, -H * 0.36, 0]}>
      <mesh geometry={hull} material={VCOL_PAINT} castShadow receiveShadow raycast={() => null} />
      {cabin && <Box size={[len * 0.26, H * 0.85, B * 0.56]} at={[-len * 0.2, H * 1.42, 0]} mat={mat(cabin)} />}
      {cabin && <Box size={[len * 0.3, 8, B * 0.64]} at={[-len * 0.2, H * 1.86, 0]} mat={mat(PAL.navy)} />}
      {mast && <Cyl r={5} h={len * 0.62} at={[len * 0.08, H + len * 0.31, 0]} mat={mat(PAL.woodDark)} seg={6} />}
      {mast && <Box size={[52, 30, 3]} at={[len * 0.08 - 28, H + len * 0.58, 0]} mat={mat(band)} cast={false} />}
      {!cabin && [-0.16, 0.12].map((x) => <Box key={x} size={[26, 6, B * 0.8]} at={[len * x, H * 1.02, 0]} mat={mat(PAL.wood)} cast={false} />)}
    </group>
  );
}

export function Moored({ W }: { W: World }) {
  const lampOn = mat("#ffe7a0", { emissive: "#ffd070", glow: 1.2 });
  const buoy = (at: V3, color: string, phase: number) => (
    <Bob W={W} at={at} phase={phase} amp={2.2}>
      <Cyl r={62} r2={48} h={50} at={[0, 12, 0]} mat={mat(color, { rough: 0.55 })} seg={10} />
      <Cyl r={34} r2={10} h={150} at={[0, 110, 0]} mat={mat(color, { rough: 0.55 })} seg={8} />
      <Ball r={13} at={[0, 194, 0]} mat={lampOn} />
    </Bob>
  );
  return (
    <>
      <Bob W={W} at={[-960, 0, QUAY_Z + 150]} rotY={0.04} phase={0.4}><Boat look={{ len: 560, side: "#f4f1e8", band: "#3f86d9", cabin: "#fbf9f4", mast: true }} /></Bob>
      <Bob W={W} at={[-1700, 0, QUAY_Z + 140]} rotY={Math.PI - 0.05} phase={2.1}><Boat look={{ len: 500, side: "#2f8f83", band: "#f6c544", cabin: "#f3ead9" }} /></Bob>
      <Bob W={W} at={[PIER.x - PIER.w / 2 - 125, 0, -640]} rotY={Math.PI / 2 + 0.03} phase={3.3}><Boat look={{ len: 520, side: "#e5533d", band: "#fbf9f4", mast: true, cabin: "#fbf9f4" }} /></Bob>
      <Bob W={W} at={[PIER.x - PIER.w / 2 - 95, 0, -150]} rotY={Math.PI / 2 - 0.06} phase={5.0} amp={1.4}><Boat look={{ len: 340, side: "#f6c544", band: "#2c4770" }} /></Bob>
      <Bob W={W} at={[-2500, 0, QUAY_Z + 135]} rotY={-0.03} phase={1.2} amp={1.3}><Boat look={{ len: 360, side: "#fbf9f4", band: "#e5533d" }} /></Bob>
      {buoy([820, 0, 1380], PAL.red, 0.9)}
      {buoy([2150, 0, 2450], PAL.green, 2.6)}
    </>
  );
}

/* ── 하늘: 구름 · 별 · 저녁놀 · 갈매기 ── */

const CLOUDS: { at: V3; s: number; v: number }[] = [
  { at: [-5200, 3300, -7500], s: 9, v: 46 }, { at: [-800, 3900, -8600], s: 12, v: 34 }, { at: [3600, 3100, -7000], s: 8, v: 52 },
  { at: [7400, 3600, -8200], s: 10, v: 40 }, { at: [-9000, 3700, -8000], s: 11, v: 38 }, { at: [1200, 4600, -3000], s: 7, v: 60 },
];
const PUFF: [number, number, number, number][] = [[0, 0, 0, 46], [44, -6, 6, 34], [-42, -8, -4, 30], [14, 16, -6, 30]];
const WRAP = 12000;

export function Sky({ W }: { W: World }) {
  const puff = useMemo(() => blobGeo(1, 0.08, 17), []);
  useEffect(() => () => puff.dispose(), [puff]);
  const cloudMat = useOwnMat("#ffffff", { rough: 1, flat: true, emissive: "#ff9f7e", glow: 0 });
  const clouds = useRef<THREE.InstancedMesh>(null), gulls = useRef<THREE.InstancedMesh>(null);

  const stars = useMemo(() => {
    const r = rng(101), pos: number[] = [];
    for (let k = 0; k < 190; k++) {
      const el = 0.16 + r() * 1.3, az = r() * Math.PI * 2, R = 10500;
      pos.push(Math.cos(el) * Math.sin(az) * R, Math.sin(el) * R, Math.cos(el) * Math.cos(az) * R);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    return { geo: g, mat: new THREE.PointsMaterial({ color: "#fff7df", size: 2.6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false }) };
  }, []);
  // 저녁놀: 수평선을 따라 두른 띠 (해가 진 쪽이 더 붉다)
  const glow = useMemo(() => {
    const tex = canvasTexture(256, 64, (g, w, h) => {
      const v = g.createLinearGradient(0, 0, 0, h);
      v.addColorStop(0, "rgba(255,150,110,0)"); v.addColorStop(0.55, "rgba(255,150,100,0.42)"); v.addColorStop(0.9, "rgba(255,190,120,0.95)"); v.addColorStop(1, "rgba(255,205,140,1)");
      g.fillStyle = v; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = "destination-in";
      const u = g.createLinearGradient(0, 0, w, 0);
      u.addColorStop(0, "rgba(0,0,0,0.22)"); u.addColorStop(0.3, "rgba(0,0,0,0.3)"); u.addColorStop(0.6, "rgba(0,0,0,1)"); u.addColorStop(0.85, "rgba(0,0,0,0.3)"); u.addColorStop(1, "rgba(0,0,0,0.22)");
      g.fillStyle = u; g.fillRect(0, 0, w, h);
    });
    return { tex, mat: new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, side: THREE.BackSide, fog: false }) };
  }, []);
  useEffect(() => () => { stars.geo.dispose(); stars.mat.dispose(); glow.tex.dispose(); glow.mat.dispose(); }, [stars, glow]);

  useTick(() => {
    const t = W.t, n = W.night;
    stars.mat.opacity = Math.max(0, (n - 0.45) / 0.55) * 0.95;
    glow.mat.opacity = Math.min(1, n * 1.6) * 0.9;
    cloudMat.emissiveIntensity = n * 0.42;
    const c = clouds.current;
    if (c) {
      let i = 0;
      for (let k = 0; k < CLOUDS.length; k++) {
        const cl = CLOUDS[k], x = ((((cl.at[0] + cl.v * t + WRAP) % (WRAP * 2)) + WRAP * 2) % (WRAP * 2)) - WRAP;
        for (let j = 0; j < PUFF.length; j++) {
          const pf = PUFF[j], r = pf[3] * cl.s;
          placeNum(c, i++, x + pf[0] * cl.s, cl.at[1] + pf[1] * cl.s, cl.at[2] + pf[2] * cl.s, r, r * 0.6, r * 0.8);
        }
      }
      c.instanceMatrix.needsUpdate = true;
    }
    const g = gulls.current;
    if (g) {
      for (let i = 0; i < 7; i++) {
        // 등대와 항구 위를 저마다 다른 원으로 돈다
        const cx = i < 4 ? 1350 : -700, cz = i < 4 ? -300 : -900, R = 520 + i * 130, w = (0.2 + i * 0.017) * (i % 2 ? 1 : -1), a = t * w + i * 1.9;
        const flap = Math.sin(t * (6 + i * 0.5) + i) * 0.75 + 0.25;
        placeNum(g, i, cx + Math.cos(a) * R, 1150 + i * 120 + Math.sin(t * 0.5 + i) * 60, cz + Math.sin(a) * R, 92, 34 * flap, 92, -a + (w > 0 ? 0 : Math.PI));
      }
      g.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <>
      <instancedMesh ref={clouds} args={[puff, cloudMat, CLOUDS.length * PUFF.length]} frustumCulled={false} raycast={() => null} />
      <instancedMesh ref={gulls} args={[GULL, mat("#fbf9f4", { flat: true, side: THREE.DoubleSide }), 7]} frustumCulled={false} raycast={() => null} />
      <points geometry={stars.geo} material={stars.mat} frustumCulled={false} raycast={() => null} />
      <mesh position={[0, 1500, 0]} material={glow.mat} raycast={() => null} frustumCulled={false}><cylinderGeometry args={[11500, 11500, 3800, 48, 1, true]} /></mesh>
    </>
  );
}
