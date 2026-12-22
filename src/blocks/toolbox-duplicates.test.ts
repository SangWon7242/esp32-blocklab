import { describe, expect, it } from "vitest";
import { physicalToolbox, toolbox } from "./toolbox";

/*
 * 같은 블록이 두 카테고리에 겹쳐 나오지 않는다. 아이들은 겹친 블록을 서로 다른 블록으로 읽는다.
 * 아래만 예외: 그 장치의 이름·카드가 미리 끼워져 있어, 빼면 그 칸만으로는 장치를 움직일 수 없는 것.
 */
const PRESET_FOR_THIS_CATEGORY: Record<string, string[]> = {
  // 능동 부저(buzzer 켜기)·릴레이(relay 켜기)는 준비 블록만 있고 켜기 블록이 따로 없다
  esp_pin_write: ["LED", "소리", "모터"],
  // 카드 이름이 끼워진 같은가 (피지컬 AI 트랙에만)
  logic_compare: ["AI 눈", "판단"],
};

type Item = { kind: string; type?: string; fields?: { NAME?: string } };
type Category = { name: string; contents?: Item[] };

function categoriesByBlock(box: unknown): Map<string, Set<string>> {
  const found = new Map<string, Set<string>>();
  for (const category of (box as { contents: Category[] }).contents) {
    for (const item of category.contents ?? []) {
      if (item.kind !== "block" || !item.type) continue;
      // 함수 정의 블록은 함수 이름(set_color · get_distance …)까지 같아야 같은 블록이다
      const key = item.type.startsWith("procedures_def") ? `${item.type}:${item.fields?.NAME}` : item.type;
      found.set(key, (found.get(key) ?? new Set()).add(category.name));
    }
  }
  return found;
}

describe("도구상자: 블록마다 칸 하나", () => {
  it.each([["기본", toolbox], ["피지컬 AI", physicalToolbox]])("%s 도구상자에 겹치는 블록이 없다", (_name, box) => {
    const repeated = [...categoriesByBlock(box)]
      .filter(([type, categories]) => categories.size > 1 && [...categories].some((c) => !PRESET_FOR_THIS_CATEGORY[type]?.includes(c)))
      .map(([type, categories]) => `${type}: ${[...categories].join(" · ")}`);
    expect(repeated).toEqual([]);
  });
});
