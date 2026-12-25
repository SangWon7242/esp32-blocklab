/*
 * 인터프리터: MicroPython WebAssembly 포트 (github.com/micropython/micropython 의 ports/webassembly)
 *   npm 패키지  @micropython/micropython-webassembly-pyscript
 *   판          1.29.0-6
 *   라이선스    MIT (Copyright (c) 2013-2026 Damien P. George 외)
 * 파일은 scripts/pysim-assets.mjs 가 public/blocklab/micropython/ 에 둔다:
 *   micropython.mjs (약 110 kB) · micropython.wasm (약 450 kB) · pysim-worker.js (src/pysim/worker.ts 를 묶은 것)
 * 화면은 시뮬레이션에서 진짜 코드를 처음 돌릴 때에만 이 파일들을 받는다 (워커가 같은 폴더에서 읽는다).
 * 교차 출처 격리(COOP · COEP)나 SharedArrayBuffer 는 쓰지 않는다 — 워커와 주고받는 것은 postMessage 뿐이다.
 *
 * 주소: 기본 `<BASE_URL>blocklab/micropython/` — 체험판은 public/ 에서, 허브는 dist-lib/micropython/ 을 /blocklab/micropython/ 으로 서빙한다
 * (3D 모델 /blocklab/models/ 와 같은 방식). 다른 주소에 두면 setPysimPath() 로 알려 준다.
 */
import type { FromWorker, PyWorker, ToWorker } from "./protocol";

export const DEFAULT_PYSIM_PATH = `${import.meta.env?.BASE_URL ?? "/"}blocklab/micropython/`;

let current = DEFAULT_PYSIM_PATH;

/** 인터프리터 파일 폴더 주소를 바꾼다 (끝의 "/" 는 없어도 붙인다). 빈 값은 기본값으로 */
export function setPysimPath(path?: string | null): void {
  current = path ? (path.endsWith("/") ? path : `${path}/`) : DEFAULT_PYSIM_PATH;
}

export function pysimPath(): string {
  return current;
}

/** 이 브라우저에서 인터프리터를 돌릴 수 있는가 (모듈 워커 + WebAssembly) */
export function pysimSupported(): boolean {
  return typeof Worker !== "undefined" && typeof WebAssembly !== "undefined";
}

/** 워커를 만든다. 만들 수 없는 환경이면 null (파일을 못 받는 것은 listen 의 onError 로 알린다) */
export function spawnPyWorker(): PyWorker | null {
  if (!pysimSupported()) return null;
  // 주소를 변수로 넘기고 생성자를 한 번 거쳐 부른다 — 번들러(Vite · Turbopack)가 이 워커를 제 것으로 묶으려 들지 않게
  const Ctor = Worker;
  const url = `${current}pysim-worker.js`;
  let worker: Worker;
  try {
    worker = new Ctor(url, { type: "module", name: "blocklab-pysim" });
  } catch {
    return null;
  }
  return {
    post: (message: ToWorker) => worker.postMessage(message),
    listen(onMessage, onError) {
      worker.onmessage = (e: MessageEvent<FromWorker>) => onMessage(e.data);
      worker.onerror = (e) => { e.preventDefault?.(); onError(e.message || "worker error"); };
      worker.onmessageerror = () => onError("message error");
    },
    terminate: () => worker.terminate(),
  };
}
