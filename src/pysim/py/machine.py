# 화면 속 보드의 machine: 핀을 읽고 쓰는 일을 화면(시뮬레이션)으로 넘긴다.
import _pysim as _h
import __pysim__ as _p

_ADC_PINS = (32, 33, 34, 35, 36, 39, 0, 2, 4, 12, 13, 14, 15, 25, 26, 27)
_TOUCH_PINS = (0, 2, 4, 12, 13, 14, 15, 27, 32, 33)


def _pin_of(x, what):
    if isinstance(x, Pin):
        return x
    if isinstance(x, int) and not isinstance(x, bool):
        return Pin(x)
    raise TypeError("%s needs a Pin" % what)


class Pin:
    IN = 1
    OUT = 3
    OPEN_DRAIN = 7
    PULL_UP = 2
    PULL_DOWN = 1
    IRQ_RISING = 1
    IRQ_FALLING = 2

    def __init__(self, id, mode=-1, pull=-1, value=None, **kw):
        if isinstance(id, bool) or not isinstance(id, int) or id < 0 or id > 39:
            raise ValueError("invalid pin")
        self._id = id
        self._mode = -1
        self._pull = -1
        self._out = 0
        self.init(mode, pull, value)

    def init(self, mode=-1, pull=-1, value=None, **kw):
        if mode != -1:
            self._mode = mode
        if pull != -1:
            self._pull = pull
        if self._mode == Pin.IN:
            _p.watch("d%d" % self._id)
        if value is not None and self._mode in (Pin.OUT, Pin.OPEN_DRAIN):
            self.value(value)

    def value(self, v=None):
        if v is None:
            if self._mode in (Pin.OUT, Pin.OPEN_DRAIN):
                return self._out
            return _p.get("d%d" % self._id, 1)
        self._out = 1 if v else 0
        if self._mode == -1:
            self._mode = Pin.OUT
        if _h.write(self._id, self._out):
            _p.d = True

    def __call__(self, v=None):
        return self.value(v)

    def on(self):
        self.value(1)

    def off(self):
        self.value(0)

    def toggle(self):
        self.value(0 if self._out else 1)

    def irq(self, handler=None, trigger=3, **kw):
        # 화면 속 보드는 아직 인터럽트를 부르지 않는다
        self._irq = handler
        return self

    def __repr__(self):
        return "Pin(%d)" % self._id


class PWM:
    def __init__(self, dest, freq=None, duty=None, duty_u16=None, duty_ns=None, **kw):
        pin = _pin_of(dest, "PWM")
        self._pin = pin._id
        pin._mode = Pin.OUT
        self._freq = 5000
        self._u16 = 32768
        self._set(freq, duty, duty_u16, duty_ns)

    def _set(self, freq=None, duty=None, duty_u16=None, duty_ns=None):
        if freq is not None:
            if isinstance(freq, bool) or not isinstance(freq, int):
                raise TypeError("can't convert %s to int" % type(freq).__name__)
            if freq < 1 or freq > 40000000:
                raise ValueError("frequency must be from 1Hz to 40MHz")
            self._freq = freq
        if duty is not None:
            if duty < 0 or duty > 1023:
                raise ValueError("duty must be from 0 to 1023")
            self._u16 = int(round(duty * 65535 / 1023))
        if duty_u16 is not None:
            if duty_u16 < 0 or duty_u16 > 65535:
                raise ValueError("duty_u16 must be from 0 to 65535")
            self._u16 = int(duty_u16)
        if duty_ns is not None:
            self._u16 = max(0, min(65535, int(round(duty_ns * self._freq * 65535 / 1000000000))))
        _h.pwm(self._pin, self._freq, self._u16)

    def init(self, freq=None, duty=None, duty_u16=None, duty_ns=None, **kw):
        self._set(freq, duty, duty_u16, duty_ns)

    def freq(self, f=None):
        if f is None:
            return self._freq
        self._set(freq=f)

    def duty(self, d=None):
        if d is None:
            return int(round(self._u16 * 1023 / 65535))
        self._set(duty=d)

    def duty_u16(self, d=None):
        if d is None:
            return self._u16
        self._set(duty_u16=d)

    def duty_ns(self, ns=None):
        if ns is None:
            return int(self._u16 * 1000000000 / 65535 / self._freq)
        self._set(duty_ns=ns)

    def deinit(self):
        _h.pwm_off(self._pin)


class ADC:
    ATTN_0DB = 0
    ATTN_2_5DB = 1
    ATTN_6DB = 2
    ATTN_11DB = 3
    WIDTH_9BIT = 9
    WIDTH_10BIT = 10
    WIDTH_11BIT = 11
    WIDTH_12BIT = 12

    def __init__(self, pin, atten=None, **kw):
        pin = _pin_of(pin, "ADC")
        if pin._id not in _ADC_PINS:
            raise ValueError("invalid pin")
        self._key = "a%d" % pin._id
        self._bits = 12
        _p.watch(self._key)

    def atten(self, a):
        pass

    def width(self, w):
        if w not in (9, 10, 11, 12):
            raise ValueError("invalid width")
        self._bits = w

    def read(self):
        return int(_p.get(self._key, 0)) >> (12 - self._bits)

    def read_u16(self):
        v = int(_p.get(self._key, 0))
        return (v << 4) | (v >> 8)

    def read_uv(self):
        return int(_p.get(self._key, 0)) * 3300000 // 4095


class TouchPad:
    def __init__(self, pin):
        pin = _pin_of(pin, "TouchPad")
        if pin._id not in _TOUCH_PINS:
            raise ValueError("invalid pin for touchpad")
        self._key = "t%d" % pin._id
        _p.watch(self._key)

    def config(self, value):
        pass

    def read(self):
        return int(_p.get(self._key, 600))


class SoftI2C:
    def __init__(self, scl=None, sda=None, freq=400000, **kw):
        if scl is None or sda is None:
            raise TypeError("'scl' and 'sda' arguments required")
        self.scl = _pin_of(scl, "SoftI2C")
        self.sda = _pin_of(sda, "SoftI2C")

    def scan(self):
        return []

    def writeto(self, addr, buf, stop=True):
        return len(buf)

    def writevto(self, addr, vector, stop=True):
        return 0

    def readfrom(self, addr, n, stop=True):
        return bytes(n)

    def readfrom_into(self, addr, buf, stop=True):
        pass

    def writeto_mem(self, addr, memaddr, buf, **kw):
        pass

    def readfrom_mem(self, addr, memaddr, n, **kw):
        return bytes(n)

    def readfrom_mem_into(self, addr, memaddr, buf, **kw):
        pass

    def start(self):
        pass

    def stop(self):
        pass


class I2C(SoftI2C):
    def __init__(self, id=0, scl=None, sda=None, freq=400000, **kw):
        if scl is None:
            scl = Pin(22 if id == 0 else 25)
        if sda is None:
            sda = Pin(21 if id == 0 else 26)
        super().__init__(scl=scl, sda=sda, freq=freq)


class Timer:
    ONE_SHOT = 0
    PERIODIC = 1

    def __init__(self, id=-1, **kw):
        self._id = id
        if kw:
            self.init(**kw)

    def init(self, mode=1, period=-1, freq=-1, callback=None, **kw):
        # 화면 속 보드는 아직 타이머를 부르지 않는다
        self._callback = callback

    def deinit(self):
        self._callback = None


def time_pulse_us(pin, pulse_level, timeout_us=1000000):
    pin = _pin_of(pin, "time_pulse_us")
    us = _h.pulse(pin._id, timeout_us)
    _p.d = True
    return us


def freq(hz=None):
    return 240000000


def unique_id():
    return b"\x24\x0a\xc4\x00\x00\x01"


def idle():
    _p.slept(0.001)


def lightsleep(ms=0):
    _p.slept(ms / 1000)


def reset():
    raise SystemExit


soft_reset = reset
deepsleep = lightsleep
