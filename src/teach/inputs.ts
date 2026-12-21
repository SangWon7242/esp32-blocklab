import type { NumFeature } from "./numbers";
import { SOUND_FEATURES } from "./sound";

/*
 * 「숫자로 가르치기」 가 받는 숫자 (step 의 teach.input).
 *   sensor: 보드 센서 — 보드 코드의 send_data() 가 찍는 print("data", numbers) 한 줄 (numbers = [온도, 습도, 빛 센서 값])
 *   sound:  노트북 마이크 — 소리 크기 + 높낮이 네 칸 (src/teach/sound.ts)
 */

export const SENSOR_FEATURES: readonly NumFeature[] = [
  { name: "온도", unit: "°C", min: 0, max: 40 },
  { name: "습도", unit: "%", min: 0, max: 100 },
  // 조도 센서 모듈 AO: 어두울수록 커진다 (14장)
  { name: "빛 센서", min: 0, max: 4095 },
];

/** 밀대(가짜 센서)로 시작할 때의 값 — 보통 교실 */
export const SENSOR_START = [24, 45, 1200] as const;

export const TEACH_FEATURES = { sensor: SENSOR_FEATURES, sound: SOUND_FEATURES } as const;

/** 이름 칩 색 (차례대로) — 화면 · 점 그래프 */
export const LABEL_COLORS = ["#2f9e44", "#e03131", "#7048e8", "#1c7ed6", "#e8590c"] as const;
export const labelColor = (labels: readonly string[], label: string | null | undefined) => {
  const i = label ? labels.indexOf(label) : -1;
  return i >= 0 ? LABEL_COLORS[i % LABEL_COLORS.length] : "#adb5bd";
};
