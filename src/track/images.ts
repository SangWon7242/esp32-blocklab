/**
 * 챕터 그림: content/chapters/<id>/images/*.svg 를 그림마다 따로 떼어(지연 import) 묶는다.
 * 콘텐츠는 그림을 "images/<이름>.svg" 로 가리킨다 (챕터 폴더 기준). 화면은 원문을 인라인 SVG 로 그린다.
 *
 * 그림 원문(약 21MB)을 한 덩어리로 묶으면 허브 빌드(Turbopack)가 그 큰 조각을 오래 붙잡고(Vercel 2코어에서 25분)
 * 학생 브라우저도 30MB 를 한꺼번에 받았다. 그래서 이름 목록만 바로 알고, 원문은 그릴 때 그 그림 하나만 받는다.
 * - 있는지 · 이름 목록: hasChapterImage · chapterImageRefs (바로, ./imageRefs — 서버 입구도 이것만 쓴다)
 * - 원문: loadChapterImage (Promise) — 한 번 받은 원문은 chapterImage 로 바로 꺼낸다
 */
import { chapterImagePath as pathOf } from "./imageRefs";

export { chapterImageRefs, hasChapterImage } from "./imageRefs";

const loaders = import.meta.glob<string>("/content/chapters/*/images/*.svg", { query: "?raw", import: "default" });
const loaded = new Map<string, string>();

/** 이미 받아 둔 그림 원문. 아직 안 받았거나 모르는 그림이면 undefined (받으려면 loadChapterImage) */
export function chapterImage(chapterId: string, ref: string | null | undefined): string | undefined {
  const path = pathOf(chapterId, ref);
  return path ? loaded.get(path) : undefined;
}

/** 그림 원문을 받는다(한 번 받으면 담아 둔다). 모르는 그림이면 undefined */
export async function loadChapterImage(chapterId: string, ref: string | null | undefined): Promise<string | undefined> {
  const path = pathOf(chapterId, ref);
  if (!path) return undefined;
  const hit = loaded.get(path);
  if (hit !== undefined) return hit;
  const svg = await loaders[path]();
  loaded.set(path, svg);
  return svg;
}

/** 모든 그림 원문 (경로 → 원문). 테스트용 */
export async function loadAllChapterImages(): Promise<Readonly<Record<string, string>>> {
  const entries = await Promise.all(Object.entries(loaders).map(async ([path, load]) => [path, await load()] as const));
  return Object.fromEntries(entries);
}

/** 인라인에 넣으면 안 되는 것: script 요소, on* 처리기 속성, javascript: 주소 */
const SCRIPT = /<script\b[\s\S]*?(?:<\/script\s*>|\/>)/gi;
const HANDLER = /\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const JS_URL = /\s+(?:xlink:)?href\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi;

/** 우리 파일만 쓰지만 방어로 한 번 더 거른다. XML 선언·DOCTYPE 도 인라인에선 뺀다 */
export function sanitizeSvg(svg: string): string {
  return svg
    .replace(/<\?xml[\s\S]*?\?>/gi, "")
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
    .replace(SCRIPT, "")
    .replace(HANDLER, "")
    .replace(JS_URL, "")
    .trim();
}

/** 그림에 위험한 것이 있으면 그 이유 (없으면 null) — 콘텐츠 검사용 */
export function unsafeSvgReason(svg: string): string | null {
  if (/<script\b/i.test(svg)) return "<script> 가 있습니다";
  if (/\son[a-z]+\s*=/i.test(svg)) return "on* 처리기 속성이 있습니다";
  if (/javascript:/i.test(svg)) return "javascript: 주소가 있습니다";
  if (!/<svg\b/i.test(svg)) return "<svg> 요소가 없습니다";
  return null;
}
