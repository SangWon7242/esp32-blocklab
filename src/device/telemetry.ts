/*
 * 보드 텔레메트리: 학생 코드가 보드에서 도는 동안, 보드가 스스로 몇 가지 값(센서 변수 · 출력 핀 상태)을 한 줄씩 보내 준다.
 * 화면의 모형이 실물을 따라 움직이는 데 쓴다 (자율 프로젝트의 「실물 따라가기」).
 *
 *   - 실행 직전에 준비 코드(prologue)를 조용히 한 번 실행한다: 타이머가 0.3초마다 식들을 계산해 `\x1eBL|값|값|…` 한 줄을 찍는다.
 *     학생 코드 앞에 줄을 끼워 넣지 않으므로 오류 줄 번호가 밀리지 않는다 (raw REPL 은 실행 사이에 전역을 그대로 둔다).
 *   - 그 줄은 콘솔에 보이지 않게 걸러 내고(TelemetryFilter) 듣는 쪽에 넘긴다.
 *   - 실행이 끝나면 타이머를 끈다(TELEMETRY_STOP). 파일 목록 같은 다른 명령의 출력에 섞이지 않게.
 *
 * 이 층은 값의 뜻을 모른다 (어느 식이 어느 부품인지는 부르는 쪽이 안다). React · DOM 도 모른다.
 */

/** 텔레메트리 줄의 머리 (RS 문자 + BL|). 학생이 찍는 글과 겹치지 않는다 */
export const TELEMETRY_MARK = "\x1eBL|";
const RS = "\x1e";
/** 줄 끝을 이만큼 기다려도 오지 않으면 텔레메트리가 아니다 (그대로 내보낸다) */
const MAX_CARRY = 600;

/** 파이썬 문자열 리터럴 (작은따옴표) */
const py = (s: string) => `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;

/** 식의 맨 앞 이름: "servo.duty_u16()" → "servo" */
const rootName = (expr: string) => /^[A-Za-z_]\w*/.exec(expr)?.[0] ?? "";

/**
 * 보드에 보낼 준비 코드. exprs: 파이썬 식들 (전역 이름만 쓴다). 아직 그 이름이 없으면 빈칸으로 보낸다.
 * 지난 실행이 남긴 이름은 먼저 지운다 — 새 코드가 그 이름을 만들기 전에는 아무것도 보내지 않게.
 */
export function telemetryPrologue(exprs: readonly string[], periodMs = 300): string {
  const names = [...new Set(exprs.map(rootName).filter(Boolean))];
  return [
    "import machine as _blm",
    "try:",
    "    _bl_t.deinit()",
    "except Exception:",
    "    pass",
    `for _bl_n in (${names.map(py).join(", ")}${names.length === 1 ? "," : ""}):`,
    "    globals().pop(_bl_n, None)",
    `_BL = (${exprs.map(py).join(", ")}${exprs.length === 1 ? "," : ""})`,
    "def _bl_tick(t):",
    "    g = globals()",
    "    o = []",
    "    k = 0",
    "    for e in _BL:",
    "        try:",
    "            o.append(str(eval(e, g)))",
    "            k += 1",
    "        except Exception:",
    "            o.append('')",
    "    if k:",
    "        print('\\x1eBL|' + '|'.join(o))",
    "_bl_t = _blm.Timer(3)",
    `_bl_t.init(period=${Math.round(periodMs)}, mode=_blm.Timer.PERIODIC, callback=_bl_tick)`,
    "",
  ].join("\n");
}

/** 타이머 끄기 (준비 코드를 실행한 적이 없어도 오류가 나지 않는다) */
export const TELEMETRY_STOP = "try:\n    _bl_t.deinit()\nexcept Exception:\n    pass\n";

/** 텔레메트리 한 줄의 값들 (빈칸은 null — 아직 그 이름이 없다) */
export type TelemetryFrame = (string | null)[];

/**
 * 보드 출력 조각에서 텔레메트리 줄을 걸러 낸다. 조각은 줄 가운데에서 끊겨 올 수 있어 줄 끝까지 모았다가 본다.
 * push 는 { text: 화면에 보일 글, frames: 걸러 낸 줄들 } 을 돌려준다.
 */
export class TelemetryFilter {
  private carry = "";

  push(chunk: string): { text: string; frames: TelemetryFrame[] } {
    let rest = this.carry + chunk;
    this.carry = "";
    let text = "";
    const frames: TelemetryFrame[] = [];
    for (;;) {
      const at = rest.indexOf(RS);
      if (at < 0) { text += rest; break; }
      text += rest.slice(0, at);
      rest = rest.slice(at);
      const end = rest.indexOf("\n");
      if (end < 0) {
        // 줄 끝이 아직 안 왔다: 텔레메트리 머리가 될 수 있는 동안만 붙잡아 둔다
        const head = rest.slice(0, TELEMETRY_MARK.length);
        if (TELEMETRY_MARK.startsWith(head) && rest.length <= MAX_CARRY) this.carry = rest;
        else text += rest;
        break;
      }
      const line = rest.slice(0, end).replace(/\r$/, "");
      if (line.startsWith(TELEMETRY_MARK)) {
        frames.push(line.slice(TELEMETRY_MARK.length).split("|").map((v) => (v === "" ? null : v)));
        rest = rest.slice(end + 1);
      } else {
        // RS 로 시작하지만 텔레메트리가 아닌 글: 그 글자만 내보내고 이어서 본다
        text += rest[0];
        rest = rest.slice(1);
      }
    }
    return { text, frames };
  }

  /** 붙잡아 둔 조각을 내보낸다 (실행이 끝났을 때) */
  flush(): string {
    const text = this.carry;
    this.carry = "";
    return text;
  }
}

/**
 * 지금 듣고 있는 쪽 (화면에 모형이 떠 있는 동안). 실행하는 쪽(useDevice)이 이것을 보고 준비 코드를 보낸다.
 * onFrame: 값 한 줄이 올 때마다 · onEnd: 그 실행이 끝났을 때 (멈춤 · 오류 포함)
 */
export type TelemetrySession = {
  exprs: readonly string[];
  onFrame(frame: TelemetryFrame): void;
  onEnd?(): void;
  /** 가짜 보드(보드 없이 연습)일 때 보드 대신 값을 지어내는 함수 (t 초). 없으면 가짜 보드에서는 아무것도 보내지 않는다 */
  demo?(t: number): TelemetryFrame;
};

/** 가짜 보드 시연의 길이 · 간격 (밀리초) */
export const DEMO_MS = 12_000;
export const DEMO_TICK_MS = 150;

const sessions = new Set<TelemetrySession>();
const key = (s: TelemetrySession) => s.exprs.join("\n");

/** 듣기 시작한다. 돌려주는 함수를 부르면 그만 듣는다. 여럿이 함께 들을 수 있다 (작은 모형 + 크게 보기 창) */
export function listenTelemetry(next: TelemetrySession): () => void {
  sessions.add(next);
  return () => { sessions.delete(next); };
}

/**
 * 지금 듣는 쪽들을 하나로 묶은 세션 (없으면 null). 식은 가장 먼저 듣기 시작한 쪽의 것을 쓰고,
 * 값 줄은 같은 식을 듣는 모두에게 — 실행 도중에 듣기 시작한 쪽(크게 보기 창을 연 경우)에게도 — 넘긴다.
 */
export function telemetrySession(): TelemetrySession | null {
  const first = sessions.values().next().value;
  if (!first) return null;
  const k = key(first);
  const same = () => [...sessions].filter((s) => key(s) === k);
  return {
    exprs: first.exprs,
    onFrame: (frame) => { for (const s of same()) s.onFrame(frame); },
    onEnd: () => { for (const s of same()) s.onEnd?.(); },
    ...(first.demo ? { demo: first.demo } : {}),
  };
}
