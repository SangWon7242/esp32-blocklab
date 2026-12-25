import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { Box, Cyl, Part } from "../../kit";
import { canvasTexture, noOutline } from "../../materials";
import { useViewerApi } from "../../store";
import { HideFromBehind } from "../pieces";
import { Blob, frameDt, lookOf, SkyCard } from "./look";
import { M, pbr, surface, type Surface } from "./textures";

/*
 * 자율 프로젝트 현장 모형의 「자리」: 고른 부품이 놓일 곳을 진짜 장소처럼 꾸민다 (바닥 + 뒤쪽 벽 한 장).
 *   entrance — 집 현관 앞: 회벽 · 돌 받침 · 문틀 · 차양 · 보도블록. 문 안쪽으로 마루가 보인다
 *   desk     — 창가 책상 위 (책상 물건 크기, 1 단위 = 0.5cm): 나무 책상 윗면 · 칠한 벽 · 창문(창밖 하늘)
 *   street   — 골목: 보도블록 · 풀밭 · 벽돌 담 · 하늘 판 (낮 ↔ 노을 ↔ 밤)
 * 현관 · 골목의 크기는 사람 기준 (1 단위 = 1.25cm): 문 높이 160(2m) · 벽 210 · 사람 120(150cm).
 * 뒤쪽 벽은 카메라가 뒤로 돌아가면 감춘다 (360도로 돌려 봐도 모형을 가리지 않게).
 */

type V3 = [number, number, number];

/** 바닥 판 윗면 */
export const FLOOR = 6;

export type Setting = "entrance" | "desk" | "street";

/** 자리마다 방 깊이 · 뒤쪽 벽 앞면 z */
export const SET: Record<Setting, { depth: number; wallZ: number; wallH: number }> = {
  entrance: { depth: 236, wallZ: -56, wallH: 210 },
  desk: { depth: 200, wallZ: -88, wallH: 158 },
  street: { depth: 230, wallZ: -96, wallH: 62 },
};

/* ── 무늬가 크기대로 되풀이되는 상자 · 판 (벽 조각을 이어 붙여도 무늬가 끊기지 않는다) ── */

const tiled = new Map<string, THREE.BufferGeometry>();

/** 상자. unit 단위마다 무늬가 한 번. (ox, oy)는 무늬를 맞출 기준 자리 (벽 조각의 왼쪽 아래) */
export function tiledBox(w: number, h: number, d: number, unit: number, ox = 0, oy = 0): THREE.BufferGeometry {
  const key = `b|${w}|${h}|${d}|${unit}|${ox}|${oy}`;
  let g = tiled.get(key);
  if (!g) {
    g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv;
    // 면 차례: +x -x +y -y +z -z (면마다 꼭짓점 넷)
    const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, (uv.getX(k) * dims[f][0] + (f >= 4 ? ox : 0)) / unit, (uv.getY(k) * dims[f][1] + (f >= 4 || f < 2 ? oy : 0)) / unit);
    }
    tiled.set(key, g);
  }
  return g;
}

/** 바닥에 깐 판 (위를 본다). ux · uz 단위마다 무늬가 한 번 */
export function tiledFloor(w: number, d: number, ux: number, uz: number, ox = 0, oz = 0): THREE.BufferGeometry {
  const key = `f|${w}|${d}|${ux}|${uz}|${ox}|${oz}`;
  let g = tiled.get(key);
  if (!g) {
    g = new THREE.PlaneGeometry(w, d);
    g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w + ox) / ux, (uv.getY(i) * d + oz) / uz);
    tiled.set(key, g);
  }
  return g;
}

export function TBox({ size, at, mat, unit = 120, o = [0, 0], cast = true }: { size: V3; at: V3; mat: THREE.Material; unit?: number; o?: [number, number]; cast?: boolean }) {
  return <mesh position={at} geometry={tiledBox(size[0], size[1], size[2], unit, o[0], o[1])} material={mat} castShadow={cast} receiveShadow />;
}

// 위를 보는 면은 해 + 하늘빛을 함께 받아 가장 밝다 — 바닥은 하늘빛을 덜 받게 해서 무늬가 날아가지 않게 한다 (env)
const FLOORS: Record<string, { tex: Surface; ux: number; uz: number; rough: number; bump: number; color?: string; env?: number }> = {
  pavers: { tex: "pavers", ux: 64, uz: 64, rough: 0.9, bump: 0.9, color: "#cfc8bd", env: 0.5 },
  boards: { tex: "floorboards", ux: 112, uz: 56, rough: 0.55, bump: 0.5, env: 0.7 },
  tiles: { tex: "tiles", ux: 96, uz: 96, rough: 0.42, bump: 0.5, env: 0.7 },
};

/** 바닥 한 구역 (판 윗면에 깐다). x0~x1 · z0~z1 */
function FloorArea({ kind, x0, x1, z0, z1 }: { kind: keyof typeof FLOORS; x0: number; x1: number; z0: number; z1: number }) {
  const f = FLOORS[kind];
  const w = x1 - x0, d = z1 - z0;
  return <mesh position={[(x0 + x1) / 2, FLOOR + 0.06, (z0 + z1) / 2]} geometry={tiledFloor(w, d, f.ux, f.uz, x0, z0)} material={surface(f.tex, { rough: f.rough, bump: f.bump, color: f.color, env: f.env })} receiveShadow raycast={() => null} />;
}

/** 바닥 판 (옆면은 콘크리트) */
function Slab({ w, d }: { w: number; d: number }) {
  return <TBox size={[w, FLOOR, d]} at={[0, FLOOR / 2, 0]} mat={surface("concrete", { rough: 0.92 })} unit={90} />;
}

/* ── 창문 ── */

let roomTex: THREE.CanvasTexture | null = null;
/** 창 안쪽으로 비치는 방 (어둑한 벽 · 커튼) */
function roomTexture() {
  if (!roomTex) {
    roomTex = canvasTexture(128, 128, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, "#5a6470"); gr.addColorStop(1, "#3c444e");
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      // 커튼 주름
      for (const x0 of [0, w * 0.76]) for (let i = 0; i < 6; i++) {
        g.fillStyle = i % 2 ? "#e9dfcf" : "#d6c9b4";
        g.fillRect(x0 + (i * w * 0.24) / 6, 0, (w * 0.24) / 6, h);
      }
    });
  }
  return roomTex;
}

/**
 * 집 바깥벽의 창문 (벽 앞면에 붙인다: 틀 · 유리 · 안쪽 방). 밤이 되면 방에 불이 켜져 창이 따뜻하게 빛난다.
 * at 은 창 가운데(벽 앞면)
 */
export function FacadeWindow({ at, w = 52, h = 62 }: { at: V3; w?: number; h?: number }) {
  const api = useViewerApi();
  const inside = useMemo(() => new THREE.MeshStandardMaterial({ map: roomTexture(), roughness: 0.9, emissive: "#ffcf8a", emissiveMap: roomTexture(), emissiveIntensity: 0 }), []);
  useEffect(() => () => inside.dispose(), [inside]);
  useFrame(() => { inside.emissiveIntensity = (1 - THREE.MathUtils.smoothstep(lookOf(api).day, 0.15, 0.6)) * 1.5; });
  const frame = surface("painted", { rough: 0.5, bump: 0.3 });
  return (
    <group position={at}>
      <mesh position={[0, 0, 0.4]} material={inside} raycast={() => null}><planeGeometry args={[w, h]} /></mesh>
      <mesh position={[0, 0, 1.6]} material={M.glass()} raycast={() => null}><planeGeometry args={[w, h]} /></mesh>
      {[-1, 1].map((k) => <Box key={`s${k}`} size={[4, h + 8, 5]} at={[k * (w / 2 + 2), 0, 1.5]} mat={frame} />)}
      <Box size={[w + 8, 4, 5]} at={[0, h / 2 + 2, 1.5]} mat={frame} />
      <Box size={[2.4, h, 3]} at={[0, 0, 1.8]} mat={frame} cast={false} />
      <Box size={[w, 2.4, 3]} at={[0, h * 0.12, 1.8]} mat={frame} cast={false} />
      {/* 창턱 · 꽃 상자 */}
      <Box size={[w + 14, 3.5, 10]} at={[0, -h / 2 - 1.8, 4]} mat={surface("concrete", { rough: 0.8, color: "#e6e1d8" })} />
      <Box size={[w - 4, 9, 9]} at={[0, -h / 2 + 4.6, 6]} mat={surface("walnut", { rough: 0.7 })} />
      {Array.from({ length: 5 }, (_, k) => (
        <group key={k} position={[-w / 2 + 8 + (k * (w - 16)) / 4, -h / 2 + 11, 6]}>
          <mesh material={pbr(k % 2 ? "#4f9d56" : "#3d8a48", { rough: 0.8 })} castShadow scale={[1, 0.8, 0.9]}><sphereGeometry args={[5.6, 10, 8]} /></mesh>
          <mesh position={[k % 2 ? 2 : -2, 3.4, 2.6]} material={pbr(["#f06595", "#ffd43b", "#ff8787"][k % 3], { rough: 0.6 })}><sphereGeometry args={[1.9, 8, 6]} /></mesh>
        </group>
      ))}
    </group>
  );
}

/* ── 현관 앞 ── */

export type Opening = { x: number; w: number; h: number };

/**
 * 집 현관 앞. doors 는 문 구멍 자리(모형 x). windows 는 창문을 낼 자리(모형 x, 비면 내지 않는다).
 * 문짝 · 문틀 · 차양은 문 칸이 그린다 (여기는 벽에 구멍만 낸다)
 */
export function EntranceSet({ w, doors, windows }: { w: number; doors: Opening[]; windows: number[] }) {
  const { depth: d, wallZ, wallH: H } = SET.entrance;
  const T = 10, zc = wallZ - T / 2;
  const stucco = surface("stucco", { rough: 0.93, bump: 0.5 }), stone = surface("concrete", { rough: 0.9, color: "#b9b2a6", bump: 1 });
  // 벽을 문 구멍 사이 조각으로 나눈다
  const cuts = [...doors].sort((a, b) => a.x - b.x);
  const pieces: ReactNode[] = [];
  let x = -w / 2;
  cuts.forEach((c, i) => {
    const l = c.x - c.w / 2, r = c.x + c.w / 2;
    if (l > x) pieces.push(<WallPiece key={`w${i}`} x0={x} x1={l} zc={zc} T={T} H={H} mat={stucco} stone={stone} />);
    // 문 위 벽
    pieces.push(<TBox key={`l${i}`} size={[c.w, H - c.h, T]} at={[c.x, FLOOR + c.h + (H - c.h) / 2, zc]} mat={stucco} o={[l, c.h]} />);
    x = r;
  });
  if (x < w / 2) pieces.push(<WallPiece key="end" x0={x} x1={w / 2} zc={zc} T={T} H={H} mat={stucco} stone={stone} />);
  return (
    <group>
      <Slab w={w} d={d} />
      <FloorArea kind="pavers" x0={-w / 2} x1={w / 2} z0={wallZ} z1={d / 2} />
      <FloorArea kind="boards" x0={-w / 2} x1={w / 2} z0={-d / 2} z1={wallZ} />
      <HideFromBehind frontZ={wallZ}>
        {pieces}
        {/* 지붕 처마 */}
        <Box size={[w + 8, 5, T + 14]} at={[0, FLOOR + H + 2.5, zc + 2]} mat={pbr("#5b6470", { rough: 0.6 })} />
        {windows.map((wx) => <FacadeWindow key={wx} at={[wx, FLOOR + 118, wallZ]} />)}
        {/* 벽 아래 그늘 */}
        <Blob at={[0, FLOOR, wallZ + 3]} r={w / 2} rz={9} opacity={0.2} />
      </HideFromBehind>
      {/* 문 안쪽: 현관 복도의 벽 (열린 문 사이로 보인다) */}
      {cuts.map((c) => <mesh key={c.x} position={[c.x, FLOOR + (c.h + 4) / 2, -d / 2 + 3]} material={pbr("#e9d2b0", { rough: 0.9, emissive: "#ffcc88", glow: 0.22 })} raycast={() => null}><planeGeometry args={[c.w + 70, c.h + 4]} /></mesh>)}
    </group>
  );
}

function WallPiece({ x0, x1, zc, T, H, mat, stone }: { x0: number; x1: number; zc: number; T: number; H: number; mat: THREE.Material; stone: THREE.Material }) {
  const w = x1 - x0, cx = (x0 + x1) / 2;
  return (
    <>
      <TBox size={[w, H, T]} at={[cx, FLOOR + H / 2, zc]} mat={mat} o={[x0, 0]} />
      {/* 돌 받침 띠 */}
      <TBox size={[w, 22, T + 3]} at={[cx, FLOOR + 11, zc]} mat={stone} unit={70} o={[x0, 0]} />
      <Box size={[w, 2.4, T + 4.4]} at={[cx, FLOOR + 23, zc]} mat={stone} cast={false} />
    </>
  );
}

/* ── 책상 위 ── */

/**
 * 창가 책상 위 (1 단위 = 0.5cm): 나무 책상 윗면 · 칠한 벽 · 창문. window 는 창문 가운데 x.
 * 창밖은 하늘 판 — 밝기를 따라 낮 · 노을 · 밤으로 바뀐다. sun 은 창밖 하늘을 눌러 할 수 있는 일
 */
export function DeskSet({ w, window: win, sun }: { w: number; window: number; sun: SunUse }) {
  const { depth: d, wallZ, wallH: H } = SET.desk;
  const T = 8, zc = wallZ - T / 2;
  const paint = surface("wallpaint", { rough: 0.95, bump: 0.35, color: "#e9eee4" }), white = pbr("#f6f3ec", { rough: 0.5 });
  const W = Math.min(116, w - 40), WH = 104, sill = 30; // 창 구멍 폭 · 높이 · 책상에서 창턱까지
  const l = win - W / 2, r = win + W / 2;
  return (
    <group>
      {/* 책상 윗판: 앞 모서리가 보이는 두툼한 나무판 */}
      <TBox size={[w, FLOOR, d]} at={[0, FLOOR / 2, 0]} mat={surface("oak", { rough: 0.6, color: "#e6d2b8" })} unit={160} />
      <mesh position={[0, FLOOR + 0.06, (wallZ + d / 2) / 2]} geometry={tiledFloor(w, d / 2 - wallZ, 220, 220, -w / 2, 0)} material={surface("desk", { rough: 0.48, bump: 0.35, env: 0.7 })} receiveShadow raycast={() => null} />
      <HideFromBehind frontZ={wallZ}>
        {l > -w / 2 && <TBox size={[l + w / 2, H, T]} at={[(l - w / 2) / 2, FLOOR + H / 2, zc]} mat={paint} o={[-w / 2, 0]} />}
        {r < w / 2 && <TBox size={[w / 2 - r, H, T]} at={[(r + w / 2) / 2, FLOOR + H / 2, zc]} mat={paint} o={[r, 0]} />}
        <TBox size={[W, sill, T]} at={[win, FLOOR + sill / 2, zc]} mat={paint} o={[l, 0]} />
        <TBox size={[W, H - sill - WH, T]} at={[win, FLOOR + sill + WH + (H - sill - WH) / 2, zc]} mat={paint} o={[l, sill + WH]} />
        <Box size={[w + 4, 4, T + 4]} at={[0, FLOOR + H + 2, zc]} mat={white} />
        <Blob at={[0, FLOOR, wallZ + 3]} r={w / 2} rz={8} opacity={0.2} />
        <group position={[win, FLOOR + sill, 0]}>
          {/* 창밖 하늘 (벽 뒤) */}
          <SkyCard w={W + 10} h={WH + 30} at={[0, -24, zc - T / 2 - 1]} round={0}><SunButton w={W - 6} h={WH} y={24 + WH / 2} {...sun} /></SkyCard>
          {/* 창틀 · 가운데 살 · 유리 */}
          {[-1, 1].map((k) => <Box key={k} size={[4.5, WH + 4, T + 3]} at={[k * (W / 2 - 1), WH / 2, zc]} mat={white} />)}
          <Box size={[W + 4, 4.5, T + 3]} at={[0, WH + 0.4, zc]} mat={white} />
          <Box size={[3, WH, 4]} at={[0, WH / 2, zc]} mat={white} cast={false} />
          <mesh position={[0, WH / 2, zc + 0.5]} material={M.glass()} raycast={() => null}><planeGeometry args={[W - 6, WH - 2]} /></mesh>
          {/* 창턱 */}
          <Box size={[W + 14, 4, T + 12]} at={[0, -1.2, zc + 4]} mat={white} />
        </group>
      </HideFromBehind>
    </group>
  );
}

/* ── 골목 ── */

/** 골목: 보도블록 · 풀밭 · 벽돌 담 · 하늘 판. sun 은 하늘을 눌러 할 수 있는 일 */
export function StreetSet({ w, sun }: { w: number; sun: SunUse }) {
  const { depth: d, wallZ, wallH: H } = SET.street;
  const T = 10, zc = wallZ - T / 2;
  const brick = surface("brick", { rough: 0.9, bump: 1.2 }), cap = surface("concrete", { rough: 0.85, color: "#d8d3ca" });
  const grass = pbr("#7aa957", { rough: 1 }), hedge = pbr("#3f8a4a", { rough: 0.95 });
  const n = Math.max(3, Math.round(w / 46));
  return (
    <group>
      <Slab w={w} d={d} />
      <FloorArea kind="pavers" x0={-w / 2} x1={w / 2} z0={wallZ + 22} z1={d / 2} />
      {/* 풀밭 띠 · 경계석 */}
      <mesh position={[0, FLOOR + 0.06, (wallZ - d / 2 + 22) / 2]} rotation={[-Math.PI / 2, 0, 0]} material={grass} receiveShadow raycast={() => null}><planeGeometry args={[w, wallZ + 22 + d / 2]} /></mesh>
      <Box size={[w, 3, 4]} at={[0, FLOOR + 1.5, wallZ + 22]} mat={cap} cast={false} />
      <HideFromBehind frontZ={wallZ}>
        <SkyCard w={w - 4} h={210} at={[0, FLOOR, -d / 2 + 3]}><SunButton w={w - 4} h={210 - H - 20} y={H + 20 + (210 - H - 20) / 2} {...sun} /></SkyCard>
        <TBox size={[w, H, T]} at={[0, FLOOR + H / 2, zc]} mat={brick} unit={56} o={[-w / 2, 0]} />
        <Box size={[w + 3, 4, T + 5]} at={[0, FLOOR + H + 2, zc]} mat={cap} />
        {/* 담 너머 산울타리 */}
        {Array.from({ length: n }, (_, k) => {
          const x = -w / 2 + ((k + 0.5) * w) / n;
          return <mesh key={k} position={[x, FLOOR + H + 6 + (k % 2) * 5, zc - 9]} scale={[1, 0.62 + (k % 3) * 0.08, 0.5]} material={hedge} castShadow><sphereGeometry args={[w / n / 1.7, 12, 9]} /></mesh>;
        })}
        <Blob at={[0, FLOOR, wallZ + 3]} r={w / 2} rz={9} opacity={0.2} />
      </HideFromBehind>
      {/* 풀 포기 */}
      {Array.from({ length: Math.round(w / 34) }, (_, k) => {
        const x = -w / 2 + 14 + k * 34 + ((k * 13) % 9);
        return <mesh key={k} position={[x, FLOOR + 2.4, wallZ + 8 + ((k * 7) % 9)]} scale={[1, 0.7, 0.8]} material={pbr(k % 2 ? "#6a9c4c" : "#89b765", { rough: 1 })} castShadow><sphereGeometry args={[4.2, 8, 6]} /></mesh>;
      })}
    </group>
  );
}

/* ── 해: 누르면 밤낮을 바꾸고(빛 센서가 있을 때), 누르고 있으면 흙을 말린다(화분이 있을 때) ── */

/**
 * 하늘 판 위의 보이지 않는 누름 칸 (해 자리). night: 짧게 누르면 낮 ↔ 밤. dry: 누르고 있는 동안 흙이 마른다.
 * 밤낮은 2초쯤 걸려 천천히 바뀐다 (주변 밝기 inputs.light 를 조금씩 옮긴다 — 조절판 · 실물 값이 바꾸면 그쪽을 따른다)
 */
export type SunUse = { night: boolean; dry: boolean };

export function SunButton({ w, h, y, night, dry }: { w: number; h: number; y: number } & SunUse) {
  const api = useViewerApi();
  const held = useRef(false);
  const goal = useRef<number | null>(null);
  const wrote = useRef<number | null>(null);
  const downAt = useRef(0);
  const press = (on: boolean) => (e?: ThreeEvent<PointerEvent>) => { e?.stopPropagation(); held.current = on; if (on) downAt.current = performance.now(); api.getState().invalidate(); };
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    // 오래 누르고 있다 뗀 것(흙 말리기)은 밤낮을 바꾸지 않는다
    if (e.delta > 4 || !night || (dry && performance.now() - downAt.current > 350)) return;
    const s = api.getState();
    if (!s.sim) return;
    goal.current = s.sim.inputs.light > 0.4 ? 0.06 : 0.75;
    wrote.current = s.sim.inputs.light;
    s.invalidate();
  };
  useFrame((_, raw) => {
    const s = api.getState(), dt = frameDt(raw);
    if (!s.sim) return;
    if (goal.current !== null) {
      // 다른 것(조절판 · 실물)이 밝기를 바꿨으면 그만둔다
      if (wrote.current !== null && Math.abs(s.sim.inputs.light - wrote.current) > 1e-6) goal.current = null;
      else {
        const cur = s.sim.inputs.light, step = dt * 0.36;
        const next = Math.abs(goal.current - cur) <= step ? goal.current : cur + Math.sign(goal.current - cur) * step;
        s.sim.inputs.light = wrote.current = next;
        if (next === goal.current) goal.current = null;
        s.invalidate();
      }
    }
    if (dry && held.current) { s.sim.inputs.soil = Math.max(0, s.sim.inputs.soil - dt * 0.12); s.invalidate(); }
  });
  if (!night && !dry) return null;
  const text = night && dry ? "누르면 낮과 밤이 바뀌어요. 누르고 있으면 햇볕에 흙이 말라요." : night ? "누르면 해가 지고 밤이 돼요. 다시 누르면 아침이 와요." : "누르고 있으면 햇볕이 쨍쨍 내리쬐어 흙이 빨리 말라요.";
  return (
    <Part id="site-sun" label={night ? "해와 달" : "햇볕"} text={text} card={false} lift={false} glow={false}>
      <mesh position={[0, y, 0.6]} onPointerDown={press(true)} onPointerUp={press(false)} onPointerLeave={press(false)} onClick={click}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </Part>
  );
}

/* ── 가구 · 작은 물건 ── */

/** 작은 나무 탁자 (윗면 높이 top). 가운데 바닥이 원점 */
export function SideTable({ w = 44, d = 40, top = 56, at = [0, 0, 0], wood = "oak" }: { w?: number; d?: number; top?: number; at?: V3; wood?: Surface }) {
  const m = surface(wood, { rough: 0.6 }), leg = surface(wood, { rough: 0.65, color: "#e3d6c4" });
  return (
    <group position={at}>
      <Box size={[w, 4, d]} at={[0, top - 2, 0]} mat={m} />
      <Box size={[w - 8, 5, d - 8]} at={[0, top - 6.5, 0]} mat={leg} cast={false} />
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => <Box key={`${a}${b}`} size={[4, top - 4, 4]} at={[a * (w / 2 - 4), (top - 4) / 2, b * (d / 2 - 4)]} mat={leg} />)}
      <Blob at={[0, 0, 0]} r={w / 2 + 6} rz={d / 2 + 6} opacity={0.3} />
    </group>
  );
}

/** 쇠 기둥 (센서 · 등을 다는 곳). 서 있는 면이 원점 */
export function Post({ h, at = [0, 0, 0], r = 3 }: { h: number; at?: V3; r?: number }) {
  return (
    <group position={at}>
      <Cyl r={r * 3} r2={r * 2.4} h={3} at={[0, 1.5, 0]} mat={M.iron()} seg={20} />
      <Cyl r={r * 1.25} r2={r} h={h - 3} at={[0, 3 + (h - 3) / 2, 0]} mat={M.iron()} seg={14} />
      <Blob at={[0, 0, 0]} r={r * 5} opacity={0.36} />
    </group>
  );
}

/** 문 앞 화분 (둥근 나무) */
export function Topiary({ at, s = 1 }: { at: V3; s?: number }) {
  return (
    <group position={at} scale={s}>
      <Cyl r={9} r2={12} h={18} at={[0, 9, 0]} mat={M.terracotta()} seg={18} />
      <Cyl r={11} h={1.4} at={[0, 17.6, 0]} mat={pbr("#4a3524", { rough: 1 })} seg={18} />
      <Cyl r={1.6} h={20} at={[0, 28, 0]} mat={pbr("#6b4a2f", { rough: 0.9 })} seg={8} />
      <mesh position={[0, 50, 0]} material={pbr("#3f8a4a", { rough: 0.95 })} castShadow><icosahedronGeometry args={[15, 1]} /></mesh>
      <Blob at={[0, 0, 0]} r={17} opacity={0.36} />
    </group>
  );
}

/** 바닥에 붙인 줄자 띠: 센서에서 멀어지는 쪽(+z)으로 10cm 마다 눈금 (1cm = perCm 단위) */
export function Ruler({ at, len, perCm = 3 }: { at: V3; len: number; perCm?: number }) {
  const made = useMemo(() => {
    const tex = canvasTexture(64, Math.round((64 * len) / 12), (g, w, h) => {
      g.fillStyle = "#f8e16c"; g.fillRect(0, 0, w, h);
      const px = h / len;
      g.fillStyle = "#3b3413"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "700 20px system-ui, sans-serif";
      for (let cm = 0; cm * perCm <= len; cm += 5) {
        const y = cm * perCm * px;
        g.fillRect(cm % 10 ? w * 0.6 : 0, y - 1, w, cm % 10 ? 2 : 3);
        if (cm % 10 === 0 && cm > 0) { g.save(); g.translate(w * 0.36, y - 13); g.fillText(String(cm), 0, 0); g.restore(); }
      }
    });
    return { tex, mat: noOutline(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 })) };
  }, [len, perCm]);
  useEffect(() => () => { made.tex.dispose(); made.mat.dispose(); }, [made]);
  return (
    <mesh position={[at[0], at[1] + 0.3, at[2] + len / 2]} rotation={[-Math.PI / 2, 0, 0]} material={made.mat} receiveShadow raycast={() => null}>
      <planeGeometry args={[12, len]} />
    </mesh>
  );
}
