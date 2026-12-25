import { Worker } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import type { Simulator } from "@/track/sim/engine";
import type { PyBehavior } from "./behavior";
import type { FromWorker, PyWorker } from "./protocol";

/*
 * 시험용 (Node 에서만 — 화면 코드에서 쓰지 않는다): 브라우저가 받는 것과 같은 워커 파일
 * (public/blocklab/micropython/pysim-worker.js)을 Node 의 worker_threads 로 돌린다.
 */

const WORKER = fileURLToPath(new URL("../../public/blocklab/micropython/pysim-worker.js", import.meta.url));

export function spawnNodeWorker(): PyWorker {
  const worker = new Worker(WORKER);
  return {
    post: (message) => worker.postMessage(message),
    listen(onMessage, onError) {
      worker.on("message", (m: FromWorker) => onMessage(m));
      worker.on("error", (e) => onError(String(e)));
    },
    terminate: () => void worker.terminate(),
  };
}

/** sec 초 동안 60분의 1초씩 돌린다. 한 장마다 워커가 답할 때까지 기다려, 실제로 걸린 시간과 상관없이 늘 같은 결과가 나온다 */
export async function runPy(sim: Simulator, py: PyBehavior, sec: number, step = 1 / 60) {
  for (let t = 0; t < sec - 1e-9; t += step) {
    sim.step(step);
    await py.idle();
  }
}
