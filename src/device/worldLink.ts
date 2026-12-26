/*
 * 보드 관찰자와 BW1 규약: 학생 코드가 실제 보드에서 도는 동안, 보드가 만든 핀 · PWM · ADC 의 지금 값을 한 줄씩 보내 준다.
 * 체험 월드가 실물을 따라 움직이는 데 쓴다 (실제 보드 연동 모드).
 *
 * 어떻게:
 *   - 실행 직전에 준비 코드(prologue)를 조용히 한 번 실행한다. 학생 코드는 한 글자도 바꾸지 않는다 (오류 줄 번호가 밀리지 않는다).
 *   - 준비 코드는 sys.modules["machine"] 자리에 얇은 대리(proxy)를 둔다. 학생 코드의 `from machine import Pin, PWM` 은 대리를 거쳐
 *     **진짜** Pin · PWM · ADC 객체를 만들어 받고, 대리는 그 객체를 장부에 적어 둔다. 감싼 객체가 아니라 진짜 객체라서
 *     PWM(Pin(4)) · time_pulse_us(echo, …) · dht.DHT11(Pin(…)) 이 그대로 되고 느려지지 않는다.
 *   - 타이머(Timer 3)가 0.1초마다 장부의 객체를 읽어, 바뀐 값만 `\x1eBW|1|세션|차례|보드 ms|항목;항목…` 한 줄로 찍는다.
 *     0.5초마다는 바뀌지 않은 값도 모두 보낸다 (살아 있다는 표시 겸 새로 듣기 시작한 쪽을 위해).
 *   - 그 줄은 콘솔에 보이지 않게 걸러 내고(WorldLinkFilter) 듣는 쪽에 넘긴다. 브라우저는 그 줄을 **실행하지 않는다** — 문법에 맞는 값만 읽는다.
 *   - 실행이 끝나면 마지막 값을 한 번 더 보내고, 타이머를 끄고 sys.modules 를 되돌린다 (worldLinkBoard.ts 의 worldCleanup).
 *
 * 믿을 수 있는 범위: 관찰자와 학생 코드는 같은 인터프리터에서 돈다. 학생 코드가 마음먹고 규약 줄을 찍으면 화면을 속일 수 있다
 * (세션 이름은 지난 실행의 줄을 가려낼 뿐, 누가 보냈는지 보증하지 않는다). 그래서 이 값은 채점 · 완료 기록에 쓰지 않는다.
 * 비상 정지의 답만은 학생 실행이 끝난 뒤에 만든 번호로 확인하므로, 실행 중에 찍은 글로는 흉내 낼 수 없다.
 * 보드에 보내는 코드(준비 · 정리)는 worldLinkBoard.ts 에 있다 — 실제 보드에서 실행할 때만 받아 온다.
 *
 * 항목 (핀 번호는 GPIO):
 *   o13=1          출력 핀의 값 (명령)            i14=0          입력 핀의 값 (잰 값)
 *   p4=50,4915     PWM 주파수 · 듀티 0~65535 (명령)   p4=x       PWM 을 껐다
 *   a34=2710       ADC 0~4095 (잰 값)             c4=312         터치 패드 값 (잰 값)
 *   u12=870        메아리 시간 µs (잰 값, 음수는 못 들음)  h27=24,45   온도 · 습도 (잰 값)
 *   n5=255,0,0     네오픽셀 첫 칸 (명령)           t=AUTO%0ADOOR  OLED 글 (명령, 줄바꿈은 %0A)
 *   g=30,-5        자이로 센서 모듈의 앞뒤 · 옆 기울기 (잰 값, 도. 학생 코드가 마지막으로 읽은 것)
 *
 * 이 층은 값의 뜻을 모른다 (어느 핀이 어느 부품인지는 src/track/world/realAdapter.ts 가 안다). React · DOM 도 모른다.
 */

export const WORLD_LINK_VERSION = 1;
export const WORLD_LINK_MARK = "\x1eBW|";
const RS = "\x1e";
/** 이 규약의 줄은 모두 이것으로 시작한다 (값 줄 `BW|` · 시스템 답 `BW-SAFE|` `BW-READY|` `BW-FAIL|`) */
const FAMILY = "\x1eBW";
/** 규약 줄의 가장 긴 길이. 줄 끝을 이만큼 기다려도 오지 않거나 이보다 긴 줄은 규약 줄이 아니다 (그대로 내보낸다) */
const MAX_CARRY = 700;
/** 시스템 답의 머리 (학생 실행이 끝난 뒤 · 준비 코드가 끝났을 때 보드가 한 줄로 답한다) */
const SAFE_HEAD = "\x1eBW-SAFE|", READY_HEAD = "\x1eBW-READY|", FAIL_HEAD = "\x1eBW-FAIL|";
/** 첫 줄을 이만큼 기다려도 오지 않으면 「값이 오지 않는다」 고 알린다 (ms) */
export const WORLD_LINK_SILENT_MS = 3000;
/** 보드가 값을 보는 간격 (ms) · 몇 번에 한 번 모두 보내는지 */
export const WORLD_LINK_TICK_MS = 100;
export const WORLD_LINK_FULL_EVERY = 5;
/** 이만큼 줄이 없으면 끊긴 것으로 본다 (ms). 모두 보내기가 0.5초마다 오므로 세 번 놓친 셈 */
export const WORLD_LINK_STALE_MS = 1600;

export type WireItem =
  | { k: "o" | "i"; pin: number; value: 0 | 1 }
  | { k: "p"; pin: number; freq: number; duty: number }
  | { k: "p"; pin: number; off: true }
  | { k: "a"; pin: number; value: number }
  | { k: "c"; pin: number; value: number }
  | { k: "u"; pin: number; us: number }
  | { k: "h"; pin: number; temp: number; humidity: number }
  | { k: "n"; pin: number; rgb: [number, number, number] }
  | { k: "g"; pitch: number; roll: number }
  | { k: "t"; text: string };

export type WireLine = { v: number; session: string; seq: number; boardMs: number; items: WireItem[] };

const INT = /^-?\d{1,7}$/;
const int = (s: string | undefined): number | null => (s !== undefined && INT.test(s) ? Number(s) : null);
const pinOf = (s: string): number | null => { const n = int(s); return n !== null && n >= 0 && n <= 48 ? n : null; };

function unescapeText(s: string): string | null {
  // 보이는 ASCII 만 (%xx 도 그 안에 든다). 갈래가 겹치는 정규식은 긴 입력에서 오래 걸릴 수 있어 쓰지 않는다
  if (s.length > 600 || !/^[\x20-\x7e]*$/.test(s)) return null;
  try { return decodeURIComponent(s); } catch { return null; }
}

function parseItem(raw: string): WireItem | null {
  const eq = raw.indexOf("=");
  if (eq < 1) return null;
  const key = raw.slice(0, eq), val = raw.slice(eq + 1);
  if (key === "t") { const text = unescapeText(val); return text === null ? null : { k: "t", text: text.slice(0, 200) }; }
  if (key === "g") {
    const [pitch, roll, ...more] = val.split(",").map(int);
    return pitch != null && roll != null && !more.length && Math.abs(pitch) <= 90 && Math.abs(roll) <= 180 ? { k: "g", pitch, roll } : null;
  }
  const k = key[0], pin = pinOf(key.slice(1));
  if (pin === null) return null;
  const parts = val.split(",");
  if (k === "o" || k === "i") return val === "0" || val === "1" ? { k, pin, value: val === "1" ? 1 : 0 } : null;
  if (k === "p") {
    if (val === "x") return { k, pin, off: true };
    const freq = int(parts[0]), duty = int(parts[1]);
    return parts.length === 2 && freq !== null && duty !== null && freq >= 0 && duty >= 0 && duty <= 65535 ? { k, pin, freq, duty } : null;
  }
  if (k === "a" || k === "c") { const value = int(val); return value !== null && value >= 0 && value <= 65535 ? { k, pin, value } : null; }
  if (k === "u") { const us = int(val); return us !== null ? { k, pin, us } : null; }
  if (k === "h") {
    const temp = int(parts[0]), humidity = int(parts[1]);
    return parts.length === 2 && temp !== null && humidity !== null ? { k, pin, temp, humidity } : null;
  }
  if (k === "n") {
    const c = parts.map(int);
    return c.length === 3 && c.every((x) => x !== null && x >= 0 && x <= 255) ? { k, pin, rgb: c as [number, number, number] } : null;
  }
  return null;
}

/**
 * 규약 줄의 몸통("1|세션|차례|ms|항목;항목")을 읽는다. 판 번호가 다르거나 모양이 틀리면 null.
 * 모르는 항목 · 틀린 항목은 그 항목만 버린다 (나머지는 쓴다).
 */
export function parseWorldLine(body: string): WireLine | null {
  const f = body.split("|");
  if (f.length !== 5) return null;
  const v = int(f[0]), seq = int(f[2]), boardMs = /^\d{1,12}$/.test(f[3]) ? Number(f[3]) : null;
  if (v !== WORLD_LINK_VERSION || seq === null || seq < 0 || boardMs === null || !/^[a-z0-9]{4,12}$/.test(f[1])) return null;
  const items: WireItem[] = [];
  if (f[4]) for (const raw of f[4].split(";")) { const item = parseItem(raw); if (item) items.push(item); }
  return { v, session: f[1], seq, boardMs, items };
}

/** 비상 정지 뒤 보드의 답: 입력으로 돌린 핀 수 · 돌리지 못한 핀. 관찰자가 없어 아무것도 못 했으면 null */
export type SafeReply = { done: number; failed: number[]; /** 관찰 코드가 장부에 적지 못한 핀이 있었다 (그 핀은 끄지 못했을 수 있다) */ missed?: boolean } | null;

/**
 * 보드 출력 조각에서 규약 줄을 걸러 낸다. 조각은 줄 가운데에서 끊겨 올 수 있어 줄 끝까지 모았다가 본다.
 * push 는 { text: 화면에 보일 글, lines: 걸러 낸 줄들 } 을 돌려준다.
 *   - `\x1eBW|` 로 시작하는 값 줄: 모양이 맞으면 lines 로, 틀리면 버린다 (멈춤 신호에 잘린 줄 — 화면에 보이지 않는다)
 *   - `\x1eBW-…` 시스템 답: 기다리던 것(expect…)일 때만 받는다. 학생 코드가 같은 글을 찍어도 기다리는 중이 아니면 답으로 치지 않는다
 *   - 그 밖에 `\x1eBW` 로 시작하는 글 · 너무 긴 줄: 규약 줄이 아니므로 그대로 화면에 내보낸다
 * 줄이 끝나기 전에 새 줄머리(\x1e)가 오면 앞의 것은 잘린 줄로 보고, 새 줄머리부터 다시 맞춘다.
 */
export class WorldLinkFilter {
  private carry = "";
  private safeToken: string | null = null;
  private readySession: string | null = null;
  /** 버린 줄 수 (모양이 틀렸다 · 잘렸다) */
  dropped = 0;
  /** 비상 정지 답 (expectSafe 로 기다린 뒤에만 채워진다). undefined 는 아직 답이 없다 */
  safe: SafeReply | undefined = undefined;
  /** 준비 코드가 끝났다는 답: true 설치됨 · false 설치 실패 (expectReady 로 기다린 뒤에만) */
  ready: boolean | undefined = undefined;

  /** 이제부터 이 번호의 비상 정지 답을 기다린다 (학생 실행이 끝난 뒤에 부른다 — 그 전에 온 것은 답이 아니다) */
  expectSafe(token: string) { this.safeToken = token; this.safe = undefined; }
  /** 이제부터 이 세션의 준비 답을 기다린다 */
  expectReady(session: string) { this.readySession = session; this.ready = undefined; }
  /** 준비 답을 그만 기다린다 (학생 코드가 돌기 시작하면 — 학생이 찍은 글을 답으로 치지 않게) */
  closeReady() { this.readySession = null; }

  push(chunk: string): { text: string; lines: WireLine[] } {
    let rest = this.carry + chunk;
    this.carry = "";
    let text = "";
    const lines: WireLine[] = [];
    for (;;) {
      const at = rest.indexOf(RS);
      if (at < 0) { text += rest; break; }
      text += rest.slice(0, at);
      rest = rest.slice(at);
      const head = rest.slice(0, FAMILY.length);
      if (!FAMILY.startsWith(head)) {
        // RS 로 시작하지만 이 규약이 아니다 (다른 걸러 내기가 본다): 그 글자만 내보내고 이어서 본다
        text += rest[0];
        rest = rest.slice(1);
        continue;
      }
      const end = rest.indexOf("\n"), again = rest.indexOf(RS, 1);
      if (again >= 0 && (end < 0 || again < end)) {
        // 줄이 끝나기 전에 새 줄머리가 왔다: 앞의 것은 잘린 줄. 규약 줄이었으면 버리고, 아니면 글로 내보낸다
        // (값 줄만 버린다. 기다리지 않은 시스템 답 모양 · 너무 긴 것은 학생이 찍은 글이다)
        const cut = rest.slice(0, again);
        if (cut.length <= MAX_CARRY && cut.startsWith(WORLD_LINK_MARK)) this.dropped += 1; else text += cut;
        rest = rest.slice(again);
        continue;
      }
      if (end < 0) {
        if (rest.length <= MAX_CARRY) this.carry = rest;
        else text += rest;
        break;
      }
      const raw = rest.slice(0, end).replace(/\r$/, "");
      rest = rest.slice(end + 1);
      if (raw.length > MAX_CARRY || !this.system(raw)) { text += `${raw}\n`; continue; }
      const line = raw.startsWith(WORLD_LINK_MARK) ? parseWorldLine(raw.slice(WORLD_LINK_MARK.length)) : null;
      if (line) lines.push(line);
      else if (this.reply(raw)) continue;
      // 모양이 틀린 값 줄은 버린다 (멈춤 신호에 잘린 줄). 기다리지 않은 시스템 답 모양은 학생이 찍은 글이므로 그대로 보인다
      else if (raw.startsWith(WORLD_LINK_MARK)) this.dropped += 1;
      else text += `${raw}\n`;
    }
    return { text, lines };
  }

  /** 규약 줄(값 줄 · 시스템 답)의 머리로 시작하는가 */
  private system(raw: string): boolean {
    return raw.startsWith(WORLD_LINK_MARK) || raw.startsWith(SAFE_HEAD) || raw.startsWith(READY_HEAD) || raw.startsWith(FAIL_HEAD);
  }

  /** 기다리던 시스템 답이면 받는다 */
  private reply(raw: string): boolean {
    if (raw.startsWith(SAFE_HEAD) && this.safeToken) {
      const f = raw.slice(SAFE_HEAD.length).split("|");
      if (f.length !== 3 || f[0] !== this.safeToken) return false;
      this.safeToken = null;
      const done = int(f[1]);
      const parts = f[2] === "-" ? [] : f[2].split(","), missed = parts.includes("?");
      const failed = parts.filter((x) => x !== "?").map(pinOf);
      this.safe = done === null || failed.some((x) => x === null) ? null : { done, failed: failed as number[], ...(missed ? { missed } : {}) };
      return true;
    }
    if (this.readySession && (raw === READY_HEAD + this.readySession || raw === FAIL_HEAD + this.readySession)) {
      this.ready = raw.startsWith(READY_HEAD);
      this.readySession = null;
      return true;
    }
    return false;
  }

  /** 붙잡아 둔 조각을 내보낸다 (실행이 끝났을 때). 끝나지 않은 값 줄만 버린다 — 그 밖의 것은 학생이 찍은 글이다 */
  flush(): string {
    const text = this.carry;
    this.carry = "";
    if (text.startsWith(WORLD_LINK_MARK)) { this.dropped += 1; return ""; }
    return text;
  }

  /**
   * 학생 코드가 끝났을 때: 붙잡아 둔 조각이 값 줄의 앞머리일 수 없으면 내보낸다 (실행 결과에 빠지지 않게).
   * 값 줄일 수 있는 조각(`\x1eBW|…` 의 앞부분)은 나머지가 곧 올 수 있어 그대로 둔다.
   */
  settle(): string {
    const text = this.carry;
    if (!text || text.startsWith(WORLD_LINK_MARK) || WORLD_LINK_MARK.startsWith(text)) return "";
    this.carry = "";
    return text;
  }
}

/** 새 실행의 세션 이름 (줄마다 실려 온다. 지난 실행이 늦게 보낸 줄을 가려낸다) */
export function newWorldSession(): string {
  return Math.random().toString(36).slice(2, 8).padEnd(6, "0");
}

/* ── 듣는 쪽 (월드) ── */

export type WorldLinkStart = {
  session: string;
  /** 가짜 보드(보드 없이 연습)인지 — 그때는 값이 오지 않는다 */
  fake: boolean;
  /** 관찰자를 붙였는지. false 면 note 에 이유가 있다 */
  linked: boolean;
  note?: string;
  /** 이미 돌던 실행을 도중부터 듣는다 (차례 번호가 1 부터가 아니다) */
  resumed?: boolean;
};
export type WorldLinkEnd = {
  stopped: boolean;
  error: boolean;
  /** 비상 정지를 눌러 끝난 실행인지 */
  safeAsked: boolean;
  /** 비상 정지 뒤 보드의 답 (끈 핀 수 · 끄지 못한 핀). 답이 없거나 관찰자가 없었으면 null */
  safe: SafeReply;
  /** 실행이 통신 오류로 끝났다 (뽑힘 · 답 없음): 보드가 멈췄는지 알 수 없다 */
  lost?: boolean;
};

export type WorldLinkListener = {
  onStart?(info: WorldLinkStart): void;
  onLine(line: WireLine): void;
  onEnd?(result: WorldLinkEnd): void;
};

const listeners = new Set<WorldLinkListener>();
/** 지금 보드에서 도는, 월드와 이어진 실행 (없으면 null). 도는 중에 듣기 시작한 쪽(월드를 닫았다 다시 연 경우)에 알려 준다 */
let current: WorldLinkStart | null = null;

/** 듣기 시작한다 (월드가 「실제 보드」 모드일 때). 돌려주는 함수를 부르면 그만 듣는다 */
export function listenWorldLink(l: WorldLinkListener): () => void {
  listeners.add(l);
  if (current) l.onStart?.({ ...current, resumed: true });
  return () => { listeners.delete(l); };
}

/** 듣는 쪽이 있는지 (실행하는 쪽이 보고 준비 코드를 보낼지 정한다) */
export const worldLinkWanted = () => listeners.size > 0;

/** 실행하는 쪽(useDevice)이 듣는 모두에게 알린다 */
export const worldLinkEmit = {
  start: (info: WorldLinkStart) => { current = info; for (const l of [...listeners]) l.onStart?.(info); },
  line: (line: WireLine) => { for (const l of [...listeners]) l.onLine(line); },
  end: (result: WorldLinkEnd) => { current = null; for (const l of [...listeners]) l.onEnd?.(result); },
};
