import type { Inputs, Outputs } from "../sim/engine";

/*
 * 미션 엔진: 「관찰한 사실」 만으로 미션을 판정한다.
 *   facts — 월드 장면이 알리는 사실 (방문객까지 거리 · 문이 열린 정도 · 등대 불빛 …)
 *   sim   — 장치의 지금 상태 (센서값 · 출력 핀 · 서보 각도). 실제 보드든 가상이든 같은 자리에 있다
 * 코드를 들여다보지 않는다 — 결과가 맞으면 성공이다. 정답 코드를 보여 주지도 않는다.
 * 여기서 낸 「성공」 은 그 자리의 피드백일 뿐이고, 단계 기록 · 채점은 기존 길(서버 판정)이 한다.
 */

export type Facts = Record<string, number | boolean | string>;

export type Observation = {
  /** 미션을 시작하고 지난 초 */
  t: number;
  dt: number;
  facts: Readonly<Facts>;
  inputs: Readonly<Inputs> | null;
  outputs: Readonly<Outputs> | null;
  /** 코드가 돌고 있는지 (멈춰 있으면 판정하지 않는다) */
  running: boolean;
};

export type MissionStatus = {
  /** 0~1 */
  progress: number;
  done?: boolean;
  /** 실패 원인 (학생이 읽는 한 줄). 있으면 미션이 「다시 도전」 으로 간다 */
  failed?: string;
  /** 지금 상태 한 줄 */
  now?: string;
};

export type Mission = {
  id: string;
  title: string;
  /** 무엇을 해야 하는지 */
  goal: string;
  /** 무엇이 보이면 성공인지 */
  success: string;
  /** 단계별 힌트: 누를 때마다 하나씩 (정답 코드는 적지 않는다) */
  hints: string[];
  /** 성공한 뒤 보여 줄 풀이 (왜 그렇게 되는지) */
  explain: string;
  /** 이 미션에 꼭 있어야 하는 장치 종류. 배선에 하나라도 없으면 미션 목록에서 뺀다 (할 수 없는 미션이 마지막에 남지 않게) */
  needs?: readonly string[];
  /** 판정. memo 는 이 미션이 기억해 둘 것 (다시 도전하면 비운다) */
  check(o: Observation, memo: Record<string, unknown>): MissionStatus;
};

/** 이 배선으로 할 수 있는 미션만 고른다 */
export function missionsFor(missions: readonly Mission[], kinds: readonly string[]): Mission[] {
  return missions.filter((m) => !m.needs || m.needs.every((k) => kinds.includes(k)));
}

export type MissionState = {
  index: number;
  status: "idle" | "active" | "done" | "failed";
  progress: number;
  now: string;
  failed: string | null;
  /** 지금까지 연 힌트 수 */
  hints: number;
  /** 끝낸 미션 id */
  cleared: string[];
  attempts: number;
};

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export class MissionEngine {
  private memo: Record<string, unknown> = {};
  private t = 0;
  /** 새로 시작한 뒤 건너뛸 화면 수: 장면이 지난 판의 기록을 0 으로 돌릴 틈을 준다 (돌리기 전의 값을 기준으로 삼지 않게) */
  private skip = 0;
  /** 판정에 넘기는 관찰 (매 화면 새로 만들지 않고 하나를 고쳐 쓴다) */
  private obs: Observation = { t: 0, dt: 0, facts: {}, inputs: null, outputs: null, running: false };
  state: MissionState;
  readonly missions: readonly Mission[];

  constructor(missions: readonly Mission[]) {
    this.missions = missions;
    this.state = { index: 0, status: missions.length ? "idle" : "done", progress: 0, now: "", failed: null, hints: 0, cleared: [], attempts: 0 };
  }

  get current(): Mission | null { return this.missions[this.state.index] ?? null; }

  /** 한 화면만큼 판정한다. 상태가 바뀌었으면 true (화면을 다시 그릴 때) */
  tick(o: Omit<Observation, "t">): boolean {
    const m = this.current, s = this.state;
    if (!m || s.status === "done" || s.status === "failed") return false;
    if (!o.running) return false;
    if (this.skip > 0) { this.skip -= 1; return false; }
    this.t += o.dt;
    const obs = this.obs;
    obs.t = this.t; obs.dt = o.dt; obs.facts = o.facts; obs.inputs = o.inputs; obs.outputs = o.outputs; obs.running = o.running;
    const r = m.check(obs, this.memo);
    const status = s.status, step = Math.round(s.progress * 50), now = s.now;
    s.progress = clamp01(r.progress);
    s.now = r.now ?? "";
    if (r.failed) { s.status = "failed"; s.failed = r.failed; }
    else if (r.done) { s.status = "done"; s.progress = 1; if (!s.cleared.includes(m.id)) s.cleared.push(m.id); }
    else s.status = "active";
    return status !== s.status || step !== Math.round(s.progress * 50) || now !== s.now;
  }

  /** 다시 도전 (같은 미션을 처음부터) */
  retry() { this.begin(this.state.index, true); }
  /** 다음 미션으로 (지금 미션을 끝냈을 때만 — 단추를 빠르게 두 번 눌러도 한 칸만 간다) */
  next() { if (this.state.status === "done" && this.state.index < this.missions.length - 1) this.begin(this.state.index + 1, false); }
  select(index: number) { if (index >= 0 && index < this.missions.length) this.begin(index, false); }
  /** 힌트 하나 더 */
  hint() { const m = this.current; if (m) this.state.hints = Math.min(m.hints.length, this.state.hints + 1); }
  /**
   * 실행을 새로 시작했을 때: 하던 미션을 처음부터 판정한다 (이미 성공한 미션은 「다음 미션」 을 누를 수 있게 그대로 둔다).
   * force — 모드를 바꿨을 때: 성공한 미션도 처음부터. 완성 예시로 낸 성공이 내 코드 · 실제 보드의 결과처럼 남지 않게 (끝낸 기록 cleared 는 남는다).
   */
  restart(force = false) { if (this.missions.length && (force || this.state.status !== "done")) this.begin(this.state.index, false, true); }

  private begin(index: number, again: boolean, keepHints = false) {
    const s = this.state;
    this.memo = {};
    this.t = 0;
    this.skip = 2;
    s.index = index; s.status = "idle"; s.progress = 0; s.now = ""; s.failed = null;
    if (again) s.attempts += 1; else if (!keepHints) s.hints = 0;
  }
}

/* ── 판정을 짓는 조각 ── */

/** 조건이 이어서 sec 초 동안 참이면 성공. 끊기면 처음부터 */
export function holdFor(key: string, memo: Record<string, unknown>, ok: boolean, dt: number, sec: number): number {
  const held = ok ? ((memo[key] as number | undefined) ?? 0) + dt : 0;
  memo[key] = held;
  return clamp01(held / sec);
}

/** 조건이 참이 된 횟수 (거짓 → 참으로 바뀔 때마다 1) */
export function countRises(key: string, memo: Record<string, unknown>, on: boolean): number {
  // 처음 볼 때 이미 참이면 「바뀐 것」 이 아니다 (다시 도전을 켜진 채로 시작해도 한 번으로 세지 않는다)
  const first = memo[`${key}:was`] === undefined, was = memo[`${key}:was`] === true;
  let n = (memo[`${key}:n`] as number | undefined) ?? 0;
  if (on && !was && !first) n += 1;
  memo[`${key}:was`] = on;
  memo[`${key}:n`] = n;
  return n;
}

export const num = (f: Readonly<Facts>, key: string, fallback = 0) => (typeof f[key] === "number" ? (f[key] as number) : fallback);
export const flag = (f: Readonly<Facts>, key: string) => f[key] === true;
