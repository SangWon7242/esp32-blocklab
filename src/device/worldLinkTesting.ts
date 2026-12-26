import { newWorldSession, WorldLinkFilter } from "./worldLink";
import { worldFinal, worldOff, worldPrologue, worldSafe } from "./worldLinkBoard";

/*
 * 시험용 (Node 에서만 — 화면 코드에서 쓰지 않는다): 보드 관찰자를 저장소에 든 MicroPython(WASM, 보드 펌웨어와 같은 1.29 코어)으로 돌린다.
 * machine 은 흉내(가짜 Pin · PWM · ADC · Timer)다. 타이머는 스스로 돌지 않는다 — 시험이 `_bw_tick(None)` 을 불러 한 번씩 돌린다.
 * 가짜 Pin 은 번호마다 상태 하나를 나눠 쓴다 (Pin.gpio[번호] = [방향, 값, 당김]) — `Pin(13, Pin.IN, None)` 을 새로 만들면 13 번이 정말 입력이 됐는지 볼 수 있다.
 * Pin.broken 에 번호를 넣으면 그 핀은 만들 때 오류가 난다 (끄지 못하는 핀).
 * `Pin(…, hold=True)` 는 실물 ESP32 처럼 hold=False 를 주기 전까지 방향 · 값이 바뀌지 않는다. Pin.old = True 면 hold 를 모르는 옛 펌웨어다.
 * PWM.stuck 에 번호를 넣으면 그 핀의 PWM 은 끌 때 오류가 난다. Timer 는 실물처럼 번호마다 하나다 (Timer.hw[번호] = 걸린 콜백).
 * ESP32 의 타이머 · 실제 핀 동작은 실물 보드에서 따로 확인해야 한다.
 */

type MicroPython = { runPython(code: string): unknown };
type Load = (o: { stdout(line: string): void; stderr(line: string): void; linebuffer: boolean }) => Promise<MicroPython>;

export const FAKE_MACHINE = `
import sys
class Pin:
    IN = 1
    OUT = 3
    OPEN_DRAIN = 7
    PULL_UP = 2
    gpio = {}
    broken = []
    old = False
    def __init__(self, id, mode=-1, pull=-1, value=None, **kw):
        if id in Pin.broken:
            raise ValueError("invalid pin")
        if kw and (Pin.old or list(kw) != ['hold']):
            raise TypeError("unexpected keyword argument")
        self.id = id
        self.mode = mode
        g = Pin.gpio.get(id)
        if g is None:
            g = [mode, 0, pull, False]
            Pin.gpio[id] = g
        if 'hold' in kw:
            g[3] = kw['hold']
        elif g[3]:
            return
        if mode != -1:
            g[0] = mode
            g[2] = pull
            if mode == Pin.IN:
                g[1] = 1 if pull == Pin.PULL_UP else 0
        if value is not None:
            g[1] = value
    def value(self, v=None):
        g = Pin.gpio[self.id]
        if v is None:
            return g[1]
        g[1] = 1 if v else 0
    def on(self):
        self.value(1)
    def off(self):
        self.value(0)
class PWM:
    stuck = []
    def __init__(self, pin, freq=0, duty_u16=0):
        self.pin = pin
        self.f = freq
        self.d = duty_u16
        self.dead = False
    def freq(self, f=None):
        if self.dead:
            raise ValueError("deinit")
        if f is None:
            return self.f
        self.f = f
    def duty_u16(self, d=None):
        if self.dead:
            raise ValueError("deinit")
        if d is None:
            return self.d
        self.d = d
    def deinit(self):
        if self.pin.id in PWM.stuck:
            raise ValueError("busy")
        self.dead = True
class ADC:
    ATTN_11DB = 3
    def __init__(self, pin):
        self.pin = pin
        self.raw = 0
    def atten(self, a):
        pass
    def read(self):
        return self.raw
    def read_u16(self):
        return self.raw << 4
class Timer:
    PERIODIC = 1
    made = []
    hw = {}
    def __init__(self, id):
        self.id = id
        self.on = False
        Timer.made.append(self)
    def init(self, period=0, mode=0, callback=None):
        self.on = True
        self.cb = callback
        Timer.hw[self.id] = callback
    def deinit(self):
        self.on = False
        Timer.hw.pop(self.id, None)
class _M:
    Pin = Pin
    PWM = PWM
    ADC = ADC
    Timer = Timer
    echo_us = 870
    def time_pulse_us(self, pin, level, timeout=1000000):
        return _M.echo_us
    def freq(self):
        return 240000000
_real_machine = _M()
sys.modules['machine'] = _real_machine
`;

/** 저장소에 든 MicroPython 을 띄운다. 찍은 줄은 onLine 으로 온다 */
export async function loadMicroPython(onLine: (line: string) => void): Promise<MicroPython> {
  // @ts-expect-error 선언 파일이 없는 받아 둔 파일
  const load = (await import("../../public/blocklab/micropython/micropython.mjs")).loadMicroPython as Load;
  return load({ stdout: onLine, stderr: onLine, linebuffer: true });
}

/** 가짜 machine 을 깔고 준비 코드를 돌린 보드. py(code) 는 코드를 돌리고, 그동안 나온 규약 줄 · 다른 글을 돌려준다 */
export async function board(studentCode: string) {
  const out: string[] = [];
  const mp = await loadMicroPython((l) => out.push(l));
  mp.runPython(FAKE_MACHINE);
  const session = newWorldSession();
  const pro = worldPrologue(session, studentCode);
  if (!pro.code) throw new Error(pro.reason);
  const filter = new WorldLinkFilter();
  filter.expectReady(session);
  mp.runPython(pro.code);
  filter.push(out.map((l) => `${l}\n`).join(""));
  filter.closeReady();
  const py = (code: string) => {
    out.length = 0;
    mp.runPython(code);
    const r = filter.push(out.map((l) => `${l}\n`).join(""));
    return { lines: r.lines, text: r.text, items: r.lines.flatMap((l) => l.items) };
  };
  /** 실행이 끝난 뒤의 정리 — 편집기와 같은 세 걸음 (비상 정지였으면 번호를 준다). off 는 관찰자를 치웠다고 답했는지 */
  const cleanup = (safeToken: string | null) => {
    const a = py(worldFinal());
    if (safeToken) filter.expectSafe(safeToken);
    const b = safeToken ? py(worldSafe(safeToken)) : { lines: [], text: "", items: [] };
    filter.expectReady("off");
    const c = py(worldOff("off"));
    filter.closeReady();
    return { lines: [...a.lines, ...b.lines, ...c.lines], text: a.text + b.text + c.text, items: [...a.items, ...b.items, ...c.items], off: filter.ready === true };
  };
  return { py, cleanup, session, filter, proLength: pro.code.length };
}

