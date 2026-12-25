#!/usr/bin/env node
/*
 * 화면 속 보드(src/pysim)가 쓰는 정적 파일을 public/blocklab/micropython/ 에 둔다 (node scripts/pysim-assets.mjs).
 *   micropython.mjs · micropython.wasm — npm 패키지 @micropython/micropython-webassembly-pyscript (MIT) 에서 그대로 복사
 *   pysim-worker.js                    — src/pysim/worker.ts 를 한 파일로 묶은 것 (가짜 machine · time … 파이썬 글 포함)
 *   LICENSE.txt                        — 인터프리터의 MIT 라이선스 글
 * 워커를 정적 파일로 두는 까닭: 라이브러리(dist-lib)를 쓰는 허브의 번들러(Turbopack)가 워커를 다시 묶지 않아도 되게.
 * 체험판은 public/ 에서, 허브는 build-lib.mjs 가 복사한 dist-lib/micropython/ 을 /blocklab/micropython/ 으로 서빙한다.
 *
 * src/pysim 의 워커 쪽 파일(worker.ts · runtime.ts · protocol.ts · py/*.py)을 고치면 이 스크립트를 다시 돌린다.
 * 묶은 파일 첫 줄에 원본의 지문(src:…)을 적어 두고, 시험(src/pysim/assets.test.ts)이 지문이 맞는지 본다.
 *   --check  파일을 쓰지 않고 지금 것이 최신인지만 본다 (아니면 실패)
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "src/pysim");
const out = path.join(root, "public/blocklab/micropython");
const pkgDir = path.join(root, "node_modules/@micropython/micropython-webassembly-pyscript");
const COPIES = ["micropython.mjs", "micropython.wasm"];
/** 인터프리터의 라이선스 (github.com/micropython/micropython 의 LICENSE). 파일과 함께 둔다 */
const LICENSE_FILE = "LICENSE.txt";
const LICENSE = `MicroPython WebAssembly port (micropython.mjs, micropython.wasm)
npm: @micropython/micropython-webassembly-pyscript
https://github.com/micropython/micropython

The MIT License (MIT)

Copyright (c) 2013-2026 Damien P. George

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
`;
export const WORKER_FILE = "pysim-worker.js";

/** 워커에 묶이는 원본 파일들 (이 스크립트도 — 묶는 법이 바뀌면 다시 묶어야 한다) */
export function workerSources() {
  const py = readdirSync(path.join(src, "py")).filter((f) => f.endsWith(".py")).sort().map((f) => path.join(src, "py", f));
  return [path.join(src, "worker.ts"), path.join(src, "runtime.ts"), path.join(src, "protocol.ts"), ...py, fileURLToPath(import.meta.url)];
}

/** 원본의 지문: 파일 이름과 내용 + 인터프리터 판 */
export function sourceHash() {
  const h = createHash("sha256");
  h.update(JSON.parse(readFileSync(path.join(pkgDir, "package.json"), "utf8")).version);
  for (const file of workerSources()) h.update(path.relative(root, file)).update("\0").update(readFileSync(file)).update("\0");
  return h.digest("hex").slice(0, 16);
}

/** 지금 놓인 파일이 최신인가: 없는 파일 · 다른 인터프리터 · 옛 워커를 알려 준다 */
export function staleAssets() {
  const problems = [];
  for (const name of COPIES) {
    const to = path.join(out, name);
    if (!existsSync(to)) problems.push(`${name} 이 없어요`);
    else if (!readFileSync(to).equals(readFileSync(path.join(pkgDir, name)))) problems.push(`${name} 이 설치된 패키지와 달라요`);
  }
  if (!existsSync(path.join(out, LICENSE_FILE))) problems.push(`${LICENSE_FILE} 이 없어요`);
  const worker = path.join(out, WORKER_FILE);
  if (!existsSync(worker)) problems.push(`${WORKER_FILE} 이 없어요`);
  else if (!readFileSync(worker, "utf8").startsWith(header())) problems.push(`${WORKER_FILE} 이 src/pysim 보다 옛것이에요`);
  return problems;
}

function header() {
  return `/* pysim-worker: src/pysim/worker.ts 를 묶은 것 (scripts/pysim-assets.mjs). 손으로 고치지 않는다. src:${sourceHash()} */\n`;
}

async function bundleWorker() {
  const { build } = await import("vite");
  const result = await build({
    configFile: false,
    root,
    logLevel: "warn",
    resolve: { alias: { "@": path.join(root, "src") } },
    publicDir: false,
    build: {
      write: false,
      minify: false,
      target: "es2022",
      lib: { entry: path.join(src, "worker.ts"), formats: ["es"], fileName: () => WORKER_FILE },
      rolldownOptions: { external: [/^node:/] },
    },
  });
  const chunks = (Array.isArray(result) ? result : [result]).flatMap((r) => r.output).filter((o) => o.type === "chunk");
  if (chunks.length !== 1) throw new Error(`워커는 한 파일이어야 해요 (지금 ${chunks.length}개)`);
  return header() + chunks[0].code;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--check")) {
    const problems = staleAssets();
    if (problems.length) {
      console.error(`public/blocklab/micropython/ 이 최신이 아니에요:\n  ${problems.join("\n  ")}\nnode scripts/pysim-assets.mjs 를 돌려 주세요.`);
      process.exit(1);
    }
    console.log("public/blocklab/micropython/ 최신");
  } else {
    mkdirSync(out, { recursive: true });
    for (const name of COPIES) writeFileSync(path.join(out, name), readFileSync(path.join(pkgDir, name)));
    writeFileSync(path.join(out, WORKER_FILE), await bundleWorker());
    writeFileSync(path.join(out, LICENSE_FILE), LICENSE);
    for (const name of [...COPIES, WORKER_FILE]) console.log(`  ${name.padEnd(20)} ${(readFileSync(path.join(out, name)).length / 1024).toFixed(1).padStart(8)} kB`);
  }
}
