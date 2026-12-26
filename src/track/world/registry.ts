import { lessons, isLesson, type LessonId } from "./lessons";
import { parseProjectId } from "../projects/recipe";

/*
 * 월드 등록부: 챕터 → 어느 월드에서 체험하는지.
 *   전용 월드가 있으면 그 id, 없으면 null (그때는 기존 현장 모형 · 회로 보기를 월드 틀 안에서 연다).
 * 장면 파일은 src/app/world/worlds/ 에 있고, 여기에는 이름만 둔다 (서버에서도 읽을 수 있게 React 를 모른다).
 * 새 월드를 더할 때: ① worlds/ 에 장면 ② worlds/index.ts 에 불러오기 ③ 여기에 챕터 연결.
 */

export type WorldId = LessonId | "lighthouse" | "store-door" | "classroom-blind" | "parking-gate" | "fire-alarm";

const BY_CHAPTER: Record<string, WorldId> = {
  "01": "lighthouse",
  "10": "store-door",
  // 재난 알리미: 불꽃 + 온도로 불을 알아채 부저를 울리는 부분이 화재 경보 이야기 그대로다 (기울기 · 출석 버튼 · 폰 앱은 이 월드에 그려지지 않는다)
  "38": "fire-alarm",
  "49": "classroom-blind",
};

/** 주차 차단기와 이야기가 맞는 입력: 차(또는 사람)를 알아채는 부품 */
const GATE_INPUTS = ["ultrasonic", "obstacle", "rfid", "button", "touch"];

/** 그 챕터와 관련 있는 전용 월드 (관련 있는 장면이 없으면 null) */
export function worldFor(chapterId: string | null | undefined): WorldId | null {
  if (!chapterId) return null;
  const n = /^(\d+)-/.exec(chapterId)?.[1];
  if (isLesson(chapterId)) return chapterId;
  if (n) return BY_CHAPTER[n] ?? null;
  const r = parseProjectId(chapterId);
  if (!r) return null;
  const ins = new Set(r.inputs.map((m) => m.id as string)), outs = new Set(r.outputs.map((m) => m.id as string));
  // 자율 프로젝트: 부품 조합의 이야기가 장면과 맞을 때만 잇는다. 맞는 장면이 없으면 null (그 프로젝트의 현장 모형을 연다)
  //   불꽃 센서            → 불을 알아채 알리는 이야기 = 화재 경보
  //   빛 센서 + 서보        → 밝기에 따라 가리개를 움직이는 이야기 = 교실 블라인드
  //   (초음파 · 장애물 · 카드 · 버튼 · 터치) + 서보 → 차를 알아채거나 사람이 눌러 막대를 올리는 이야기 = 주차 차단기
  //   그 밖의 서보 조합 (흙 · 물 · 온습도 · 소리 …) 은 차단기와 관련이 없어 잇지 않는다
  if (ins.has("flame")) return "fire-alarm";
  if (outs.has("servo")) {
    if (ins.has("light")) return "classroom-blind";
    if (GATE_INPUTS.some((id) => ins.has(id))) return "parking-gate";
  }
  return null;
}

/**
 * 현장 모형(그 수업의 장치를 실제 장소에 작게 놓은 모형)이 있는 챕터 번호.
 * src/app/track/wiring3d/diorama/index.tsx 의 SPECS 와 같아야 한다 (registry.test.ts 가 지킨다) —
 * 그 파일은 3D 조각을 통째로 끌어오므로, 단추를 그릴 때는 이 가벼운 목록을 본다.
 */
export const SITE_CHAPTERS: ReadonlySet<string> = new Set([
  "08", "09", "10", "31", "32", "33", "34", "35", "36", "37", "38", "39", "40", "41", "42", "43", "44", "45", "46", "47", "48", "49",
  "50", "51", "52", "53", "54", "55", "56", "57", "58", "61",
]);

/**
 * 그 수업에서 크게 열어 볼 수 있는 것.
 *   world — 전용 월드 (게임처럼 돌아가는 실제 장소 · 미션)
 *   site  — 현장 모형 (전용 월드는 없지만 그 수업의 장치를 실제 장소에 놓은 모형이 있다. 자율 프로젝트는 모두 있다)
 *   null  — 회로뿐 (열어도 브레드보드만 보인다 → 단추를 내지 않는다. 회로 3D 는 배선 그림의 「크게 보기」 에 있다)
 */
export type WorldKind = "world" | "site" | null;
export function worldKind(chapterId: string | null | undefined): WorldKind {
  if (!chapterId) return null;
  if (worldFor(chapterId)) return "world";
  const n = /^(\d+)-/.exec(chapterId)?.[1];
  if (n) return SITE_CHAPTERS.has(n) ? "site" : null;
  return parseProjectId(chapterId) ? "site" : null;
}

/** 전용 월드가 있는 챕터 번호들 (지원 현황표 · 시험) */
export const WORLD_CHAPTERS: Readonly<Record<string, WorldId>> = {
  ...BY_CHAPTER,
  ...Object.fromEntries(Object.keys(lessons).filter(isLesson).map(id => [id.slice(0, 2), id])),
};
