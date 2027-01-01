import { describe, expect, it } from "vitest";
import { TelemetryFilter } from "./telemetry";
import { listenWorldLink, parseWorldLine, worldLinkEmit, WorldLinkFilter, type WireItem, type WireLine, type WorldLinkStart } from "./worldLink";
import { worldCleanup, worldOff, worldPrologue } from "./worldLinkBoard";
import { board, FAKE_MACHINE, loadMicroPython } from "./worldLinkTesting";

/*
 * 보드 관찰자: 준비 코드를 저장소에 든 MicroPython(WASM, 보드 펌웨어와 같은 1.29 코어)으로 실제로 돌려 본다.
 * machine 은 흉내(가짜 Pin · PWM · ADC)다 — ESP32 의 타이머 · 실제 핀 동작은 실물 보드에서 따로 확인해야 한다.
 */

const find = <K extends WireItem["k"]>(items: WireItem[], k: K, pin?: number) =>
  items.find((i): i is Extract<WireItem, { k: K }> => i.k === k && (pin === undefined || ("pin" in i && i.pin === pin)));

describe("규약 줄 읽기", () => {
  it("항목마다 값으로 읽는다", () => {
    const line = parseWorldLine("1|ab12cd|7|123456|o13=1;i14=0;p4=50,4915;a34=2710;u12=870;h27=24,45;n5=255,0,10;t=AUTO%0ADOOR;c4=312;p25=x");
    expect(line).toMatchObject({ v: 1, session: "ab12cd", seq: 7, boardMs: 123456 });
    expect(line!.items).toEqual([
      { k: "o", pin: 13, value: 1 }, { k: "i", pin: 14, value: 0 }, { k: "p", pin: 4, freq: 50, duty: 4915 }, { k: "a", pin: 34, value: 2710 },
      { k: "u", pin: 12, us: 870 }, { k: "h", pin: 27, temp: 24, humidity: 45 }, { k: "n", pin: 5, rgb: [255, 0, 10] }, { k: "t", text: "AUTO\nDOOR" },
      { k: "c", pin: 4, value: 312 }, { k: "p", pin: 25, off: true },
    ]);
  });

  it("판 번호가 다르거나 모양이 틀린 줄은 버린다", () => {
    expect(parseWorldLine("2|ab12cd|1|10|o13=1")).toBeNull();
    expect(parseWorldLine("1|ab12cd|x|10|o13=1")).toBeNull();
    expect(parseWorldLine("1|AB|1|10|o13=1")).toBeNull();
    expect(parseWorldLine("1|ab12cd|1|10")).toBeNull();
  });

  it("틀린 항목은 그 항목만 버린다 — 글을 코드로 실행하지 않는다", () => {
    const line = parseWorldLine("1|ab12cd|1|10|o13=2;o99=1;p4=50;zz=1;a34=abc;t=<script>;i14=1;__import__('os')");
    // 글 항목은 글자 그대로의 글일 뿐이다 (화면에 글로만 적는다)
    expect(line!.items).toEqual([{ k: "t", text: "<script>" }, { k: "i", pin: 14, value: 1 }]);
  });

  it("빈 줄은 살아 있다는 표시다", () => {
    expect(parseWorldLine("1|ab12cd|3|500|")!.items).toEqual([]);
  });
});

describe("걸러 내기", () => {
  it("학생이 찍은 글 사이에 낀 규약 줄을 빼낸다 (조각이 끊겨 와도)", () => {
    const f = new WorldLinkFilter();
    const whole = "hello\n\x1eBW|1|ab12cd|1|10|o13=1\nworld \x1eBW|1|ab12cd|2|20|i14=0\n42\n";
    let text = "";
    const lines: WireLine[] = [];
    for (let i = 0; i < whole.length; i += 3) {
      const r = f.push(whole.slice(i, i + 3));
      text += r.text;
      lines.push(...r.lines);
    }
    expect(text + f.flush()).toBe("hello\nworld 42\n");
    expect(lines.map((l) => l.seq)).toEqual([1, 2]);
  });

  it("옛 실물 따라가기 줄(BL)은 건드리지 않고, 두 걸러 내기를 이어 써도 된다", () => {
    const w = new WorldLinkFilter(), t = new TelemetryFilter();
    const a = w.push("a\n\x1eBL|1|2\n\x1eBW|1|ab12cd|1|10|o2=1\nb\n");
    const b = t.push(a.text);
    expect(a.lines).toHaveLength(1);
    expect(b.frames).toEqual([["1", "2"]]);
    expect(b.text).toBe("a\nb\n");
  });

  it("모양이 틀린 규약 줄은 화면에도 보이지 않고 센다", () => {
    const f = new WorldLinkFilter();
    const r = f.push("\x1eBW|9|bad\nok\n");
    expect(r.text).toBe("ok\n");
    expect(f.dropped).toBe(1);
  });

  it("비상 정지의 답은 기다리던 번호일 때만 받는다 — 학생 코드가 찍은 글은 답이 아니다", () => {
    const f = new WorldLinkFilter();
    // 실행 중에 학생 코드가 찍었다: 아직 아무것도 기다리지 않는다
    f.push("\x1eBW-SAFE\n\x1eBW-SAFE|k3y9aa|4|-\n");
    expect(f.safe).toBeUndefined();
    // 실행이 끝난 뒤 새 번호로 기다린다. 다른 번호(지난 실행 · 흉내)는 받지 않는다
    f.expectSafe("n7w2qq");
    f.push("\x1eBW-SAFE|k3y9aa|4|-\n");
    expect(f.safe).toBeUndefined();
    f.push("\x1eBW-SAFE|n7w2qq|3|-\n");
    expect(f.safe).toEqual({ done: 3, failed: [] });
    // 같은 답이 또 와도 바뀌지 않는다
    f.push("\x1eBW-SAFE|n7w2qq|9|-\n");
    expect(f.safe).toEqual({ done: 3, failed: [] });
  });

  it("비상 정지의 답: 끄지 못한 핀을 알리고, 관찰자가 없었으면 못 했다고 한다", () => {
    const f = new WorldLinkFilter();
    f.expectSafe("aa11bb");
    f.push("\x1eBW-SAFE|aa11bb|2|4,26\n");
    expect(f.safe).toEqual({ done: 2, failed: [4, 26] });
    f.expectSafe("cc22dd");
    expect(f.safe).toBeUndefined();
    f.push("\x1eBW-SAFE|cc22dd|x|-\n");
    expect(f.safe).toBeNull();
  });

  it("준비 답도 기다리는 동안에만, 그 세션의 것만 받는다", () => {
    const f = new WorldLinkFilter();
    f.push("\x1eBW-READY|ab12cd\n");
    expect(f.ready).toBeUndefined();
    f.expectReady("ab12cd");
    f.push("\x1eBW-READY|zz99zz\n");
    expect(f.ready).toBeUndefined();
    f.push("\x1eBW-READY|ab12cd\n");
    expect(f.ready).toBe(true);
    const g = new WorldLinkFilter();
    g.expectReady("ab12cd");
    g.push("\x1eBW-FAIL|ab12cd\n");
    expect(g.ready).toBe(false);
    const h = new WorldLinkFilter();
    h.expectReady("ab12cd");
    h.closeReady();
    h.push("\x1eBW-READY|ab12cd\n");
    expect(h.ready).toBeUndefined();
  });

  it("규약 줄이 아닌 글은 \\x1eBW 로 시작해도 그대로 보인다", () => {
    const f = new WorldLinkFilter();
    expect(f.push("\x1eBWX hello\n\x1eBW\nnext\n").text).toBe("\x1eBWX hello\n\x1eBW\nnext\n");
    expect(f.dropped).toBe(0);
  });

  it("잘린 줄 뒤에 온 온전한 줄은 살린다 (새 줄머리부터 다시 맞춘다)", () => {
    const f = new WorldLinkFilter();
    const r = f.push("\x1eBW|1|ab12cd|1|10|o13\x1eBW|1|ab12cd|2|20|o13=1\nafter\n");
    expect(r.lines.map((l) => l.seq)).toEqual([2]);
    expect(r.text).toBe("after\n");
    expect(f.dropped).toBe(1);
  });

  it("너무 긴 줄은 규약 줄로 보지 않는다 (한 번에 와도 · 끊겨 와도)", () => {
    const long = `\x1eBW|1|ab12cd|1|10|t=${"A".repeat(900)}\n`;
    const f = new WorldLinkFilter();
    const r = f.push(long);
    expect(r.lines).toHaveLength(0);
    expect(r.text).toBe(long);
    const g = new WorldLinkFilter();
    let text = "", lines = 0;
    for (let i = 0; i < long.length; i += 50) { const part = g.push(long.slice(i, i + 50)); text += part.text; lines += part.lines.length; }
    expect(lines).toBe(0);
    expect(text + g.flush()).toBe(long);
  });

  it("OLED 글: %가 아주 많이 든 긴 글도 바로 읽거나 버린다", () => {
    const t0 = Date.now();
    expect(parseWorldLine(`1|ab12cd|1|10|t=${"%4".repeat(280)}`)!.items).toEqual([]);
    expect(parseWorldLine(`1|ab12cd|1|10|t=${"%41".repeat(180)}`)!.items).toEqual([{ k: "t", text: "A".repeat(180) }]);
    expect(Date.now() - t0).toBeLessThan(200);
  });
});

describe("듣는 쪽", () => {
  it("도는 중에 듣기 시작하면 지금 실행을 알려 준다 (끝난 뒤에는 알리지 않는다)", () => {
    worldLinkEmit.start({ session: "ab12cd", fake: false, linked: true });
    const got: WorldLinkStart[] = [];
    const off = listenWorldLink({ onStart: (i) => got.push(i), onLine: () => {} });
    expect(got).toEqual([{ session: "ab12cd", fake: false, linked: true, resumed: true }]);
    off();
    worldLinkEmit.end({ stopped: false, error: false, safeAsked: false, safe: null });
    const later: WorldLinkStart[] = [];
    listenWorldLink({ onStart: (i) => later.push(i), onLine: () => {} })();
    expect(later).toEqual([]);
  });
});

describe("준비 코드", () => {
  it("관찰자를 붙일 수 없는 코드는 이유를 알린다", () => {
    expect(worldPrologue("abc123", "from machine import *\n").code).toBeNull();
    expect(worldPrologue("abc123", "from machine import Pin, Timer\nt = Timer(3)\n").code).toBeNull();
    expect(worldPrologue("abc123", "from machine import Pin\n").code).toContain("_bw_tick");
  });

  it("쓰는 모듈의 대리만 넣는다", () => {
    const plain = worldPrologue("abc123", "from machine import Pin\n").code!;
    expect(plain).not.toContain("ssd1306");
    expect(plain).not.toContain("dht");
    expect(worldPrologue("abc123", "import dht\n").code).toContain("_bw_dh");
    expect(worldPrologue("abc123", "import ssd1306\n").code).toContain("_bw_ol");
  });
});

describe("보드에서 돌려 보기 (MicroPython)", () => {
  const AUTO_DOOR = [
    "from machine import Pin, PWM, ADC, time_pulse_us",
    "led = Pin(26, Pin.OUT)",
    "button = Pin(14, Pin.IN, Pin.PULL_UP)",
    "trig = Pin(13, Pin.OUT)",
    "echo = Pin(12, Pin.IN)",
    "servo = PWM(Pin(4))",
    "servo.freq(50)",
    "servo.duty_u16(1638)",
    "light = ADC(Pin(34))",
    "light.atten(ADC.ATTN_11DB)",
  ].join("\n");

  it("학생 코드는 진짜 객체를 받고, 관찰자는 그 값을 줄로 보낸다", async () => {
    const b = await board(AUTO_DOOR);
    b.py(AUTO_DOOR);
    // 감싼 객체가 아니라 진짜 Pin · PWM · ADC 다 (다른 기능에 넘겨도 된다)
    expect(b.py("print(type(led) is _real_machine.Pin, type(servo) is _real_machine.PWM, type(light) is _real_machine.ADC, Pin.OUT)").text).toBe("True True True 3\n");
    const first = b.py("_bw_tick(None)");
    expect(first.lines).toHaveLength(1);
    expect(first.lines[0].session).toBe(b.session);
    expect(find(first.items, "o", 26)).toMatchObject({ value: 0 });
    expect(find(first.items, "i", 14)).toMatchObject({ value: 1 });
    expect(find(first.items, "p", 4)).toMatchObject({ freq: 50, duty: 1638 });
    expect(find(first.items, "a", 34)).toMatchObject({ value: 0 });
    // PWM 이 쓰는 핀은 디지털 값으로 보내지 않는다
    expect(find(first.items, "o", 4)).toBeUndefined();
    expect(find(first.items, "i", 4)).toBeUndefined();
  });

  it("바뀐 값만 보내고, 다섯 번에 한 번은 모두 보낸다", async () => {
    const b = await board(AUTO_DOOR);
    b.py(AUTO_DOOR);
    b.py("_bw_tick(None)");
    expect(b.py("_bw_tick(None)").lines).toHaveLength(0);
    const changed = b.py("led.value(1)\nservo.duty_u16(1638 + 180 * 36)\nlight.raw = 2710\n_bw_tick(None)");
    expect(changed.items).toEqual([{ k: "o", pin: 26, value: 1 }, { k: "p", pin: 4, freq: 50, duty: 8118 }, { k: "a", pin: 34, value: 2710 }]);
    // 작은 흔들림(12 이하)은 보내지 않는다
    expect(b.py("light.raw = 2716\n_bw_tick(None)").lines).toHaveLength(0);
    const full = b.py("_bw_tick(None)");
    expect(full.items.map((i) => i.k).sort()).toEqual(["a", "i", "i", "o", "o", "p"]);
    const seqs = [...changed.lines, ...full.lines].map((l) => l.seq);
    expect(seqs).toEqual([...seqs].sort((x, y) => x - y));
  });

  it("초음파: time_pulse_us 가 돌려준 시간을 새로 잴 때마다 보낸다", async () => {
    const b = await board(AUTO_DOOR);
    b.py(AUTO_DOOR);
    b.py("_bw_tick(None)");
    const r = b.py("t = time_pulse_us(echo, 1, 30000)\nprint(t)\n_bw_tick(None)");
    expect(r.text).toBe("870\n");
    expect(find(r.items, "u", 12)).toMatchObject({ us: 870 });
    expect(find(b.py("_bw_tick(None)").items, "u")).toBeUndefined();
    b.py("_real_machine.__class__.echo_us = -1");
    expect(find(b.py("time_pulse_us(echo, 1, 30000)\n_bw_tick(None)").items, "u", 12)).toMatchObject({ us: -1 });
  });

  it("PWM 을 끄면 껐다고 알린다", async () => {
    const b = await board(AUTO_DOOR);
    b.py(AUTO_DOOR);
    b.py("_bw_tick(None)");
    expect(find(b.py("servo.deinit()\n_bw_tick(None)").items, "p", 4)).toEqual({ k: "p", pin: 4, off: true });
  });

  it("끄면 타이머가 멈추고 machine 이 제자리로 돌아온다", async () => {
    const b = await board(AUTO_DOOR);
    b.py(AUTO_DOOR);
    expect(b.py("import sys\nprint(sys.modules['machine'] is _real_machine, _real_machine.Timer.made[-1].on)").text).toBe("False True\n");
    b.cleanup(null);
    expect(b.py("print(sys.modules['machine'] is _real_machine, _real_machine.Timer.made[-1].on)").text).toBe("True False\n");
    // 두 번 꺼도, 준비 코드를 다시 돌려도 된다
    b.cleanup(null);
    b.py(worldPrologue("zz9900", AUTO_DOOR).code!);
    expect(b.py("print(sys.modules['machine'] is _real_machine)").text).toBe("False\n");
  });

  it("준비가 끝나면 놓았다고 답한다. 가운데에서 실패하면 되돌리고 실패했다고 답한다", async () => {
    const b = await board(AUTO_DOOR);
    expect(b.filter.ready).toBe(true);
    b.cleanup(null);
    // 타이머를 켜지 못하는 보드: machine 을 제자리에 두고, 타이머도 남기지 않는다
    b.py("def _no(self, period=0, mode=0, callback=None):\n    raise OSError('busy')\n_real_machine.Timer.init = _no");
    b.filter.expectReady("zz9900");
    const r = b.py(worldPrologue("zz9900", AUTO_DOOR).code!);
    expect(r.text).toBe("");
    expect(b.filter.ready).toBe(false);
    expect(b.py("import sys\nprint(sys.modules['machine'] is _real_machine)").text).toBe("True\n");
    // 그 뒤의 학생 코드는 진짜 machine 으로 그대로 돈다
    expect(b.py(`${AUTO_DOOR}\nled.value(1)\nprint(led.value())`).text).toBe("1\n");
  });

  it("비상 정지 뒤: PWM 을 끄고 장부의 모든 핀을 당김 없는 입력으로 돌린 다음, 몇 개를 껐는지 답한다", async () => {
    const b = await board(AUTO_DOOR);
    b.py(AUTO_DOOR);
    b.py("led.value(1)");
    const r = b.cleanup("n7w2qq");
    expect(r.text).toBe("");
    // 26(LED) · 14(버튼) · 13(Trig) · 12(Echo) · 4(서보) · 34(조도)
    expect(b.filter.safe).toEqual({ done: 6, failed: [] });
    expect(b.py("print(servo.dead)").text).toBe("True\n");
    // 정말 입력이 됐다: 방향이 IN, 당김은 없음(None), 값은 0
    expect(b.py("P = _real_machine.Pin\nprint([P.gpio[n][0] == P.IN and P.gpio[n][2] is None for n in (26, 13, 4, 14)], P.gpio[26][1])").text).toBe("[True, True, True, True] 0\n");
    // 관찰자도 치웠다
    expect(b.py("import sys\nprint(sys.modules['machine'] is _real_machine)").text).toBe("True\n");
  });

  it("비상 정지: 만든 뒤 init() 으로 출력이 된 핀도 입력으로 돌린다. 끄지 못한 핀은 번호를 알린다", async () => {
    const b = await board(AUTO_DOOR);
    b.py("from machine import Pin\nrelay = Pin(23)\nled = Pin(26, Pin.OUT)\nP = _real_machine.Pin\nP.gpio[23][0] = P.OUT\nP.gpio[23][1] = 1\nP.broken.append(26)");
    b.cleanup("aa11bb");
    expect(b.filter.safe).toEqual({ done: 1, failed: [26] });
    expect(b.py("print(P.gpio[23][0] == P.IN, P.gpio[23][1])").text).toBe("True 0\n");
  });

  it("비상 정지: 실행 중에 학생 코드가 답을 흉내 내도 속지 않는다", async () => {
    const b = await board(AUTO_DOOR);
    b.py(AUTO_DOOR);
    const faked = b.py("print('\\x1eBW-SAFE')\nprint('\\x1eBW-SAFE|n7w2qq|6|-')");
    expect(b.filter.safe).toBeUndefined();
    // 기다리지 않을 때 온 것은 답이 아니다: 학생이 찍은 글이므로 그대로 보인다
    expect(faked.text).toBe("\x1eBW-SAFE\n\x1eBW-SAFE|n7w2qq|6|-\n");
    b.cleanup("zz88yy");
    expect(b.filter.safe).toEqual({ done: 6, failed: [] });
  });

  it("비상 정지: 관찰자가 없는 보드에서는 못 했다고 답한다", async () => {
    const out: string[] = [];
    const mp = await loadMicroPython((l) => out.push(l));
    mp.runPython(FAKE_MACHINE);
    const f = new WorldLinkFilter();
    f.expectSafe("aa11bb");
    mp.runPython(worldCleanup("aa11bb"));
    f.push(out.map((l) => `${l}\n`).join(""));
    expect(f.safe).toBeNull();
  });

  it("실행이 끝나면 마지막 값을 한 번 더 보낸다 (0.1초보다 짧게 끝난 코드도 보인다)", async () => {
    const b = await board(AUTO_DOOR);
    // 타이머가 한 번도 돌기 전에 끝났다
    b.py(`${AUTO_DOOR}\nled.value(1)`);
    const last = b.cleanup(null);
    expect(find(last.items, "o", 26)).toMatchObject({ value: 1 });
    expect(find(last.items, "p", 4)).toMatchObject({ freq: 50, duty: 1638 });
  });

  it("초음파: 줄 하나가 빠져도 1초 안에 잰 값은 모두 보낼 때 다시 보낸다", async () => {
    const b = await board(AUTO_DOOR);
    b.py(AUTO_DOOR);
    b.py("time_pulse_us(echo, 1, 30000)\n_bw_tick(None)");
    const next = [2, 3, 4, 5].map(() => b.py("_bw_tick(None)"));
    expect(next.slice(0, 3).some((r) => find(r.items, "u"))).toBe(false);
    expect(find(next[3].items, "u", 12)).toMatchObject({ us: 870 });
  });

  it("관찰자가 고장 나도 학생 코드는 멈추지 않는다", async () => {
    const b = await board(AUTO_DOOR);
    b.py(AUTO_DOOR);
    const r = b.py("led.value = None\n_bw_tick(None)\nprint('still running')");
    expect(r.text).toBe("still running\n");
  });

  it("OLED 글을 보낸다 (ssd1306 을 쓰는 코드만)", async () => {
    const code = "import ssd1306\noled = ssd1306.SSD1306_I2C(128, 64, None)\n";
    const out: string[] = [];
    const mp = await loadMicroPython((l) => out.push(l));
    mp.runPython(FAKE_MACHINE);
    mp.runPython([
      "class _O:",
      "    def __init__(self, w, h, i2c):",
      "        self.shown = 0",
      "    def fill_rect(self, x, y, w, h, c):",
      "        pass",
      "    def text(self, s, x, y, c=1):",
      "        pass",
      "    def fill(self, c):",
      "        pass",
      "    def show(self):",
      "        self.shown += 1",
      "class _S:",
      "    SSD1306_I2C = _O",
      "sys.modules['ssd1306'] = _S()",
    ].join("\n"));
    mp.runPython(worldPrologue("abc123", code + "# fill_rect").code!);
    mp.runPython(`${code}oled.fill(0)\noled.text('DOOR OPEN', 0, 20)\noled.text('12 cm', 0, 36)\noled.show()\n_bw_tick(None)\nprint(oled.shown)`);
    const f = new WorldLinkFilter();
    f.expectReady("abc123");
    const r = f.push(out.map((l) => `${l}\n`).join(""));
    expect(f.ready).toBe(true);
    expect(r.text).toBe("1\n");
    out.length = 0;
    mp.runPython("oled.fill(0)\noled.fill_rect(25, 12, 25, 12, 1)\noled.fill_rect(50, 48, 25, 12, 1)\noled.show()\n_bw_tick(None)\nprint(oled.shown)");
    const frame = f.push(out.map(l => l + "\n").join(""));
    expect(frame.text).toBe("2\n");
    expect(find(frame.lines.flatMap(l => l.items), "t")).toEqual({k:"t", text: ". . . . .\n. # . . .\n. . . . .\n. . . . .\n. . @ . ."});
    expect(find(r.lines.flatMap((l) => l.items), "t")).toEqual({ k: "t", text: "DOOR OPEN\n12 cm" });
  });

  it("자이로 센서: 학생 코드가 읽은 각도만 보낸다 (타이머가 센서를 따로 읽지 않는다)", async () => {
    const code = "import mpu6050\ngyro = mpu6050.MPU6050(None)\n";
    const out: string[] = [];
    const mp = await loadMicroPython((l) => out.push(l));
    mp.runPython(FAKE_MACHINE);
    mp.runPython([
      "class _G:",
      "    reads = 0",
      "    def __init__(self, i2c, addr=0x68):",
      "        self.last = None",
      "    def tilt(self):",
      "        _G.reads += 1",
      "        self.last = (30, -5)",
      "        return 30",
      "class _S:",
      "    MPU6050 = _G",
      "sys.modules['mpu6050'] = _S()",
    ].join("\n"));
    mp.runPython(worldPrologue("abc123", code).code!);
    const f = new WorldLinkFilter();
    f.expectReady("abc123");
    const step = (py: string) => { out.length = 0; mp.runPython(py); return f.push(out.map((l) => `${l}\n`).join("")); };
    expect(find(step(`${code}_bw_tick(None)`).lines.flatMap((l) => l.items), "g")).toBeUndefined();
    const r = step("gyro.tilt()\n_bw_tick(None)\n_bw_tick(None)\nprint(_G.reads)");
    expect(r.text).toBe("1\n");
    expect(r.lines.flatMap((l) => l.items).filter((x) => x.k === "g")).toEqual([{ k: "g", pitch: 30, roll: -5 }]);
  });

  it("준비 코드는 한 번에 보낼 만한 크기다", async () => {
    const b = await board("import dht\nimport ssd1306\nimport neopixel\nimport mpu6050\nfrom machine import Pin\n");
    // 256바이트씩 10ms 간격으로 보낸다: 9000자면 0.4초 안쪽이다
    expect(b.proLength).toBeLessThan(10000);
  });

  it("비상 정지: 붙잡아 둔 핀(hold=True)은 풀고 입력으로 돌린다. hold 를 모르는 옛 펌웨어에서도 된다", async () => {
    const b = await board(AUTO_DOOR);
    b.py("from machine import Pin\nrelay = Pin(19, Pin.OUT, value=1, hold=True)\nP = _real_machine.Pin");
    // 붙잡아 둔 동안에는 그냥 입력으로 만들어도 바뀌지 않는다 (실물 ESP32 와 같다)
    expect(b.py("P(19, P.IN, None)\nprint(P.gpio[19][0] == P.OUT, P.gpio[19][1])").text).toBe("True 1\n");
    b.cleanup("aa11bb");
    expect(b.filter.safe).toEqual({ done: 1, failed: [] });
    expect(b.py("print(P.gpio[19][0] == P.IN, P.gpio[19][1], P.gpio[19][3])").text).toBe("True 0 False\n");
    const old = await board(AUTO_DOOR);
    old.py(`${AUTO_DOOR}\nled.value(1)\n_real_machine.Pin.old = True`);
    old.cleanup("bb22cc");
    expect(old.filter.safe).toEqual({ done: 6, failed: [] });
    expect(old.py("P = _real_machine.Pin\nprint(P.gpio[26][0] == P.IN)").text).toBe("True\n");
  });

  it("비상 정지: PWM 을 끄지 못한 핀은 껐다고 세지 않는다", async () => {
    const b = await board(AUTO_DOOR);
    b.py(`${AUTO_DOOR}\n_real_machine.PWM.stuck.append(4)`);
    b.cleanup("aa11bb");
    expect(b.filter.safe).toEqual({ done: 5, failed: [4] });
  });

  it("치우기: 학생 코드가 _bw_off 를 바꿔 놓아도 machine 과 타이머는 제자리로 돌아오고, 치웠다고 답한다", async () => {
    const b = await board(AUTO_DOOR);
    b.py(`${AUTO_DOOR}\n_bw_off = None`);
    const r = b.cleanup(null);
    expect(r.off).toBe(true);
    expect(b.py("import sys\nprint(sys.modules['machine'] is _real_machine, 3 in _real_machine.Timer.hw)").text).toBe("True False\n");
    // 관찰자가 없는 보드에 보내도 오류 없이 답한다
    const out: string[] = [];
    const mp = await loadMicroPython((l) => out.push(l));
    mp.runPython(FAKE_MACHINE);
    mp.runPython(worldOff("zz11yy"));
    expect(out).toEqual(["\x1eBW-READY|zz11yy"]);
  });

  it("학생 코드가 별칭으로 같은 타이머(3)를 만들면 관찰자가 타이머를 내준다 (장부는 남아 비상 정지는 된다)", async () => {
    const b = await board(AUTO_DOOR);
    b.py(`${AUTO_DOOR}\nled.value(1)`);
    const r = b.py("from machine import Timer as T\nn = 3\nmine = T(n)\nmine.init(period=500, mode=T.PERIODIC, callback=lambda t: None)\nprint(_bw_t is None, mine.on)");
    expect(r.text).toBe("True True\n");
    // 비상 정지는 장부대로 끄고, 학생의 타이머도 끈다 (콜백이 끈 출력을 다시 켜지 않게)
    b.cleanup("aa11bb");
    expect(b.filter.safe).toEqual({ done: 6, failed: [] });
    expect(b.py("print(mine.on)").text).toBe("False\n");
    // 다른 번호의 타이머는 건드리지 않는다 (보드를 새로 띄운다 — 시험용 인터프리터는 한 번에 하나만 쓴다)
    const c = await board(AUTO_DOOR);
    expect(c.py("from machine import Timer as T\nother = T(1)\nprint(_bw_t is None)").text).toBe("False\n");
  });

  it("그냥 끝난 실행(비상 정지가 아님)은 학생의 타이머를 끄지 않는다", async () => {
    const b = await board(AUTO_DOOR);
    b.py(`${AUTO_DOOR}\nfrom machine import Timer\nmine = Timer(1)\nmine.init(period=500, mode=Timer.PERIODIC, callback=lambda t: None)`);
    b.cleanup(null);
    expect(b.py("print(mine.on)").text).toBe("True\n");
  });

  it("비상 정지: 학생의 타이머 콜백이 릴레이를 다시 켜지 못한다", async () => {
    const b = await board(AUTO_DOOR);
    b.py("from machine import Pin, Timer as T\nrelay = Pin(23, Pin.OUT)\ndef again(t):\n    Pin(23, Pin.OUT, value=1)\nmine = T(0)\nmine.init(period=200, mode=T.PERIODIC, callback=again)");
    b.cleanup("aa11bb");
    expect(b.filter.safe).toEqual({ done: 1, failed: [] });
    // 타이머가 꺼졌으므로 하드웨어가 부를 콜백이 없다
    expect(b.py("P = _real_machine.Pin\nprint(0 in _real_machine.Timer.hw, P.gpio[23][0] == P.IN)").text).toBe("False True\n");
  });

  it("같은 번호의 타이머를 몇 번을 만들어도 다른 타이머를 놓치지 않는다", async () => {
    const b = await board(AUTO_DOOR);
    b.py("from machine import Pin, Timer\nfor _ in range(40):\n    t0 = Timer(0)\nmine = Timer(1)\nmine.init(period=200, mode=Timer.PERIODIC, callback=lambda t: None)\nled = Pin(13, Pin.OUT, value=1)");
    b.cleanup("aa11bb");
    expect(b.filter.safe).toEqual({ done: 1, failed: [] });
    expect(b.py("print(mine.on)").text).toBe("False\n");
  });

  it("학생 코드가 예외 이름(Exception · TypeError)을 변수로 써도 비상 정지가 끝까지 간다", async () => {
    const b = await board(AUTO_DOOR);
    // PWM 을 끄다 실패해도(예외를 잡아야 한다) 다른 핀(릴레이)은 놓는다
    b.py("from machine import Pin, PWM\nrelay = Pin(23, Pin.OUT, value=1)\nbz = PWM(Pin(5), freq=440, duty_u16=32768)\n_real_machine.PWM.stuck = [5]\nException = 1\nTypeError = 2");
    b.cleanup("aa11bb");
    expect(b.filter.safe).toEqual({ done: 1, failed: [5] });
    expect(b.py("P = _real_machine.Pin\nprint(P.gpio[23][0] == P.IN)").text).toBe("True\n");
  });

  it("예외 이름을 가린 채 끝난 실행도 마지막 값 보내기 · 치우기가 오류 없이 끝난다", async () => {
    const b = await board(AUTO_DOOR);
    b.py("from machine import Pin\nled = Pin(13, Pin.OUT, value=1)\nException = 1\nImportError = 2\ndel _bw_final");
    const r = b.cleanup(null);
    expect(r.text).not.toMatch(/Traceback|Error/);
    expect(r.off).toBe(true);
  });

  it("서보로 쓰던 핀을 오픈 드레인 출력으로 다시 만들면 서보 명령이 사라진다", async () => {
    const b = await board(AUTO_DOOR);
    b.py("from machine import Pin, PWM\ns = PWM(Pin(4), freq=50)\ns.duty_u16(4878)");
    expect(find(b.py("_bw_tick(None)").items, "p", 4)).toBeTruthy();
    b.py("s.deinit()\np = Pin(4, Pin.OPEN_DRAIN, value=1)");
    const items = b.py("_bw_tick(None)").items;
    expect(find(items, "o", 4)).toMatchObject({ value: 1 });
    expect(find(items, "p", 4)).toBeFalsy();
  });

  it("출력 핀 → 서보 → 같은 값의 출력 핀: 값이 같아도 다시 보낸다 (월드가 서보 명령을 지울 수 있게)", async () => {
    const b = await board(AUTO_DOOR);
    b.py("from machine import Pin, PWM\np = Pin(4, Pin.OUT, value=1)");
    expect(find(b.py("_bw_tick(None)").items, "o", 4)).toMatchObject({ value: 1 });
    b.py("s = PWM(Pin(4), freq=50)\ns.duty_u16(4878)");
    expect(find(b.py("_bw_tick(None)").items, "p", 4)).toBeTruthy();
    b.py("s.deinit()\np = Pin(4, Pin.OUT, value=1)");
    expect(find(b.py("_bw_tick(None)").items, "o", 4)).toMatchObject({ value: 1 });
  });

  it("학생 코드가 내장 함수 이름(id · list · str · len …)을 변수로 써도 핀을 놓치지 않는다", async () => {
    const b = await board(AUTO_DOOR);
    b.py("id = 1\nlist = [1, 2]\nstr = 'x'\nlen = 3\nint = 5\nsorted = 0\nset = 0\nprint_ = 0\nfrom machine import Pin\nled = Pin(13, Pin.OUT, value=1)");
    const tick = b.py("_bw_tick(None)");
    expect(find(tick.items, "o", 13)).toMatchObject({ value: 1 });
    b.cleanup("aa11bb");
    expect(b.filter.safe).toEqual({ done: 1, failed: [] });
    expect(b.py("P = _real_machine.Pin\nprint(P.gpio[13][0] == P.IN)").text).toBe("True\n");
  });

  it("장부에 적지 못한 핀이 있으면 비상 정지의 답에 그렇다고 싣는다", async () => {
    const b = await board(AUTO_DOOR);
    b.py("from machine import Pin\nled = Pin(13, Pin.OUT)\n_bw_q[3] = 1");
    b.cleanup("aa11bb");
    expect(b.filter.safe).toEqual({ done: 1, failed: [], missed: true });
  });

  it("PWM 을 끄고 같은 핀을 출력 핀으로 다시 만들면, 그 뒤로는 출력 값만 보낸다 (「꺼진 PWM」 을 다시 보내지 않는다)", async () => {
    const b = await board(AUTO_DOOR);
    b.py(AUTO_DOOR);
    b.py("servo.deinit()\n_bw_tick(None)");
    b.py("from machine import Pin\nout4 = Pin(4, Pin.OUT)\nout4.value(1)");
    const items = [1, 2, 3, 4, 5].flatMap(() => b.py("_bw_tick(None)").items);
    expect(find(items, "o", 4)).toMatchObject({ value: 1 });
    expect(find(items, "p", 4)).toBeUndefined();
  });

  it("마지막 값을 보낸 뒤에는 타이머가 늦게 불러도 더 보내지 않는다", async () => {
    const b = await board(AUTO_DOOR);
    b.py(`${AUTO_DOOR}\nled.value(1)`);
    expect(b.py("_bw_final()").lines).toHaveLength(1);
    expect(b.py("led.value(0)\n_bw_tick(None)\n_bw_tick(None)").lines).toHaveLength(0);
    expect(b.py("print(3 in _real_machine.Timer.hw)").text).toBe("False\n");
  });
});

describe("거르개: 학생이 찍은 글은 잃지 않는다", () => {
  it("기다리지 않은 시스템 답 모양의 줄은 글로 내보낸다. 잘린 값 줄만 버린다", () => {
    const f = new WorldLinkFilter();
    expect(f.push("\x1eBW-READY|hello\n\x1eBW-FAIL|x\n").text).toBe("\x1eBW-READY|hello\n\x1eBW-FAIL|x\n");
    expect(f.push("\x1eBW|1|ab12cd|x\nok\n")).toMatchObject({ text: "ok\n", lines: [] });
    expect(f.dropped).toBe(1);
  });

  it("줄이 끝나기 전에 새 줄머리가 와도, 너무 긴 앞부분은 글로 내보낸다 (조각이 어떻게 나뉘어 오든 같다)", () => {
    const long = `\x1eBW|${"a".repeat(800)}`, good = "\x1eBW|1|ab12cd|1|10|o13=1\n";
    const one = new WorldLinkFilter().push(long + good);
    expect(one.text).toBe(long);
    expect(one.lines).toHaveLength(1);
    const two = new WorldLinkFilter();
    const first = two.push(long), second = two.push(good);
    expect(first.text + second.text).toBe(long);
    expect(second.lines).toHaveLength(1);
  });

  it("실행이 끝났을 때 붙잡아 둔 조각: 값 줄의 앞머리만 버리고 나머지는 내보낸다", () => {
    for (const held of ["\x1e", "\x1eB", "\x1eBW", "\x1eBW-hello"]) {
      const f = new WorldLinkFilter();
      expect(f.push(held).text).toBe("");
      expect(f.flush()).toBe(held);
    }
    const cut = new WorldLinkFilter();
    cut.push("\x1eBW|1|ab12cd|3|10|o13");
    expect(cut.flush()).toBe("");
  });

  it("학생 코드가 끝났을 때: 값 줄일 수 없는 조각만 먼저 내보낸다 (값 줄일 수 있는 조각은 나머지를 기다린다)", () => {
    const f = new WorldLinkFilter();
    f.push("\x1eBW-hello");
    expect(f.settle()).toBe("\x1eBW-hello");
    expect(f.flush()).toBe("");
    const g = new WorldLinkFilter();
    g.push("\x1eBW|1|ab12cd|3|10|o13");
    expect(g.settle()).toBe("");
    expect(g.push("=1\n").lines).toHaveLength(1);
    const h = new WorldLinkFilter();
    h.push("\x1eB");
    expect(h.settle()).toBe("");
  });
});
