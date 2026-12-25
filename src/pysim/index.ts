/*
 * 화면 속 보드에서 학생의 진짜 MicroPython 코드를 돌린다.
 *   pyBehavior(code)   — 엔진의 Behavior. 시뮬레이션(3D 모형)이 그 코드대로 움직인다
 *   setPysimPath(path) — 인터프리터 파일을 둔 주소 (기본 <BASE_URL>blocklab/micropython/)
 *   transform(code)    — 코드를 화면에서 돌릴 수 있게 바꿔 쓴다 (쉬어 갈 자리 넣기)
 */
export { pyBehavior, KNOWN_CARD_UID, type PyBehavior, type PyOptions, type PyState } from "./behavior";
export { RUNAWAY_TEXT, type PyError } from "./errors";
export { DEFAULT_PYSIM_PATH, pysimPath, pysimSupported, setPysimPath } from "./loader";
export { transform, sourceLine, type Transformed } from "./transform";
export type { PyWorker } from "./protocol";
