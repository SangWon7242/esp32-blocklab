/**
 * 챕터 그림 이름 목록: content/chapters/<id>/images/*.svg 가 있는지만 안다(원문 없이, scripts/vite-exists.ts).
 * 서버 입구(core)의 loadChapters 도 쓰므로 여기에는 동적 import 를 두지 않는다. 원문은 ./images 의 loadChapterImage.
 */
const names = import.meta.glob<boolean>("/content/chapters/*/images/*.svg", { query: "?exists", import: "default", eager: true });

/** "images/x.svg" 꼴인지 (schema 의 ImageRef 와 같은 모양) */
const REF = /^images\/[\w.-]+\.svg$/;

/** 그 그림의 묶음 경로("/content/chapters/<id>/images/x.svg"). 모르는 이름이거나 모양이 틀리면 undefined */
export function chapterImagePath(chapterId: string, ref: string | null | undefined): string | undefined {
  if (!ref || !REF.test(ref) || !/^[\w-]+$/.test(chapterId)) return undefined;
  const path = `/content/chapters/${chapterId}/${ref}`;
  return Object.hasOwn(names, path) ? path : undefined;
}

/** 챕터 폴더에 그 그림이 있는지 (원문을 받지 않고 바로) */
export function hasChapterImage(chapterId: string, ref: string | null | undefined): boolean {
  return chapterImagePath(chapterId, ref) !== undefined;
}

/** 챕터 폴더에 있는 그림 이름들 ("images/x.svg") */
export function chapterImageRefs(chapterId: string): string[] {
  const prefix = `/content/chapters/${chapterId}/`;
  return Object.keys(names).filter((p) => p.startsWith(prefix)).map((p) => p.slice(prefix.length));
}
