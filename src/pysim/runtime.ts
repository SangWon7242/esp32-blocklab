import type { FromWorker, Op, Snapshot, ToWorker } from "./protocol";
import pysimPy from "./py/__pysim__.py?raw";
import timePy from "./py/time.py?raw";
import machinePy from "./py/machine.py?raw";
import dhtPy from "./py/dht.py?raw";
import gamePy from "./py/oled_game.py?raw";
import ssd1306Py from "./py/ssd1306.py?raw";
import mfrc522Py from "./py/mfrc522_i2c.py?raw";
import rfidPy from "./py/blocklab_rfid.py?raw";
import mpu6050Py from "./py/mpu6050.py?raw";

/*
 * 인터프리터를 돌리는 쪽 (워커 안). MicroPython(WebAssembly)에 가짜 machine · time … 을 넣고 학생 코드를 돌린다.
 *
 * 시간은 둘이다.
 *   now — 화면 속 시간 (tick 이 알려 준다)
 *   vt  — 코드 시간. time.sleep(x) 는 vt 를 x 만큼 앞으로 보낼 뿐이고, 코드가 한 일(Op)에는 그때의 vt 가 적힌다
 * 바꿔 쓴 코드는 줄마다 「기다려야 하나」 를 묻고(due), vt 가 now 보다 앞서 있으면 화면이 따라올 때까지 기다린다(wait).
 * 그래서 반복 안에 sleep 이 없어도 화면이 멈추지 않고, 함수 안의 sleep 도 제때 보인다.
 */

/** 줄 하나가 걸리는 시간 (초). 실물 ESP32 의 MicroPython 과 비슷하게 */
const STEP = 20e-6;
/** 코드가 이만큼 넘게 밀리면(화면이 멈췄다 돌아옴) 밀린 시간은 건너뛴다 */
const LAG = 0.5;
/** 초음파: 쏘는 핀을 이보다 짧게 켰다 끄면 「쏘았다」 로 본다 (초) */
const TRIG_MAX = 1e-3;
/** 한 번에 보내는 print 줄 (넘으면 오래된 것부터 버린다 — 창은 어차피 마지막 몇 줄만 보인다) */
const PRINT_MAX = 120;

const FILES: Record<string, string> = {
  "__pysim__.py": pysimPy,
  "time.py": timePy,
  "machine.py": machinePy,
  "dht.py": dhtPy,
  "ssd1306.py": gamePy + "\n" + ssd1306Py,
  "mfrc522_i2c.py": mfrc522Py,
  "blocklab_rfid.py": rfidPy,
  "mpu6050.py": mpu6050Py,
};

/** 학생 코드보다 먼저: 가짜 모듈 폴더를 맨 앞에 두고, 이미 불려 있던 진짜 time 을 치운다 */
const PRELUDE = [
  "import sys",
  'sys.path.insert(0, "/pysim")',
  'sys.modules.pop("time", None)',
  "import __pysim__",
  "del sys",
].join("\n");

type MicroPython = {
  FS: { mkdir(path: string): void; writeFile(path: string, data: string): void };
  registerJsModule(name: string, module: object): void;
  runPython(code: string): unknown;
  runPythonAsync(code: string): Promise<unknown>;
};
export type LoadMicroPython = (options: { stdout?: (line: string) => void; stderr?: (line: string) => void; linebuffer?: boolean; heapsize?: number; url?: string }) => Promise<MicroPython>;

export function createRuntime(load: () => Promise<LoadMicroPython>, wasmUrl: string | undefined, post: (message: FromWorker) => void) {
  let now = 0;
  let vt = 0;
  let snap: Snapshot = {};
  let cards: Record<string, number[]> = {};
  const watched = new Set<string>();
  let fresh: string[] = [];
  /** 새로 보겠다고 한 값이 있어, 다음 tick 을 받아야 읽을 수 있다 */
  let stale = false;
  let ops: Op[] = [];
  let prints = 0;
  let waiter: (() => void) | null = null;
  /** 답해야 할 tick 번호 (처음은 0) */
  let owed: number | null = 0;
  /** 아직 tick 을 받은 적이 없다 · 실행을 시작한 화면 속 시간 */
  let first = true;
  let began = 0;
  let over = false;
  /** 핀 → 마지막으로 쓴 값 · 켠 때 */
  const level = new Map<number, number>();
  const raised = new Map<number, number>();
  const pwm = new Map<number, string>();
  /** 방금 초음파를 쏜 핀 */
  let shot: { pin: number; at: number } | null = null;

  const take = () => { const out = ops; ops = []; prints = 0; return out; };
  const ack = () => {
    const watch = fresh;
    fresh = [];
    post({ type: "ack", seq: owed ?? -1, ops: take(), watch });
    owed = null;
  };
  const watch = (key: string) => {
    if (watched.has(key)) return;
    watched.add(key);
    fresh.push(key);
    stale = true;
  };

  const host = {
    due(k: number) {
      vt += k * STEP;
      return stale || vt > now;
    },
    wait() {
      if (!stale && vt <= now) return Promise.resolve();
      ack();
      return new Promise<void>((resolve) => { waiter = resolve; });
    },
    sleep(sec: number) { vt += sec; },
    now: () => vt,
    watch,
    get(key: string) {
      const v = snap[key];
      return v === undefined ? null : v;
    },
    write(pin: number, v: number) {
      const bit = v ? 1 : 0;
      if (bit) raised.set(pin, vt);
      else {
        const at = raised.get(pin);
        if (at !== undefined && vt - at < TRIG_MAX) { shot = { pin, at: vt }; watch(`u${pin}`); }
        raised.delete(pin);
      }
      if (level.get(pin) !== bit || pwm.has(pin)) {
        level.set(pin, bit);
        pwm.delete(pin);
        ops.push({ t: vt, k: "w", pin, v: bit });
      }
      // 새로 볼 값이 생겼으면(초음파를 처음 쏨) 다음 줄에서 그 값을 받고 가게 알린다
      return stale;
    },
    pwm(pin: number, f: number, u: number) {
      const key = `${f}:${u}`;
      if (pwm.get(pin) === key) return;
      pwm.set(pin, key);
      level.delete(pin);
      ops.push({ t: vt, k: "p", pin, f, u });
    },
    pwm_off(pin: number) {
      pwm.delete(pin);
      level.delete(pin);
      ops.push({ t: vt, k: "x", pin });
    },
    oled(text: string) {
      ops.push({ t: vt, k: "o", lines: text === "" ? [] : text.split("\n") });
    },
    /** time_pulse_us: 방금 쏜 초음파의 메아리 시간(마이크로초). 쏘지 않았거나 그 핀에 센서가 없으면 -2 */
    pulse(echo: number, timeout: number) {
      const s = shot;
      shot = null;
      if (!s || vt - s.at > 0.05) { vt += timeout * 1e-6; return -2; }
      const cm = snap[`u${s.pin}`];
      const wired = snap[`ue${s.pin}`];
      if (typeof cm !== "number" || (typeof wired === "number" && wired !== echo)) { vt += timeout * 1e-6; return -2; }
      const us = Math.round(cm * 58);
      if (us > timeout) { vt += timeout * 1e-6; return -1; }
      vt += us * 1e-6;
      return us;
    },
  };

  const print = (line: string) => {
    if (prints >= PRINT_MAX) {
      const at = ops.findIndex((o) => o.k === "s");
      if (at >= 0) ops.splice(at, 1);
    } else prints++;
    ops.push({ t: vt, k: "s", line });
  };

  async function run(code: string) {
    let mp: MicroPython;
    try {
      const loadMicroPython = await load();
      mp = await loadMicroPython({ stdout: print, stderr: print, linebuffer: true, heapsize: 2 * 1024 * 1024, ...(wasmUrl ? { url: wasmUrl } : {}) });
      mp.FS.mkdir("/pysim");
      for (const [name, text] of Object.entries(FILES)) mp.FS.writeFile(`/pysim/${name}`, text);
      mp.registerJsModule("_pysim", host);
      mp.runPython(PRELUDE);
    } catch (e) {
      post({ type: "fatal", text: String((e as Error)?.message ?? e) });
      return;
    }
    post({ type: "ready" });
    try {
      await mp.runPythonAsync(code);
      over = true;
      post({ type: "done", ops: take() });
    } catch (e) {
      over = true;
      const err = e as { type?: string; message?: string };
      // sys.exit() · machine.reset() 은 그냥 끝난 것
      if (err?.type === "SystemExit") post({ type: "done", ops: take() });
      else post({ type: "error", ops: take(), text: String(err?.message ?? e), kind: String(err?.type ?? "Error") });
    }
  }

  return function handle(message: ToWorker) {
    if (message.type === "run") {
      now = vt = began = message.t;
      cards = message.cards;
      void run(message.code);
      return;
    }
    if (over) return;
    owed = message.seq;
    now = message.t;
    snap = message.snap;
    const card = snap.card;
    if (typeof card === "string" && card) snap.card = (cards[card] ?? hexBytes(card)).join(",");
    stale = false;
    // 코드는 인터프리터가 준비된 때부터 시작한 셈 (받는 동안 흐른 시간만큼 민다) · 그 뒤로도 크게 밀리면 밀린 시간은 건너뛴다
    if (first) vt += now - began;
    else if (now - vt > LAG) vt = now;
    first = false;
    const wake = waiter;
    if (wake && vt <= now) {
      waiter = null;
      wake();
    } else ack();
  };
}

/** "0x13F0C2AA" → [0x13, 0xF0, 0xC2, 0xAA] */
function hexBytes(card: string): number[] {
  const hex = card.replace(/^0x/i, "").replace(/[^0-9a-f]/gi, "");
  const out: number[] = [];
  for (let i = 0; i + 1 < hex.length; i += 2) out.push(parseInt(hex.slice(i, i + 2), 16));
  return out;
}
