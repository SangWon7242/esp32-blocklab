/* pysim-worker: src/pysim/worker.ts 를 묶은 것 (scripts/pysim-assets.mjs). 손으로 고치지 않는다. src:16dad6f57996527e */
//#region src/pysim/py/__pysim__.py?raw
var __pysim___default = "# 블록랩 화면 속 보드의 속 일 (학생 코드가 직접 쓰지 않는다).\n# 바꿔 쓴 코드가 줄마다 `__pysim__.s() and await __pysim__.w()` 를 부른다:\n#   s() 는 줄 수를 세다가, 쉬었거나(d) 줄이 꽤 지났으면 바깥(화면)에 물어 \"기다려야 하나\" 를 돌려준다\n#   w() 는 화면 속 시간이 코드 시간을 따라올 때까지 기다린다 (그동안 센서 값도 새로 받는다)\nimport _pysim as _h\n\nn = 0\nd = True\n\n\ndef s():\n    global n, d\n    n += 1\n    if d or n >= 40:\n        k = n\n        n = 0\n        d = False\n        return _h.due(k)\n    return False\n\n\nw = _h.wait\n\n\ndef watch(key):\n    global d\n    _h.watch(key)\n    d = True\n\n\ndef get(key, default):\n    v = _h.get(key)\n    if v is None:\n        watch(key)\n        return default\n    return v\n\n\ndef slept(sec):\n    global d\n    _h.sleep(sec)\n    d = True\n";
//#endregion
//#region src/pysim/py/time.py?raw
var time_default = "# 화면 속 보드의 time: 쉬는 동안 화면이 멈추지 않게, 코드 시간만 앞으로 보낸다.\nimport utime as _t\nimport _pysim as _h\nimport __pysim__ as _p\n\n_MASK = 0x3FFFFFFF\n_EPOCH = int(_t.time())\n\n\ndef _num(x):\n    if isinstance(x, bool) or not isinstance(x, (int, float)):\n        raise TypeError(\"can't convert %s to float\" % type(x).__name__)\n    return x if x > 0 else 0\n\n\ndef sleep(sec):\n    _p.slept(_num(sec))\n\n\ndef sleep_ms(ms):\n    _p.slept(_num(ms) / 1000)\n\n\ndef sleep_us(us):\n    _p.slept(_num(us) / 1000000)\n\n\ndef ticks_ms():\n    return int(_h.now() * 1000) & _MASK\n\n\ndef ticks_us():\n    return int(_h.now() * 1000000) & _MASK\n\n\nticks_cpu = ticks_us\n\n\ndef ticks_diff(a, b):\n    return ((a - b + 0x20000000) & _MASK) - 0x20000000\n\n\ndef ticks_add(a, delta):\n    return (a + delta) & _MASK\n\n\ndef time():\n    return _EPOCH + int(_h.now())\n\n\ndef time_ns():\n    return int((_EPOCH + _h.now()) * 1000000000)\n\n\ndef localtime(secs=None):\n    return _t.localtime(time() if secs is None else secs)\n\n\ndef gmtime(secs=None):\n    return _t.gmtime(time() if secs is None else secs)\n\n\nmktime = _t.mktime\n";
//#endregion
//#region src/pysim/py/machine.py?raw
var machine_default = "# 화면 속 보드의 machine: 핀을 읽고 쓰는 일을 화면(시뮬레이션)으로 넘긴다.\nimport _pysim as _h\nimport __pysim__ as _p\n\n_ADC_PINS = (32, 33, 34, 35, 36, 39, 0, 2, 4, 12, 13, 14, 15, 25, 26, 27)\n_TOUCH_PINS = (0, 2, 4, 12, 13, 14, 15, 27, 32, 33)\n\n\ndef _pin_of(x, what):\n    if isinstance(x, Pin):\n        return x\n    if isinstance(x, int) and not isinstance(x, bool):\n        return Pin(x)\n    raise TypeError(\"%s needs a Pin\" % what)\n\n\nclass Pin:\n    IN = 1\n    OUT = 3\n    OPEN_DRAIN = 7\n    PULL_UP = 2\n    PULL_DOWN = 1\n    IRQ_RISING = 1\n    IRQ_FALLING = 2\n\n    def __init__(self, id, mode=-1, pull=-1, value=None, **kw):\n        if isinstance(id, bool) or not isinstance(id, int) or id < 0 or id > 39:\n            raise ValueError(\"invalid pin\")\n        self._id = id\n        self._mode = -1\n        self._pull = -1\n        self._out = 0\n        self.init(mode, pull, value)\n\n    def init(self, mode=-1, pull=-1, value=None, **kw):\n        if mode != -1:\n            self._mode = mode\n        if pull != -1:\n            self._pull = pull\n        if self._mode == Pin.IN:\n            _p.watch(\"d%d\" % self._id)\n        if value is not None and self._mode in (Pin.OUT, Pin.OPEN_DRAIN):\n            self.value(value)\n\n    def value(self, v=None):\n        if v is None:\n            if self._mode in (Pin.OUT, Pin.OPEN_DRAIN):\n                return self._out\n            return _p.get(\"d%d\" % self._id, 1)\n        self._out = 1 if v else 0\n        if self._mode == -1:\n            self._mode = Pin.OUT\n        if _h.write(self._id, self._out):\n            _p.d = True\n\n    def __call__(self, v=None):\n        return self.value(v)\n\n    def on(self):\n        self.value(1)\n\n    def off(self):\n        self.value(0)\n\n    def toggle(self):\n        self.value(0 if self._out else 1)\n\n    def irq(self, handler=None, trigger=3, **kw):\n        # 화면 속 보드는 아직 인터럽트를 부르지 않는다\n        self._irq = handler\n        return self\n\n    def __repr__(self):\n        return \"Pin(%d)\" % self._id\n\n\nclass PWM:\n    def __init__(self, dest, freq=None, duty=None, duty_u16=None, duty_ns=None, **kw):\n        pin = _pin_of(dest, \"PWM\")\n        self._pin = pin._id\n        pin._mode = Pin.OUT\n        self._freq = 5000\n        self._u16 = 32768\n        self._set(freq, duty, duty_u16, duty_ns)\n\n    def _set(self, freq=None, duty=None, duty_u16=None, duty_ns=None):\n        if freq is not None:\n            if isinstance(freq, bool) or not isinstance(freq, int):\n                raise TypeError(\"can't convert %s to int\" % type(freq).__name__)\n            if freq < 1 or freq > 40000000:\n                raise ValueError(\"frequency must be from 1Hz to 40MHz\")\n            self._freq = freq\n        if duty is not None:\n            if duty < 0 or duty > 1023:\n                raise ValueError(\"duty must be from 0 to 1023\")\n            self._u16 = int(round(duty * 65535 / 1023))\n        if duty_u16 is not None:\n            if duty_u16 < 0 or duty_u16 > 65535:\n                raise ValueError(\"duty_u16 must be from 0 to 65535\")\n            self._u16 = int(duty_u16)\n        if duty_ns is not None:\n            self._u16 = max(0, min(65535, int(round(duty_ns * self._freq * 65535 / 1000000000))))\n        _h.pwm(self._pin, self._freq, self._u16)\n\n    def init(self, freq=None, duty=None, duty_u16=None, duty_ns=None, **kw):\n        self._set(freq, duty, duty_u16, duty_ns)\n\n    def freq(self, f=None):\n        if f is None:\n            return self._freq\n        self._set(freq=f)\n\n    def duty(self, d=None):\n        if d is None:\n            return int(round(self._u16 * 1023 / 65535))\n        self._set(duty=d)\n\n    def duty_u16(self, d=None):\n        if d is None:\n            return self._u16\n        self._set(duty_u16=d)\n\n    def duty_ns(self, ns=None):\n        if ns is None:\n            return int(self._u16 * 1000000000 / 65535 / self._freq)\n        self._set(duty_ns=ns)\n\n    def deinit(self):\n        _h.pwm_off(self._pin)\n\n\nclass ADC:\n    ATTN_0DB = 0\n    ATTN_2_5DB = 1\n    ATTN_6DB = 2\n    ATTN_11DB = 3\n    WIDTH_9BIT = 9\n    WIDTH_10BIT = 10\n    WIDTH_11BIT = 11\n    WIDTH_12BIT = 12\n\n    def __init__(self, pin, atten=None, **kw):\n        pin = _pin_of(pin, \"ADC\")\n        if pin._id not in _ADC_PINS:\n            raise ValueError(\"invalid pin\")\n        self._key = \"a%d\" % pin._id\n        self._bits = 12\n        _p.watch(self._key)\n\n    def atten(self, a):\n        pass\n\n    def width(self, w):\n        if w not in (9, 10, 11, 12):\n            raise ValueError(\"invalid width\")\n        self._bits = w\n\n    def read(self):\n        return int(_p.get(self._key, 0)) >> (12 - self._bits)\n\n    def read_u16(self):\n        v = int(_p.get(self._key, 0))\n        return (v << 4) | (v >> 8)\n\n    def read_uv(self):\n        return int(_p.get(self._key, 0)) * 3300000 // 4095\n\n\nclass TouchPad:\n    def __init__(self, pin):\n        pin = _pin_of(pin, \"TouchPad\")\n        if pin._id not in _TOUCH_PINS:\n            raise ValueError(\"invalid pin for touchpad\")\n        self._key = \"t%d\" % pin._id\n        _p.watch(self._key)\n\n    def config(self, value):\n        pass\n\n    def read(self):\n        return int(_p.get(self._key, 600))\n\n\nclass SoftI2C:\n    def __init__(self, scl=None, sda=None, freq=400000, **kw):\n        if scl is None or sda is None:\n            raise TypeError(\"'scl' and 'sda' arguments required\")\n        self.scl = _pin_of(scl, \"SoftI2C\")\n        self.sda = _pin_of(sda, \"SoftI2C\")\n\n    def scan(self):\n        return []\n\n    def writeto(self, addr, buf, stop=True):\n        return len(buf)\n\n    def writevto(self, addr, vector, stop=True):\n        return 0\n\n    def readfrom(self, addr, n, stop=True):\n        return bytes(n)\n\n    def readfrom_into(self, addr, buf, stop=True):\n        pass\n\n    def writeto_mem(self, addr, memaddr, buf, **kw):\n        pass\n\n    def readfrom_mem(self, addr, memaddr, n, **kw):\n        return bytes(n)\n\n    def readfrom_mem_into(self, addr, memaddr, buf, **kw):\n        pass\n\n    def start(self):\n        pass\n\n    def stop(self):\n        pass\n\n\nclass I2C(SoftI2C):\n    def __init__(self, id=0, scl=None, sda=None, freq=400000, **kw):\n        if scl is None:\n            scl = Pin(22 if id == 0 else 25)\n        if sda is None:\n            sda = Pin(21 if id == 0 else 26)\n        super().__init__(scl=scl, sda=sda, freq=freq)\n\n\nclass Timer:\n    ONE_SHOT = 0\n    PERIODIC = 1\n\n    def __init__(self, id=-1, **kw):\n        self._id = id\n        if kw:\n            self.init(**kw)\n\n    def init(self, mode=1, period=-1, freq=-1, callback=None, **kw):\n        # 화면 속 보드는 아직 타이머를 부르지 않는다\n        self._callback = callback\n\n    def deinit(self):\n        self._callback = None\n\n\ndef time_pulse_us(pin, pulse_level, timeout_us=1000000):\n    pin = _pin_of(pin, \"time_pulse_us\")\n    us = _h.pulse(pin._id, timeout_us)\n    _p.d = True\n    return us\n\n\ndef freq(hz=None):\n    return 240000000\n\n\ndef unique_id():\n    return b\"\\x24\\x0a\\xc4\\x00\\x00\\x01\"\n\n\ndef idle():\n    _p.slept(0.001)\n\n\ndef lightsleep(ms=0):\n    _p.slept(ms / 1000)\n\n\ndef reset():\n    raise SystemExit\n\n\nsoft_reset = reset\ndeepsleep = lightsleep\n";
//#endregion
//#region src/pysim/py/dht.py?raw
var dht_default = "# 화면 속 보드의 온습도 센서 (DHT11 · DHT22)\nimport __pysim__ as _p\nfrom machine import Pin\n\n\ndef _tidy(x):\n    x = float(x)\n    return int(x) if x == int(x) else x\n\n\nclass DHTBase:\n    def __init__(self, pin):\n        if not isinstance(pin, Pin):\n            raise TypeError(\"DHT needs a Pin\")\n        self._key = \"h%d\" % pin._id\n        self._t = 0\n        self._h = 0\n        _p.watch(self._key)\n\n    def measure(self):\n        v = _p.get(self._key, \"24,45\")\n        if v == \"x\":\n            # 그 핀에 센서가 없으면 실물처럼 대답을 못 받는다\n            raise OSError(116)\n        t, h = v.split(\",\")\n        self._t = _tidy(t)\n        self._h = _tidy(h)\n\n    def temperature(self):\n        return self._t\n\n    def humidity(self):\n        return self._h\n\n\nclass DHT11(DHTBase):\n    pass\n\n\nclass DHT22(DHTBase):\n    pass\n";
//#endregion
//#region src/pysim/py/oled_game.py?raw
var oled_game_default = "# 두 수업의 사각형을 예시 시뮬레이터와 같은 칸으로 옮긴다.\n# 점수, 판정, 이동은 학생 코드가 결정한다. 전송 길이는 60자 이내다.\ndef _bw_game(rects, text):\n    if not rects or len(rects) > 20:\n        return text\n    if not text and all(w == 25 and h == 12 and 0 <= x <= 100 and 0 <= y <= 48\n                        and x % 25 == 0 and y % 12 == 0 for x, y, w, h in rects):\n        grid = [['.'] * 5 for _ in range(5)]\n        for x, y, w, h in rects[:-1]:\n            grid[y // 12][x // 25] = '#'\n        x, y = rects[-1][:2]\n        if y != 48:\n            return text\n        grid[4][x // 25] = 'X' if grid[4][x // 25] == '#' else '@'\n        return '\\n'.join(' '.join(row) for row in grid)\n    hero = None\n    road = ['_'] * 16\n    for x, y, w, h in rects:\n        if w == 8 and h == 8 and y == 48 and x % 8 == 0 and 0 <= x < 128:\n            road[x // 8] = '#'\n        elif w == 8 and h in (12, 16) and x == 8 and y in (24, 32, 40):\n            hero = y\n        elif w != 3 or h != 4:\n            return text\n    if hero is None or (text and not text.strip().startswith('SCORE ')):\n        return text\n    if hero == 40:\n        road[1] = '@'\n    return '\\n'.join([text.strip()[:16], '', ' @' if hero == 24 else '',\n                      ' @' if hero == 32 else '', ''.join(road)])\n";
//#endregion
//#region src/pysim/py/ssd1306.py?raw
var ssd1306_default = "# 화면 속 보드의 OLED (SSD1306, 128x64). 글자와 게임용 사각형을 옮긴다 — 한 줄은 8점, 한 글자도 8점.\nimport _pysim as _h\n\n\nclass SSD1306:\n    def __init__(self, width, height, external_vcc=False):\n        self.width = width\n        self.height = height\n        self._cols = max(1, width // 8)\n        self._rows = max(1, height // 8)\n        self._grid = {}\n        self._rects = []\n\n    def fill(self, c):\n        self._grid = {}\n        self._rects = []\n\n    def fill_rect(self, x, y, w, h, c):\n        if c and len(self._rects) <= 20:\n            self._rects.append((int(x), int(y), int(w), int(h)))\n\n    def text(self, s, x, y, c=1):\n        row = int(y) // 8\n        col = int(x) // 8\n        if row < 0 or row >= self._rows:\n            return\n        for ch in str(s):\n            if 0 <= col < self._cols:\n                self._grid[(row, col)] = ch if c else \" \"\n            col += 1\n\n    def show(self):\n        lines = []\n        for r in range(self._rows):\n            line = \"\".join(self._grid.get((r, k), \" \") for k in range(self._cols))\n            lines.append(line.rstrip())\n        while lines and not lines[-1]:\n            lines.pop()\n        _h.oled(_bw_game(self._rects, \"\\n\".join(lines)))\n\n    def pixel(self, x, y, c=None):\n        return 0\n\n    def scroll(self, dx, dy):\n        rows = dy // 8\n        cols = dx // 8\n        self._grid = dict(((r + rows, k + cols), ch) for (r, k), ch in self._grid.items())\n\n    def _skip(self, *a, **kw):\n        pass\n\n    hline = vline = line = rect = ellipse = poly = blit = _skip\n    contrast = invert = rotate = poweron = init_display = write_cmd = write_data = _skip\n\n    def poweroff(self):\n        _h.oled(\"\")\n\n\nclass SSD1306_I2C(SSD1306):\n    def __init__(self, width, height, i2c, addr=0x3C, external_vcc=False):\n        self.i2c = i2c\n        self.addr = addr\n        super().__init__(width, height, external_vcc)\n\n\nclass SSD1306_SPI(SSD1306):\n    def __init__(self, width, height, spi, dc, res, cs, external_vcc=False):\n        super().__init__(width, height, external_vcc)\n";
//#endregion
//#region src/pysim/py/mfrc522_i2c.py?raw
var mfrc522_i2c_default = "# 화면 속 보드의 카드 리더기 (mfrc522_i2c 의 mfrc522). 리더기에 댄 카드 번호를 화면에서 받아 온다.\nimport __pysim__ as _p\n\n\nclass _Uid:\n    def __init__(self):\n        self.uidByte = [0] * 10\n        self.size = 0\n        self.sak = 0\n\n\nclass mfrc522:\n    def __init__(self, scl_, sda_, addr_):\n        self.uid = _Uid()\n        _p.watch(\"card\")\n\n    def _card(self):\n        v = _p.get(\"card\", \"\")\n        return [int(x) for x in v.split(\",\")] if v else None\n\n    def PCD_Init(self):\n        pass\n\n    def PICC_IsNewCardPresent(self):\n        return self._card() is not None\n\n    def PICC_ReadCardSerial(self):\n        c = self._card()\n        if c is None:\n            return False\n        self.uid.uidByte = c + [0] * (10 - len(c))\n        self.uid.size = len(c)\n        self.uid.sak = 8\n        return True\n\n    def _skip(self, *a, **kw):\n        pass\n\n    PCD_Reset = PCD_AntennaOn = PCD_AntennaOff = ShowReaderDetails = PICC_HaltA = PCD_StopCrypto1 = _skip\n";
//#endregion
//#region src/pysim/py/blocklab_rfid.py?raw
var blocklab_rfid_default = "# 블록랩 RFID 도우미 (보드에 올리는 public/lib/blocklab_rfid.py 와 같은 함수)\n\n\ndef card_present(reader):\n    return reader.PICC_IsNewCardPresent() and reader.PICC_ReadCardSerial()\n\n\ndef card_uid(reader):\n    return reader.uid.uidByte[0:reader.uid.size]\n";
//#endregion
//#region src/pysim/py/mpu6050.py?raw
var mpu6050_default = "# 화면 속 보드의 자이로 센서 모듈 (MPU6050). 화면에서 기울인 각도를 그대로 읽는다 (public/lib/mpu6050.py 와 같은 이름).\nfrom math import acos, cos, degrees, radians, sqrt\nimport __pysim__ as _p\nimport _pysim as _h\n\n\nclass MPU6050:\n    def __init__(self, i2c, addr=0x68):\n        self.i2c = i2c\n        self.addr = addr\n        self.last = None\n        self._spin = None\n        _p.watch(\"gyro\")\n\n    def _read(self):\n        v = _p.get(\"gyro\", \"0,0\")\n        if v == \"x\":\n            # 센서가 이어져 있지 않으면 실물처럼 대답을 못 받는다\n            raise OSError(19)\n        p, r = v.split(\",\")\n        self.last = (round(float(p)), round(float(r)))\n        return float(p), float(r)\n\n    def tilt(self):\n        p, r = self._read()\n        return round(degrees(acos(max(-1, min(1, cos(radians(p)) * cos(radians(r)))))))\n\n    def pitch(self):\n        self._read()\n        return self.last[0]\n\n    def roll(self):\n        self._read()\n        return self.last[1]\n\n    def spin(self):\n        p, r = self._read()\n        t = _h.now()\n        was = self._spin\n        if was is None or t - was[0] > 1:\n            self._spin = (t, p, r, 0)\n        elif t - was[0] >= 0.02:\n            self._spin = (t, p, r, round(sqrt((p - was[1]) ** 2 + (r - was[2]) ** 2) / (t - was[0])))\n        return self._spin[3]\n";
//#endregion
//#region src/pysim/runtime.ts
/** 줄 하나가 걸리는 시간 (초). 실물 ESP32 의 MicroPython 과 비슷하게 */
var STEP = 2e-5;
/** 코드가 이만큼 넘게 밀리면(화면이 멈췄다 돌아옴) 밀린 시간은 건너뛴다 */
var LAG = .5;
/** 초음파: 쏘는 핀을 이보다 짧게 켰다 끄면 「쏘았다」 로 본다 (초) */
var TRIG_MAX = .001;
/** 한 번에 보내는 print 줄 (넘으면 오래된 것부터 버린다 — 창은 어차피 마지막 몇 줄만 보인다) */
var PRINT_MAX = 120;
var FILES = {
	"__pysim__.py": __pysim___default,
	"time.py": time_default,
	"machine.py": machine_default,
	"dht.py": dht_default,
	"ssd1306.py": oled_game_default + "\n" + ssd1306_default,
	"mfrc522_i2c.py": mfrc522_i2c_default,
	"blocklab_rfid.py": blocklab_rfid_default,
	"mpu6050.py": mpu6050_default
};
/** 학생 코드보다 먼저: 가짜 모듈 폴더를 맨 앞에 두고, 이미 불려 있던 진짜 time 을 치운다 */
var PRELUDE = [
	"import sys",
	"sys.path.insert(0, \"/pysim\")",
	"sys.modules.pop(\"time\", None)",
	"import __pysim__",
	"del sys"
].join("\n");
function createRuntime(load, wasmUrl, post) {
	let now = 0;
	let vt = 0;
	let snap = {};
	let cards = {};
	const watched = /* @__PURE__ */ new Set();
	let fresh = [];
	/** 새로 보겠다고 한 값이 있어, 다음 tick 을 받아야 읽을 수 있다 */
	let stale = false;
	let ops = [];
	let prints = 0;
	let waiter = null;
	/** 답해야 할 tick 번호 (처음은 0) */
	let owed = 0;
	/** 아직 tick 을 받은 적이 없다 · 실행을 시작한 화면 속 시간 */
	let first = true;
	let began = 0;
	let over = false;
	/** 핀 → 마지막으로 쓴 값 · 켠 때 */
	const level = /* @__PURE__ */ new Map();
	const raised = /* @__PURE__ */ new Map();
	const pwm = /* @__PURE__ */ new Map();
	/** 방금 초음파를 쏜 핀 */
	let shot = null;
	const take = () => {
		const out = ops;
		ops = [];
		prints = 0;
		return out;
	};
	const ack = () => {
		const watch = fresh;
		fresh = [];
		post({
			type: "ack",
			seq: owed ?? -1,
			ops: take(),
			watch
		});
		owed = null;
	};
	const watch = (key) => {
		if (watched.has(key)) return;
		watched.add(key);
		fresh.push(key);
		stale = true;
	};
	const host = {
		due(k) {
			vt += k * STEP;
			return stale || vt > now;
		},
		wait() {
			if (!stale && vt <= now) return Promise.resolve();
			ack();
			return new Promise((resolve) => {
				waiter = resolve;
			});
		},
		sleep(sec) {
			vt += sec;
		},
		now: () => vt,
		watch,
		get(key) {
			const v = snap[key];
			return v === void 0 ? null : v;
		},
		write(pin, v) {
			const bit = v ? 1 : 0;
			if (bit) raised.set(pin, vt);
			else {
				const at = raised.get(pin);
				if (at !== void 0 && vt - at < TRIG_MAX) {
					shot = {
						pin,
						at: vt
					};
					watch(`u${pin}`);
				}
				raised.delete(pin);
			}
			if (level.get(pin) !== bit || pwm.has(pin)) {
				level.set(pin, bit);
				pwm.delete(pin);
				ops.push({
					t: vt,
					k: "w",
					pin,
					v: bit
				});
			}
			return stale;
		},
		pwm(pin, f, u) {
			const key = `${f}:${u}`;
			if (pwm.get(pin) === key) return;
			pwm.set(pin, key);
			level.delete(pin);
			ops.push({
				t: vt,
				k: "p",
				pin,
				f,
				u
			});
		},
		pwm_off(pin) {
			pwm.delete(pin);
			level.delete(pin);
			ops.push({
				t: vt,
				k: "x",
				pin
			});
		},
		oled(text) {
			ops.push({
				t: vt,
				k: "o",
				lines: text === "" ? [] : text.split("\n")
			});
		},
		/** time_pulse_us: 방금 쏜 초음파의 메아리 시간(마이크로초). 쏘지 않았거나 그 핀에 센서가 없으면 -2 */
		pulse(echo, timeout) {
			const s = shot;
			shot = null;
			if (!s || vt - s.at > .05) {
				vt += timeout * 1e-6;
				return -2;
			}
			const cm = snap[`u${s.pin}`];
			const wired = snap[`ue${s.pin}`];
			if (typeof cm !== "number" || typeof wired === "number" && wired !== echo) {
				vt += timeout * 1e-6;
				return -2;
			}
			const us = Math.round(cm * 58);
			if (us > timeout) {
				vt += timeout * 1e-6;
				return -1;
			}
			vt += us * 1e-6;
			return us;
		}
	};
	const print = (line) => {
		if (prints >= PRINT_MAX) {
			const at = ops.findIndex((o) => o.k === "s");
			if (at >= 0) ops.splice(at, 1);
		} else prints++;
		ops.push({
			t: vt,
			k: "s",
			line
		});
	};
	async function run(code) {
		let mp;
		try {
			mp = await (await load())({
				stdout: print,
				stderr: print,
				linebuffer: true,
				heapsize: 2097152,
				...wasmUrl ? { url: wasmUrl } : {}
			});
			mp.FS.mkdir("/pysim");
			for (const [name, text] of Object.entries(FILES)) mp.FS.writeFile(`/pysim/${name}`, text);
			mp.registerJsModule("_pysim", host);
			mp.runPython(PRELUDE);
		} catch (e) {
			post({
				type: "fatal",
				text: String(e?.message ?? e)
			});
			return;
		}
		post({ type: "ready" });
		try {
			await mp.runPythonAsync(code);
			over = true;
			post({
				type: "done",
				ops: take()
			});
		} catch (e) {
			over = true;
			const err = e;
			if (err?.type === "SystemExit") post({
				type: "done",
				ops: take()
			});
			else post({
				type: "error",
				ops: take(),
				text: String(err?.message ?? e),
				kind: String(err?.type ?? "Error")
			});
		}
	}
	return function handle(message) {
		if (message.type === "run") {
			now = vt = began = message.t;
			cards = message.cards;
			run(message.code);
			return;
		}
		if (over) return;
		owed = message.seq;
		now = message.t;
		snap = message.snap;
		const card = snap.card;
		if (typeof card === "string" && card) snap.card = (cards[card] ?? hexBytes(card)).join(",");
		stale = false;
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
function hexBytes(card) {
	const hex = card.replace(/^0x/i, "").replace(/[^0-9a-f]/gi, "");
	const out = [];
	for (let i = 0; i + 1 < hex.length; i += 2) out.push(parseInt(hex.slice(i, i + 2), 16));
	return out;
}
//#endregion
//#region src/pysim/worker.ts
var here = (name) => new URL(name, import.meta.url).href;
var load = async () => (await import(
	/* @vite-ignore */
	here("./micropython.mjs")
)).loadMicroPython;
var scope = globalThis;
if (typeof scope.postMessage === "function" && typeof scope.WorkerGlobalScope !== "undefined") {
	const web = scope;
	const handle = createRuntime(load, here("./micropython.wasm"), (m) => web.postMessage(m));
	web.onmessage = (e) => handle(e.data);
} else import(
	/* @vite-ignore */
	"node:worker_threads"
).then(({ parentPort }) => {
	const handle = createRuntime(load, void 0, (m) => parentPort.postMessage(m));
	parentPort.on("message", handle);
});
//#endregion
