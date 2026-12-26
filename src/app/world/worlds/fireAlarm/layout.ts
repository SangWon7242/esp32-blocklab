import { useEffect, useRef } from "react";
import type { V3 } from "./build";

/*
 * 화재 경보 월드의 자리와 상태.
 * 불이 날 수 있는 방은 둘(집 부엌 · 학교 과학실)이고 크기가 같다. 경보 장치 한 벌을 고른 방으로 옮겨 단다.
 * 방 기준 자리: 가운데 바닥이 (0, 0, 0), 뒷벽이 lz = -170, 트인 앞이 lz = +170.
 */

export type SiteId = "house" | "school";

export const ROOM = { w: 400, d: 340, h: 265 } as const;
/** 방 가운데의 z (뒷벽 z = -340, 트인 앞 z = 0) */
export const ROOM_Z = -170;
export const SITES: Record<SiteId, { x: number; name: string; room: string; to: string }> = {
  house: { x: -320, name: "집", room: "집 부엌", to: "집 부엌으로" },
  school: { x: 320, name: "학교", room: "학교 과학실", to: "학교 과학실로" },
};

/** 방 기준 자리들 */
export const SPOT: V3 = [-90, 97, -140];
export const SENSOR: V3 = [-90, 244, 50];
export const BEAM_Z = 50;
export const PIPE_Z = -80;
export const HEADS: V3[] = [[-90, 250, PIPE_Z], [80, 250, PIPE_Z]];
export const EXTING: V3 = [-176, 0, 118];
export const DOOR_X = 150;
/** 뒷벽 위쪽에 나란히 다는 장치들 (lx) */
export const WALL_Y = 222;
export const WALL = { siren: -50, led: -10, rgb: 16, fan: 62, oled: 138 } as const;

/** 모이는 곳 */
export const MEET: [number, number] = [0, 115];
export const SLOTS: [number, number][] = [[-70, 104], [-22, 158], [30, 98], [76, 152]];

/** 길: 가까운 차로(소방차) · 먼 차로(지나가는 차) */
export const LANE_NEAR = 600, LANE_FAR = 765;
/** 소방차가 쉬는 곳 (화면 밖) */
export const ENGINE_FAR = 2500;

/** 불이 다 번지는 데 걸리는 초 */
export const GROW_SEC = 20;

/** 소방차가 서는 자리 x: 불이 난 건물 앞 (모이는 곳을 가리지 않게 비켜서) */
export const engineStop = (site: SiteId) => SITES[site].x + (site === "house" ? -40 : 90);

/**
 * 소방관이 걷는 길 (x · z): 소방차 옆 인도에서 내려 → 대문(교문)을 지나 → 방의 트인 앞까지. 마지막 점에서 불 쪽으로 뿌린다.
 * 울타리 · 담의 트인 곳(집 x -410~-230, 학교 x 566~674)으로만 지난다.
 */
export const CREW_PATH: Record<SiteId, [number, number][]> = {
  house: [[engineStop("house") + 110, 506], [-320, 478], [-320, 70], [SITES.house.x - 25, 38]],
  school: [[engineStop("school") + 110, 506], [620, 478], [620, 380], [SITES.school.x - 20, 70], [SITES.school.x - 58, 38]],
};

/** 소방관 한 명: 소방차에 타고 있다가(ride) 불이 타고 있으면 내려서 가고(go) · 뿌리고(spray) · 돌아온다(back) */
export type Crew = {
  mode: "ride" | "go" | "spray" | "back";
  /** 내린 건물 (그 건물의 길로 오간다) */
  site: SiteId;
  x: number; z: number; rot: number;
  /** 지금 걷는 빠르기 (걸음 그리기) */
  speed: number;
  /** 길(CREW_PATH)에서 마지막으로 닿은 점의 차례 */
  k: number;
  /** 다 끄고 서 있던 초 · 다음에 뿌리기까지 남은 초 */
  held: number; shot: number;
};

/** 지금 출력 (시뮬레이션에서 읽은 것만) */
export type Out = {
  buzz: boolean;
  led: number;
  ledColor: string;
  rgb: [number, number, number];
  /** 비상문이 열린 정도 0~1 */
  door: number;
  pump: boolean;
  fan: boolean;
  oled: string;
};

/** 매 화면 바뀌는 값 (장면의 조각들이 함께 본다) */
export type FireState = {
  site: SiteId;
  /** 지금 돌고 있다 (멈췄거나 실제 보드의 값이 끊기면 false — 그동안 불 · 알림 시간 · 대피 · 소방차는 그 자리에 선다) */
  live: boolean;
  /** 새 판이 시작될 때마다 1 오른다 (사람들이 제자리로 돌아간다) */
  epoch: number;
  /** 불 크기 0~1 */
  fire: number;
  burning: boolean;
  /** 불이 붙고 지난 초 */
  age: number;
  /** 손으로 끄는 중 (소화기) */
  exting: boolean;
  /** 물이 쌓인 정도 (스프링클러가 도는 동안 오른다) */
  wet: number;
  alarm: boolean;
  /** 경보가 이어서 켜져 있던 초 */
  alarmT: number;
  /** 이번 불이 붙고 알림이 켜지기까지 걸린 초 (아직이면 -1) */
  alarmDelay: number;
  /** 이번 불이 타는 동안 알림이 (먼저 켜져 있던 것까지) 켜져 있던 초 · 사람들이 알아챌 만큼 울렸는지 */
  warned: number; hadAlarm: boolean;
  /** 불이 붙을 때 이미 경보가 켜져 있었다 (그 경보는 세지 않는다) */
  stale: boolean;
  /** 이번 불을 알리는 경보가 울렸다 (불이 붙은 뒤에 켜진 경보). 이 경보를 들은 사람만 「이번 불로 대피했다」 로 센다 */
  heard: boolean;
  /** 이번 불을 알리는 경보가 울린 초를 모두 더한 것 (띄엄띄엄 삑삑 울리는 경보도 쌓이면 사람들이 알아챈다) */
  rang: number;
  tooLate: boolean;
  falseT: number;
  /** 불도 경보도 없이 지난 초 */
  clearT: number;
  out: number;
  /** 불이 붙은 횟수 = 지금(마지막) 불의 번호. 새 판마다 0 부터 */
  ignitions: number;
  /** 방 안 연기 0~1.3 */
  smoke: number;
  /** 이번 불의 경보를 듣고 모이는 곳에 닿은 사람 수 (지난 불 · 거짓 경보로 나와 있던 사람은 세지 않는다) */
  evacuated: number;
  /** 지금 모이는 곳에 있는 사람 수 (까닭과 상관없이) */
  gathered: number;
  people: number;
  engine: "away" | "coming" | "here" | "leaving";
  /** 소방차의 자리 x · 가서 설 자리 x */
  engineX: number; engineTo: number;
  crew: Crew;
  /** 제자리를 떠나 있는 사람 수 (두 건물 모두: 나가는 중 · 모이는 곳 · 돌아오는 중) */
  astir: number;
  /** 소화기를 방금 뿌렸다 (가루 효과가 가져간다) */
  puff: number;
  /** 가루가 나오는 곳 (방 기준 자리): 벽의 소화기, 또는 소방관의 손 */
  puffAt: V3;
  o: Out;
  /** 장면의 조각들이 매 화면 하는 일 (장면이 한꺼번에 부른다) */
  steps: Set<(dt: number) => void>;
};

export const newState = (): FireState => ({
  site: "house", live: false, epoch: 0, fire: 0, burning: false, age: 0, exting: false, wet: 0,
  alarm: false, alarmT: 0, alarmDelay: -1, warned: 0, hadAlarm: false, stale: false, heard: false, rang: 0, tooLate: false, falseT: 0, clearT: 0,
  out: 0, ignitions: 0, smoke: 0, evacuated: 0, gathered: 0, people: 0, engine: "away", engineX: -ENGINE_FAR, engineTo: 0,
  crew: { mode: "ride", site: "house", x: 0, z: 0, rot: 0, speed: 0, k: 0, held: 0, shot: 0 }, astir: 0,
  puff: 0, puffAt: [EXTING[0] + 14, 62, EXTING[2] - 6], steps: new Set(),
  o: { buzz: false, led: 0, ledColor: "#e03131", rgb: [0, 0, 0], door: 0, pump: false, fan: false, oled: "" },
});

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/**
 * 장면의 시계에 맞춰 매 화면 부른다. useFrame 대신 이것을 쓰면 장면 · 사람 · 효과가 같은 시간으로 움직인다
 * (개발 서버의 빨리 감기도 함께 따라간다).
 */
export function useStep(st: FireState, fn: (dt: number) => void) {
  const live = useRef(fn);
  live.current = fn;
  useEffect(() => {
    const f = (dt: number) => live.current(dt);
    st.steps.add(f);
    return () => { st.steps.delete(f); };
  }, [st]);
}
