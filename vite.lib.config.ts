import { readFileSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { esmExternalRequirePlugin } from "rolldown/plugins";
import { blocklabScope } from "./scripts/postcss-blocklab-scope.ts";
import { blocklyMedia, blocklyNoAmd } from "./scripts/vite-blockly.ts";
import { existsQuery } from "./scripts/vite-exists.ts";

/*
 * 라이브러리 빌드 (npm run build:lib → dist-lib/). 허브(dlab-learning-hub)가 vendor/blocklab/ 으로 복사해 쓴다.
 *   - ESM 입구 둘(index.js·core.js) + 조각(chunks/*.js). core.js 는 React·DOM·Blockly·CodeMirror·CSS 없는 서버 입구(lib-v1.0.2). react·react-dom 은 호스트 것을 쓴다 (external)
 *   - CSS 는 style.css 하나로 (cssCodeSplit:false), 모든 선택자가 `.blocklab` 아래 (scripts/postcss-blocklab-scope.ts)
 *   - Blockly·CodeMirror 는 따로 조각으로 (크고 거의 안 바뀜). 화면 컴포넌트는 lazy 라서 index.js 를 Node 에서 import 해도 DOM 을 건드리지 않는다
 *   - Blockly UMD 의 AMD 갈래를 끈다(blocklyNoAmd — 허브 Turbopack 이 define([...]) 의존을 풀다 멈춤). dist-lib 에 define.amd 가 없어야 한다
 *   - Blockly media(효과음·sprites.svg 등)를 dist-lib/media/ 로 낸다(blocklyMedia). 호스트가 /blocklab/media/ 로 서빙한다
 *   - 3D 배선(@react-three/fiber)이 싣는 CommonJS 조각(react-reconciler · use-sync-external-store)의 require("react") 를
 *     ESM import 로 바꾼다(esmExternalRequirePlugin, lib-v1.2.1). 그대로 두면 __require("react") 가 남아 허브 Turbopack 이
 *     "dynamic usage of require is not supported" 로 3D 화면을 멈춘다
 *   - @mediapipe/tasks-vision(몸 인식 AI 눈)도 바깥(호스트 것, 같은 판 1.2.3). 묶으면 그 안의 import(변수) 를 허브 Turbopack 이
 *     "Module not found: Can't resolve <dynamic>" 로 멈춘다 (lib-v1.15.1)
 *   - 선언 파일(index.d.ts)·package.json 은 scripts/build-lib.mjs 가 뒤에 만든다
 */
const REACT = [/^react(\/|$)/, /^react-dom(\/|$)/];
const EXTERNAL = [...REACT, /^@mediapipe\/tasks-vision$/];
const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

export default defineConfig({
  plugins: [existsQuery(), blocklyNoAmd(), react(), tailwindcss(), blocklyMedia({ dir: "media" })],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "./src") } },
  css: { postcss: { plugins: [blocklabScope()] } },
  // public/ (favicon, 보드 라이브러리)은 체험판 것. 보드 라이브러리는 build-lib.mjs 가 lib/ 로 따로 복사한다
  publicDir: false,
  define: { __LIB_VERSION__: JSON.stringify(pkg.version) },
  build: {
    outDir: "dist-lib",
    emptyOutDir: true,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 3000,
    // 입구 셋: index(화면+순수) · core(서버용 순수, lib-v1.0.2) · phone(로그인 없는 폰 화면만, lib-v1.43.0 — 수업 콘텐츠가 실리지 않는다). 둘이 함께 쓰는 모듈(콘텐츠·판정·파서)은 같은 chunks/ 조각을 공유한다
    lib: {
      entry: { index: path.resolve(import.meta.dirname, "src/lib/index.ts"), core: path.resolve(import.meta.dirname, "src/lib/core.ts"), phone: path.resolve(import.meta.dirname, "src/lib/phone.ts") },
      formats: ["es"],
      fileName: (_format, name) => `${name}.js`,
      cssFileName: "style",
    },
    rolldownOptions: {
      // react · react-dom · @mediapipe/tasks-vision 은 바깥(호스트 것). external 은 아래 플러그인이 정한다(require 도 import 로 바꾸며)
      plugins: [esmExternalRequirePlugin({ external: EXTERNAL })],
      output: {
        chunkFileNames: "chunks/[name]-[hash].js",
        codeSplitting: {
          groups: [
            // 콘텐츠(YAML·코드, 약 3MB)는 이름을 붙여 둔다 — 순수 API(loadChapters)가 쓰므로 index.js 가 바로 import 한다.
            // 그림 원문(SVG, 약 21MB)은 넣지 않는다: 그림마다 따로 떼어(지연 import) 두어야 허브 빌드가 한 큰 조각에 묶이지 않는다
            // (한 덩어리 30MB 일 때 Vercel 빌드 25분 → 떼어 내면 2분 안쪽, src/track/images.ts)
            { name: "content", test: /[\\/]content[\\/]chapters[\\/][^?]*\.(ya?ml|py)(\?|$)/ },
            { name: "blockly", test: /node_modules[\\/](blockly|@blockly)[\\/]/ },
            // 파서(@lezer)는 순수 API(codeToBlocks·judge)가 쓰므로 편집기(@codemirror)와 떼어 둔다 — 서버 import 에 @codemirror/view 가 안 실리게
            { name: "lezer", test: /node_modules[\\/]@lezer[\\/]/ },
            { name: "codemirror", test: /node_modules[\\/](codemirror|@codemirror)[\\/]/ },
          ],
        },
      },
    },
  },
});
