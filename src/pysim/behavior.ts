import type { Device } from "@/track/sim/circuit";
import { CARDS, type Behavior, type Board } from "@/track/sim/engine";
import { crashError, explainPyError, runawayError, type PyError } from "./errors";
import { spawnPyWorker } from "./loader";
import type { FromWorker, Op, PyWorker, Snapshot } from "./protocol";
import { transform, type Transformed } from "./transform";

/*
 * 학생의 진짜 코드로 움직이는 동작 함수 (엔진의 Behavior). 손으로 옮겨 적은 동작(behaviors/ · projects/sim.ts) 자리에 그대로 넣는다.
 *
 * 인터프리터는 워커에서 제 속도로 돈다. 이 함수는 화면이 그려질 때마다
 *   ① 워커가 보내 둔 일 가운데 때가 된 것(핀 · PWM · 화면 글자 · print)을 보드에 옮기고
 *   ② 코드가 읽겠다고 한 값들(버튼 · 센서 · 거리 · 카드 …)을 엔진의 Board 로 읽어, 지금 시간과 함께 워커에 보낸다.
 * 값은 손으로 옮긴 동작과 같은 길(b.read · b.adc · b.distance …)로 읽으므로 같은 핀 번호는 같은 부품에 닿는다.
 *
 * 실행할 때마다(엔진이 state 를 비울 때마다) 워커를 새로 만든다 — 지난 실행의 변수가 남지 않게.
 * 워커가 답이 없으면(쉬지 않는 반복) 끄고 알린다. 인터프리터를 쓸 수 없으면 fallback 동작으로 움직인다.
 */

export type PyState =
  /** 아직 실행 전 */ | "idle"
  /** 인터프리터를 받는 중 */ | "loading"
  | "running"
  /** 코드가 끝까지 갔다 (반복이 없는 코드) */ | "done"
  | "error"
  /** 인터프리터를 쓸 수 없어 fallback 으로 움직인다 */ | "fallback";

export type PyOptions = {
  /** 장면의 장치들. 주면 코드의 핀에 그 부품이 정말 있는지 본다 (없는 핀의 초음파 · 온습도 센서는 실물처럼 대답이 없다) */
  devices?: readonly Device[] | (() => readonly Device[] | null | undefined);
  /** 화면의 카드 → 코드가 읽는 카드 번호. 없는 카드는 이름의 16진수를 그대로 읽는다 */
  cards?: Readonly<Record<string, number[]>>;
  /** 워커를 만드는 법 (기본은 브라우저의 Web Worker — loader.ts). null 을 돌려주면 fallback */
  spawn?: () => PyWorker | null;
  /** 인터프리터를 쓸 수 없을 때의 동작 */
  fallback?: Behavior;
  onState?(state: PyState, error?: PyError): void;
  /** 코드가 핀에 0 · 1 을 써서 보드에 옮겼을 때 (화면 시험이 LED 같은 출력을 보려고) */
  onWrite?(pin: number, value: number): void;
  /** 답이 없을 때 끄기까지 (ms) */
  watchdogMs?: number;
};

export type PyBehavior = Behavior & {
  /** 워커를 끈다 (화면에서 내릴 때) */
  dispose(): void;
  /** 워커가 지금까지 받은 것에 모두 답했을 때 (시험용) */
  idle(): Promise<void>;
  state(): PyState;
  error(): PyError | null;
};

/** 등록된 카드의 번호: 자율 프로젝트 코드의 allowed 목록과 같다 (src/track/projects/code.ts) */
export const KNOWN_CARD_UID = [180, 180, 170, 219];
const DEFAULT_CARDS: Record<string, number[]> = { [CARDS.known]: KNOWN_CARD_UID };

const WATCHDOG_MS = 2000;
/** 인터프리터를 받아 준비하는 데 주는 시간 */
const LOAD_MS = 20000;
/** 시간이 다 된 뒤 밀린 답을 받을 틈 */
const GRACE_MS = 100;

type Session = {
  worker: PyWorker | null;
  text: Transformed;
  state: PyState;
  error: PyError | null;
  queue: Op[];
  notes: string[];
  watch: Set<string>;
  seq: number;
  /** 답을 기다리는 중 */
  waiting: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  /** 핀이 지금 어떻게 쓰이나 */
  mode: Map<number, "servo" | "pwm">;
  toned: Set<number>;
};

const SLOT = "__pysim";

export function pyBehavior(code: string | (() => string), opts: PyOptions = {}): PyBehavior {
  let current: Session | null = null;
  let idlers: (() => void)[] = [];
  const settle = () => { const list = idlers; idlers = []; for (const f of list) f(); };
  const busy = (s: Session | null) => !!s && s.waiting && (s.state === "loading" || s.state === "running");
  const devices = () => (typeof opts.devices === "function" ? opts.devices() : opts.devices) ?? null;

  const setState = (s: Session, state: PyState, error: PyError | null = null) => {
    s.state = state;
    s.error = error;
    if (s === current) opts.onState?.(state, error ?? undefined);
  };
  const disarm = (s: Session) => { if (s.timer) clearTimeout(s.timer); s.timer = null; };
  const stop = (s: Session) => {
    disarm(s);
    s.worker?.terminate();
    s.worker = null;
    s.waiting = false;
  };
  const fail = (s: Session, error: PyError) => {
    stop(s);
    s.notes.push(...error.say);
    setState(s, "error", error);
    settle();
  };
  const fallback = (s: Session) => {
    stop(s);
    setState(s, "fallback");
    settle();
  };
  const arm = (s: Session, ms: number) => {
    disarm(s);
    s.timer = setTimeout(() => {
      // 화면이 잠깐 멈췄다 풀리면(3D 를 처음 그릴 때) 이 시계와 워커의 답이 한꺼번에 밀려온다. 답을 먼저 받을 틈을 한 번 준다
      s.timer = setTimeout(() => {
        s.timer = null;
        if (s.state === "loading") fallback(s);
        else if (s.state === "running") fail(s, runawayError());
      }, GRACE_MS);
    }, ms);
  };

  const receive = (s: Session, m: FromWorker) => {
    if (!s.worker) return;
    if (m.type === "ready") { setState(s, "running"); arm(s, opts.watchdogMs ?? WATCHDOG_MS); return; }
    if (m.type === "fatal") { fallback(s); return; }
    s.queue.push(...m.ops);
    if (m.type === "ack") {
      for (const key of m.watch) s.watch.add(key);
      if (m.seq === s.seq) { s.waiting = false; disarm(s); settle(); }
      return;
    }
    stop(s);
    if (m.type === "done") setState(s, "done");
    else {
      const error = explainPyError(m.text, m.kind, s.text);
      // 오류 글은 그 앞의 print 들이 모두 찍힌 뒤에 (밀려 있는 일과 같은 줄에 세운다)
      const at = s.queue.at(-1)?.t ?? 0;
      for (const line of error.say) s.queue.push({ t: at, k: "s", line });
      setState(s, "error", error);
    }
    settle();
  };

  const start = (b: Board): Session => {
    const s: Session = { worker: null, text: transform(typeof code === "function" ? code() : code), state: "loading", error: null, queue: [], notes: [], watch: new Set(), seq: 0, waiting: true, timer: null, mode: new Map(), toned: new Set() };
    current = s;
    let worker: PyWorker | null = null;
    try { worker = (opts.spawn ?? spawnPyWorker)(); } catch { worker = null; }
    if (!worker) { s.waiting = false; setState(s, "fallback"); return s; }
    s.worker = worker;
    opts.onState?.("loading");
    worker.listen((m) => receive(s, m), () => {
      if (!s.worker) return;
      // 준비 전에 난 오류는 파일을 못 받은 것 · 준비 뒤는 인터프리터가 죽은 것
      if (s.state === "loading") fallback(s);
      else fail(s, crashError());
    });
    arm(s, LOAD_MS);
    worker.post({ type: "run", code: s.text.code, t: b.t, cards: { ...DEFAULT_CARDS, ...opts.cards } });
    return s;
  };

  const snapshot = (b: Board, s: Session): Snapshot => {
    const snap: Snapshot = {};
    const list = devices();
    for (const key of s.watch) {
      if (key === "card") { snap.card = b.card() ?? ""; continue; }
      if (key === "gyro") {
        if (list && !list.some((x) => x.kind === "gyro")) { snap.gyro = "x"; continue; }
        const v = b.gyro();
        snap.gyro = `${v.pitch},${v.roll}`;
        continue;
      }
      const pin = Number(key.slice(1));
      switch (key[0]) {
        case "d": snap[key] = b.read(pin); break;
        case "a": snap[key] = b.adc(pin); break;
        case "t": snap[key] = b.touch(pin); break;
        case "u": {
          const d = list?.find((x) => x.kind === "ultrasonic" && x.trig === pin);
          if (list && !d) { snap[key] = null; break; }
          snap[key] = b.distance(pin);
          snap[`ue${pin}`] = d?.kind === "ultrasonic" && d.echo !== undefined ? d.echo : null;
          break;
        }
        case "h": {
          if (list && !list.some((x) => x.kind === "dht" && x.pin === pin)) { snap[key] = "x"; break; }
          const v = b.dht();
          snap[key] = `${v.temp},${v.humidity}`;
          break;
        }
      }
    }
    return snap;
  };

  const apply = (b: Board, s: Session, op: Op) => {
    switch (op.k) {
      case "s": b.print(op.line); return;
      case "o": b.oled(op.lines); return;
      case "w":
        if (s.toned.delete(op.pin)) b.tone(op.pin, 0);
        s.mode.delete(op.pin);
        b.write(op.pin, op.v);
        opts.onWrite?.(op.pin, op.v);
        return;
      case "x":
        if (s.toned.delete(op.pin)) b.tone(op.pin, 0);
        if (s.mode.get(op.pin) === "pwm") b.pwm(op.pin, 0);
        s.mode.delete(op.pin);
        return;
      case "p": {
        // 50Hz 언저리는 서보 신호: 펄스 폭 → 각도 (duty_u16 1638 이 0도, 1도에 36 — 수업의 set_angle 과 같은 셈)
        if (op.f >= 40 && op.f <= 60) {
          if (s.mode.get(op.pin) === "pwm") b.pwm(op.pin, 0);
          if (s.toned.delete(op.pin)) b.tone(op.pin, 0);
          s.mode.set(op.pin, "servo");
          if (op.u > 0) b.servo(op.pin, Math.round(((op.u * 50) / op.f - 1638) / 3.6) / 10);
          return;
        }
        s.mode.set(op.pin, "pwm");
        b.pwm(op.pin, op.u / 65535);
        // 부저가 달린 핀이면 그 주파수의 소리 (장치를 모르면 소리 값도 적어 둔다 — 부저만 그 값을 본다)
        const list = devices();
        if (!list || list.some((x) => x.kind === "buzzer" && x.pin === op.pin)) {
          const hz = op.u > 0 && op.u < 65535 ? op.f : 0;
          b.tone(op.pin, hz);
          if (hz) s.toned.add(op.pin); else s.toned.delete(op.pin);
        }
        return;
      }
    }
  };

  const behavior = ((b: Board) => {
    let s = b.state[SLOT] as Session | undefined;
    if (!s || s !== current) {
      if (current) stop(current);
      s = start(b);
      b.state[SLOT] = s;
    }
    if (s.state === "fallback") { opts.fallback?.(b); return; }
    for (const line of s.notes.splice(0)) b.print(line);
    let n = 0;
    while (n < s.queue.length && s.queue[n].t <= b.t + 1e-9) apply(b, s, s.queue[n++]);
    if (n) s.queue.splice(0, n);
    if (s.state !== "running" || s.waiting || !s.worker) return;
    s.seq++;
    s.waiting = true;
    arm(s, opts.watchdogMs ?? WATCHDOG_MS);
    s.worker.post({ type: "tick", seq: s.seq, t: b.t, snap: snapshot(b, s) });
  }) as PyBehavior;

  behavior.dispose = () => {
    if (current) stop(current);
    current = null;
    settle();
  };
  behavior.idle = () => (busy(current) ? new Promise<void>((resolve) => { idlers.push(resolve); }) : Promise.resolve());
  behavior.state = () => current?.state ?? "idle";
  behavior.error = () => current?.error ?? null;
  return behavior;
}
