import type { Plugin } from "vite";

/**
 * `?exists` 를 붙여 부른 파일은 내용 없이 `export default true` 한 줄이 된다.
 * 그림 이름 목록만 바로 알고 싶을 때 쓴다(src/track/imageRefs.ts) — 원문을 묶지도, 동적 import 를 남기지도 않는다
 * (서버 입구 core.js 에는 동적 import 가 없어야 한다, scripts/lib-smoke.mjs).
 */
export function existsQuery(): Plugin {
  return {
    name: "blocklab-exists-query",
    enforce: "pre",
    load(id) {
      return /\?exists$/.test(id) ? "export default true;" : undefined;
    },
  };
}
