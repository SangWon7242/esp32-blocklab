import { AI_CARD_LABELS, isAiCardId, type AiCardId } from "@/aicard/cards";
import { FEATURE_SIZE, type Example } from "./classifier";

/*
 * 「AI 눈」이 배운 예시 (챕터마다). 단계를 넘겨도, 새로 고쳐도 남도록 이 기기 localStorage 에 둔다.
 * 사진은 두지 않는다 — 예시 하나는 카드 이름 + 숫자 56개다. localStorage 가 막히면 이 화면 동안만 기억한다.
 */

const KEY = "esp32-blocklab:vision:v1";
/** 카드마다 기억할 예시 수 (오래된 것부터 지운다) */
export const MAX_PER_CARD = 12;

/** 카드 칩 색 (화면) — 인쇄 카드와 같은 색 */
export const CARD_SWATCH: Record<AiCardId, string> = {
  red: "#e03131",
  yellow: "#fab005",
  green: "#2f9e44",
  blue: "#1c7ed6",
  purple: "#7048e8",
  none: "#adb5bd",
};

export const cardLabel = (id: string) => (isAiCardId(id) ? AI_CARD_LABELS[id] : id);

type Saved = Record<string, Example[]>;

let memory: Saved | null = null;
const listeners = new Set<() => void>();

function load(): Saved {
  if (memory) return memory;
  memory = {};
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    const data = raw ? (JSON.parse(raw) as unknown) : null;
    if (data && typeof data === "object") {
      for (const [chapter, list] of Object.entries(data as Record<string, unknown>)) {
        if (!Array.isArray(list)) continue;
        memory[chapter] = list.filter(
          (e): e is Example => !!e && typeof e.label === "string" && Array.isArray(e.f) && e.f.length === FEATURE_SIZE && e.f.every((n: unknown) => typeof n === "number"),
        );
      }
    }
  } catch {
    /* 막힌 저장소 · 깨진 값: 빈 채로 */
  }
  return memory;
}

function save(): void {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(memory ?? {}));
  } catch {
    /* 이 화면 동안만 기억 */
  }
  for (const cb of [...listeners]) cb();
}

export function examplesOf(chapterId: string): Example[] {
  return load()[chapterId] ?? [];
}

export function countOf(chapterId: string, label: string): number {
  return examplesOf(chapterId).filter((e) => e.label === label).length;
}

export function addExample(chapterId: string, label: string, f: number[]): void {
  const all = load();
  const list = [...(all[chapterId] ?? []), { label, f }];
  // 카드마다 최근 MAX_PER_CARD 개만
  const same = list.filter((e) => e.label === label);
  if (same.length > MAX_PER_CARD) list.splice(list.indexOf(same[0]), 1);
  all[chapterId] = list;
  save();
}

/** labels 가 있으면 그 카드만, 없으면 이 챕터 전부 지운다 */
export function clearExamples(chapterId: string, labels?: readonly string[]): void {
  const all = load();
  all[chapterId] = labels ? (all[chapterId] ?? []).filter((e) => !labels.includes(e.label)) : [];
  save();
}

export function subscribeExamples(cb: () => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

/** 시험: 기억을 비운다 */
export function resetVisionMemory(): void {
  memory = null;
}
