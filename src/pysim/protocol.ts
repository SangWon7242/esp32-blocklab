/*
 * 화면(메인 스레드) ↔ 인터프리터(워커) 사이에 오가는 것.
 *   화면 → 워커: run(바꿔 쓴 코드) · tick(지금 시간 + 코드가 읽을 수 있는 값들)
 *   워커 → 화면: ready(인터프리터 준비됨) · ack(그 tick 까지 코드가 한 일) · done · error · fatal
 * tick 하나에 ack 하나: 화면은 ack 를 받아야 다음 tick 을 보낸다 (ack 가 오래 안 오면 코드가 쉬지 않고 도는 것 — 워커를 끈다).
 */

/**
 * 코드가 읽을 수 있는 값 (열쇠 → 값). 열쇠는 워커가 「이 값을 볼래요」 라고 알린 것만 담는다.
 *   d14 디지털 · a34 아날로그 · t4 터치 · u13 초음파 거리(cm, trig 핀) · ue13 그 센서의 echo 핀 · h13 온습도("24,45") · card 카드 번호 · gyro 앞뒤 · 옆 기울기("30,-5")
 * 그 핀에 부품이 없으면 u · h 는 null · "x" (실물처럼 대답이 없다)
 */
export type Snapshot = Record<string, number | string | null>;

/** 코드가 한 일. t 는 코드 시간(초) — 화면은 그 시간이 되면 모형에 옮긴다 */
export type Op =
  | { t: number; k: "w"; pin: number; v: 0 | 1 }
  /** PWM: 주파수(Hz) · 듀티(0~65535) */
  | { t: number; k: "p"; pin: number; f: number; u: number }
  /** PWM 끄기 (deinit) */
  | { t: number; k: "x"; pin: number }
  | { t: number; k: "o"; lines: string[] }
  | { t: number; k: "s"; line: string };

export type ToWorker =
  | { type: "run"; code: string; t: number; cards: Record<string, number[]> }
  | { type: "tick"; seq: number; t: number; snap: Snapshot };

export type FromWorker =
  | { type: "ready" }
  /** seq: 답하는 tick 번호 (처음 것은 0, 묻지 않았는데 보내는 것은 -1) */
  | { type: "ack"; seq: number; ops: Op[]; watch: string[] }
  | { type: "done"; ops: Op[] }
  /** 파이썬 오류: text 는 Traceback 글 그대로, kind 는 오류 이름 (NameError …) */
  | { type: "error"; ops: Op[]; text: string; kind: string }
  /** 인터프리터를 부르지 못했다 */
  | { type: "fatal"; text: string };

/** 워커처럼 생긴 것 (Web Worker · Node worker_threads · 시험용 가짜) */
export type PyWorker = {
  post(message: ToWorker): void;
  /** 받는 곳은 하나만 */
  listen(onMessage: (message: FromWorker) => void, onError: (reason: string) => void): void;
  terminate(): void;
};
