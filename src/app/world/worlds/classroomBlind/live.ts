import * as THREE from "three";
import { newDay, type Day } from "./day";
import { paint } from "./geo";

/*
 * 햇빛 드는 교실이 함께 쓰는 치수와 지금 상태.
 * 길이는 cm. 교실 안 좌표는 바닥이 y = 0 (교실 묶음이 땅에서 FLOOR 만큼 떠 있다), 창가 벽이 z = -300, 칠판 벽이 x = -380.
 */

type V3 = [number, number, number];

export const ROOM = { x0: -380, x1: 380, z0: -300, z1: 300, h: 280, wall: 14 } as const;
/** 교실 바닥이 땅에서 떠 있는 높이 (잘린 바닥 판이 보인다) */
export const FLOOR = 10;
/** 창 셋: 가운데 x · 폭 · 아래 · 위 */
export const WIN = { xs: [-240, 0, 240], w: 170, y0: 85, y1: 235 } as const;
/** 창 사이 벽 기둥: 조작판 · 서보와 빛 센서 */
export const PIER = { panel: -120, gear: 120 } as const;
/** 블라인드 살 수 · 살 사이 */
export const SLATS = 25, PITCH = 6;

/** 해가 있는 쪽 (틀의 해 방향과 같다 — 그림자와 햇빛 무늬가 같은 쪽으로 눕는다) */
export const SUN_DIR: V3 = [0.22, 0.62, -1];
/** 햇빛이 높이 1 을 내려오는 동안 x · z 로 가는 길이 */
export const RAY = { dx: -SUN_DIR[0] / SUN_DIR[1], dz: -SUN_DIR[2] / SUN_DIR[1] } as const;

/** 하늘의 해가 다니는 길 (땅 기준 좌표). k 0 = 낮게 뜬 약한 해, 1 = 높이 뜬 센 해 */
export const SKY = { z: -1150, cx: -40, cy: 170, r: 370, a0: 0.2, a1: 1.42 } as const;
export function sunAt(k: number, out: THREE.Vector3): THREE.Vector3 {
  const a = SKY.a0 + (SKY.a1 - SKY.a0) * k;
  return out.set(SKY.cx + SKY.r * Math.cos(a), SKY.cy + SKY.r * Math.sin(a), SKY.z);
}

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const smooth = (v: number) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** 책상 · 사람 자리에 햇빛 줄기가 닿는지 (창을 거꾸로 따라가 본다). 0 아니면 1 */
export function inBeam(x: number, y: number, z: number): number {
  const up = (z - ROOM.z0) / RAY.dz, wy = y + up, wx = x - RAY.dx * up;
  if (wy < WIN.y0 || wy > WIN.y1) return 0;
  return WIN.xs.some((c) => Math.abs(wx - c) < WIN.w / 2) ? 1 : 0;
}

/**
 * 장면의 지금 상태 (매 화면 고친다 — React 상태가 아니다).
 * 바깥 세상(sun · knob · down — 가상이면 학생의 조작과 저절로 흐르는 하루가, 실제 보드면 실물 센서가 정한다),
 * 장치에서 읽은 것(cmd · set)과 거기서 셈한 것(open · glare · room)만 있다.
 */
export type Live = {
  t: number;
  ready: boolean;
  real: boolean;
  /** 바깥 밝기 0~1 (빛 센서가 보는 값) · 그 밝기일 때 해의 자리 0~1 */
  sun: number;
  k: number;
  /** 저절로 흐르는 하루 (day.ts) · 학생이 해를 쥐고 있는지 */
  day: Day;
  grab: boolean;
  /** 손잡이 0~1 · 버튼이 눌려 있는지 */
  knob: number;
  down: boolean;
  /** 손으로 누르고 있는지 · 짧게 누른 뒤 남은 시간(초) */
  held: boolean;
  pulse: number;
  /** 서보에 내린 각도 · 이번 실행에서 서보에 내린 명령이 있는지 · 살이 실제로 열린 정도 0~1 (서보가 따라가는 중) */
  cmd: number;
  set: boolean;
  open: number;
  /** 책상에 닿는 햇빛 0~1 · 교실 밝기 0~1 */
  glare: number;
  room: number;
};

export const makeLive = (): Live => ({ t: 0, ready: false, real: false, sun: 0.75, k: Math.sqrt(0.75), day: newDay(), grab: false, knob: 0.15, down: false, held: false, pulse: 0, cmd: 0, set: false, open: 0, glare: 0, room: 0.4 });

/** 꼭짓점 색 재질 (교실 · 바깥의 구운 덩어리가 함께 쓴다) */
let shared: THREE.MeshStandardMaterial | null = null, sharedFlat: THREE.MeshStandardMaterial | null = null;
export const PAINT = () => (shared ??= paint());
export const PAINT_FLAT = () => (sharedFlat ??= paint({ flat: true, rough: 0.95 }));

/** 교실 색 */
export const COL = {
  wall: "#f7efe0", wainscot: "#cfe2d4", brick: "#e3a17c", cut: "#b59a7c", plinth: "#d6cdbd", frame: "#fbf9f4",
  wood: "#cf9f66", woodLight: "#ecd3a6", woodDark: "#a8743f", birch: "#f0dcb4", steel: "#8cc3b4",
  board: "#2f5d50", slat: "#f8f2e4", rail: "#e6dfcf",
  pastel: ["#f6c544", "#8fc7e8", "#9ed6b4", "#f3a08c", "#c9b4ea"],
} as const;
