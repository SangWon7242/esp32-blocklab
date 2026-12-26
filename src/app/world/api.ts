import { useFrame } from "@react-three/fiber";
import type { ComponentType } from "react";
import type { Device } from "@/track/sim/circuit";
import type { Inputs } from "@/track/sim/engine";
import type { Mission } from "@/track/world/mission";
import { useViewerApi, type ViewerState, type WorldRuntime } from "../track/wiring3d/store";

/*
 * 월드 장면이 쓰는 약속. 장면은 이 파일과 kit.tsx, 그리고 시뮬레이션 읽기(diorama/common.ts)만 알면 된다.
 * 시리얼 · 실행 모드 · 카메라 · HUD 는 틀(WorldCanvas · WorldShell)이 맡는다 — 장면마다 복사하지 않는다.
 *
 * 길이 단위는 cm 다 (사람 키 150, 문 높이 210, 자동차 길이 380). 초음파 거리(cm)를 그대로 자리로 쓸 수 있다.
 * 축: x 가로 · y 위 · z 보는 사람 쪽.
 *
 * 장면의 시간:
 *   - s.running 이 false 면(멈춤 · 실제 보드의 값이 아직 없거나 끊김) 미션에 드는 사건 — 사람 · 차의 이동, 부딪힘, 지나감,
 *     불이 번짐, 기다린 시간 — 을 진행하지 않는다. 구름 · 물결 같은 배경은 계속 움직여도 된다.
 *   - newRun(w, seen) 이 true 면 새 판이다 (실행을 새로 시작 · 다시 도전 · 모드 바꿈). 지난 판의 사건 기록과 물건 자리를 처음으로 돌린다.
 */

type V3 = [number, number, number];

/** 고정 시점 하나 */
export type CameraShot = { id: string; name: string; pos: V3; look: V3 };

/** 하늘과 빛 (틀이 깐다). night 사실(0 낮 ~ 1 밤)이 있으면 그만큼 어두워진다 */
export type WorldLook = {
  /** 하늘 위쪽 · 지평선 색 */
  sky: [string, string];
  /** 해가 있는 쪽 (정규화하지 않아도 된다) */
  sun: V3;
  sunColor?: string;
  /** 실내면 하늘 대신 방 안 빛 */
  indoor?: boolean;
  /** 멀리 흐려지는 거리 (없으면 안개 없음) */
  fog?: [number, number];
};

export type WorldDef = {
  id: string;
  /** 화면에 적는 이름 ("편의점 자동문") */
  title: string;
  /** 한 줄 소개 */
  about: string;
  look: WorldLook;
  /** 첫째가 처음 시점 */
  shots: CameraShot[];
  /**
   * 좁은 화면(폰 세로)에서 처음 시점이 물러설 수 있는 배수 (없으면 1.5). 뒤에 건물이 있어 물러설 자리가 없는 장면은 1 에 가깝게 둔다
   * — 모자라는 만큼은 화각을 넓혀 채운다.
   */
  pullBack?: number;
  /**
   * 게임 월드: 화면 왼쪽 위의 칸(미션 · 조작기)이 경기장을 가리지 않게 장면을 남은 자리에 맞추고, 방향키를 게임이 쓴다 (카메라는 WASD).
   * 「다음 미션」 도 새 판으로 시작한다.
   */
  game?: boolean;
  /** 넓은 화면에서 실험 조작 칸 옆으로 장면을 맞춘다. */
  sidePanel?: boolean;
  /** 걸어 다닐 수 있는 바닥 (x · z 범위) — 카메라가 이 밖으로 나가지 않는다 */
  bounds: { min: [number, number]; max: [number, number] };
  /** 그림자가 덮을 반지름 */
  radius: number;
  Scene: ComponentType;
  missions: Mission[];
  deviceMissions?(devices: readonly Device[]): Mission[];
  /**
   * 장면이 맡아 움직이는 입력 장치 종류 (사람 자리로 초음파 거리를, 해로 빛 센서를 …).
   * 여기에 없는 입력 장치는 틀이 「가상 센서」 조작 칸을 따로 내 준다 (손잡이 · 버튼처럼 장면에 없는 것).
   */
  drives?: Device["kind"][];
  /** 값 칸에 적을 값들 (센서값 · 상태). 화면에 적을 글만 돌려준다 */
  readings?(s: ViewerState): [string, string][];
};

/** 월드 틀 안에서만 부른다 */
export const useWorldApi = useViewerApi;

/** 한 화면에 지난 시간 (오래 쉬었다 그리는 첫 화면이 한꺼번에 건너뛰지 않게 자른다) */
const cap = (dt: number) => Math.min(dt, 0.05);

/** 매 화면: 뷰어 상태 · 지난 초 · 월드 실행 상태 */
export function useTick(fn: (s: ViewerState, dt: number, w: WorldRuntime) => void) {
  const api = useViewerApi();
  useFrame((_, raw) => {
    const s = api.getState();
    if (s.world) fn(s, cap(raw), s.world);
  });
}

/**
 * 가상 센서를 바꾼다 (사람이 다가온다 · 해가 진다 …). 실제 보드가 값을 정하는 동안에는 아무것도 하지 않는다 —
 * 그때는 거꾸로, 장면이 sim.inputs 의 값을 읽어 사람 · 해를 그 자리에 놓는다.
 */
export function setInput(s: ViewerState, fn: (inputs: Inputs) => void) {
  if (s.sim && !s.world?.real) fn(s.sim.inputs);
}

/** 게임 월드의 큰 안내 (화면 위 가운데). again 이면 「다시 하기」 단추를 함께 낸다. 비우면 사라진다 */
export function setBanner(s: ViewerState, title = "", sub = "", again = false) {
  setFact(s, "banner", title);
  setFact(s, "bannerSub", sub);
  setFact(s, "bannerAgain", again);
}

/** 사실 알리기 (미션 · 디버깅 패널이 본다) */
export function setFact(s: ViewerState, key: string, value: number | boolean | string) {
  if (s.world) s.world.facts[key] = value;
}

export const isReal = (s: ViewerState) => s.world?.real === true;

/**
 * 새 판이 시작됐는지 (실행을 새로 시작 · 다시 도전 · 모드 바꿈). seen 은 장면이 쥐고 있는 { run } 하나다 (처음에는 -1).
 *   const seen = useRef({ run: -1 });
 *   useTick((s, dt, w) => { if (newRun(w, seen.current)) reset(); … });
 * 미션은 새 판의 첫 두 화면을 건너뛰고 판정하므로, 장면이 기록을 0 으로 돌린 뒤의 값을 기준으로 삼는다.
 */
/** 값 칸에 적는 말: 실제 보드 모드에서 아직 실물 값이 오지 않은 센서 */
export const UNMEASURED = "측정 전";
/**
 * 실제 보드 모드에서 이 장치의 실물 값이 이번 실행에 아직 한 번도 오지 않았다 (코드가 그 센서를 읽지 않았다).
 * 그때 화면에 있는 값은 잰 값이 아니라 처음 값이다 — 값 칸에는 `UNMEASURED` 로 적는다.
 */
export function unmeasured(s: ViewerState, d: { kind: string; part: number } | undefined): boolean {
  const w = s.world;
  return d !== undefined && w?.real === true && !(w.measured?.has(`${d.kind}-${d.part}`) ?? false);
}

export function newRun(w: WorldRuntime, seen: { run: number }): boolean {
  if (seen.run === w.run) return false;
  seen.run = w.run;
  return true;
}
