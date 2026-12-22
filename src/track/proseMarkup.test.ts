import { describe, expect, it } from "vitest";
import { parseGuide, type Inline } from "@/app/track/guideMarkdown";
import { loadChapters } from "./content";

/** 챕터 글 가운데 화면이 꾸밈(굵게·코드)을 읽어 주는 글을 모두 모은다. 파이썬 코드와 정규식은 뺀다 */
const SKIP_KEYS = new Set(["code", "blocks", "rules", "answerCode", "targetCode", "lineExplain", "files", "id", "image"]);

function proseOf(value: unknown, path: string, out: [string, string][] = []): [string, string][] {
  if (typeof value === "string") out.push([path, value]);
  else if (Array.isArray(value)) value.forEach((item, i) => proseOf(item, `${path}[${i}]`, out));
  else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) if (!SKIP_KEYS.has(key)) proseOf(item, `${path}.${key}`, out);
  }
  return out;
}

const inlinesOf = (text: string): Inline[] => parseGuide(text).flatMap((b) => (b.kind === "p" ? b.inlines : b.items.flat()));

describe("챕터 글의 꾸밈 표시", () => {
  // 앞뒤로 칸을 띄운 ** 는 파이썬 거듭제곱(2 ** 3)이라 세지 않는다
  it("굵게 표시(**)가 화면에 글자 그대로 남지 않는다 — 굵게 안에 `코드` 를 넣으면 남는다", () => {
    const left = loadChapters().flatMap((chapter) =>
      chapter.parts.flatMap((part) => part.steps).flatMap((step) =>
        proseOf(step, `${chapter.id}/${step.id}`)
          .filter(([, text]) => inlinesOf(text).some((inline) => inline.kind === "text" && /\*\*(?! )/.test(inline.text)))
          .map(([path, text]) => `${path}: ${text.split("\n").find((line) => line.includes("**"))}`)));
    expect(left).toEqual([]);
  });
});
