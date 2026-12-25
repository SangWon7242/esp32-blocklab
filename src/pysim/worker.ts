import type { FromWorker, ToWorker } from "./protocol";
import { createRuntime, type LoadMicroPython } from "./runtime";

/*
 * 워커 입구. 이 파일은 scripts/pysim-assets.mjs 가 public/blocklab/micropython/pysim-worker.js 로 묶는다 —
 * 호스트(허브)의 번들러를 거치지 않는 정적 파일이라, 라이브러리 빌드에서도 워커가 그대로 돈다.
 * 인터프리터(micropython.mjs · micropython.wasm)는 같은 폴더에서 읽는다.
 * 브라우저의 Web Worker 와 Node 의 worker_threads(시험) 둘 다에서 돈다.
 */

// 번들러가 따라가지 않게 주소를 변수로 넘긴다 (같은 폴더의 정적 파일)
const here = (name: string) => new URL(name, import.meta.url).href;
const load = async () => ((await import(/* @vite-ignore */ here("./micropython.mjs"))) as { loadMicroPython: LoadMicroPython }).loadMicroPython;

type Scope = { postMessage(message: FromWorker): void; onmessage: ((e: { data: ToWorker }) => void) | null };
const scope = globalThis as unknown as Partial<Scope> & { importScripts?: unknown; WorkerGlobalScope?: unknown };

if (typeof scope.postMessage === "function" && typeof scope.WorkerGlobalScope !== "undefined") {
  const web = scope as Scope;
  const handle = createRuntime(load, here("./micropython.wasm"), (m) => web.postMessage(m));
  web.onmessage = (e) => handle(e.data);
} else {
  // Node (시험): 인터프리터가 제 옆의 wasm 을 스스로 읽는다
  const nodeWorker = "node:worker_threads";
  void import(/* @vite-ignore */ nodeWorker).then(({ parentPort }: { parentPort: { postMessage(m: FromWorker): void; on(type: "message", fn: (m: ToWorker) => void): void } }) => {
    const handle = createRuntime(load, undefined, (m) => parentPort.postMessage(m));
    parentPort.on("message", handle);
  });
}
