import type { NumExample } from "./numbers";

/*
 * 「숫자로 가르치기」 가 배운 예시 (챕터마다). 단계를 넘겨도, 새로 고쳐도 남도록 이 기기 localStorage 에 둔다.
 * 예시 하나는 이름 + 숫자 몇 개뿐이다 (소리 · 센서 기록 전체는 두지 않는다). 막히면 이 화면 동안만 기억한다.
 */

const KEY = "esp32-blocklab:teach:v1";
/** 이름마다 기억할 예시 수 (오래된 것부터 지운다) */
export const MAX_PER_LABEL = 15;

type Saved = Record<string, NumExample[]>;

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
          (e): e is NumExample => !!e && typeof e.label === "string" && Array.isArray(e.v) && e.v.length > 0 && e.v.every((n: unknown) => typeof n === "number" && Number.isFinite(n)),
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

/** 이 챕터의 예시 (size 를 주면 숫자 개수가 같은 것만 — 다른 꼴의 옛 예시가 섞이지 않게) */
export function teachExamples(chapterId: string, size?: number): NumExample[] {
  const list = load()[chapterId] ?? [];
  return size === undefined ? list : list.filter((e) => e.v.length === size);
}

export function addTeachExample(chapterId: string, label: string, v: number[]): void {
  const all = load();
  const list = [...(all[chapterId] ?? []), { label, v: [...v] }];
  const same = list.filter((e) => e.label === label);
  if (same.length > MAX_PER_LABEL) list.splice(list.indexOf(same[0]), 1);
  all[chapterId] = list;
  save();
}

/**
 * 마지막으로 가르친 예시 하나 지우기 (잘못 가르쳤을 때). labels 가 있으면 그 이름 가운데 마지막 것만
 * — 한 챕터의 단계마다 이름 목록이 달라, 이 단계에 안 보이는 예시를 지우지 않게. size 를 주면 숫자 개수가 같은 것만.
 */
export function undoTeachExample(chapterId: string, labels?: readonly string[], size?: number): void {
  const all = load();
  const list = all[chapterId] ?? [];
  for (let i = list.length - 1; i >= 0; i--) {
    const e = list[i];
    if (labels && !labels.includes(e.label)) continue;
    if (size !== undefined && e.v.length !== size) continue;
    all[chapterId] = [...list.slice(0, i), ...list.slice(i + 1)];
    save();
    return;
  }
}

/** labels 가 있으면 그 이름만, 없으면 이 챕터 전부 지운다 */
export function clearTeachExamples(chapterId: string, labels?: readonly string[]): void {
  const all = load();
  all[chapterId] = labels ? (all[chapterId] ?? []).filter((e) => !labels.includes(e.label)) : [];
  save();
}

export function subscribeTeach(cb: () => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

/** 시험: 기억을 비운다 */
export function resetTeachMemory(): void {
  memory = null;
}
