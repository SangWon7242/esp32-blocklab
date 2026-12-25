# 화면 속 보드의 time: 쉬는 동안 화면이 멈추지 않게, 코드 시간만 앞으로 보낸다.
import utime as _t
import _pysim as _h
import __pysim__ as _p

_MASK = 0x3FFFFFFF
_EPOCH = int(_t.time())


def _num(x):
    if isinstance(x, bool) or not isinstance(x, (int, float)):
        raise TypeError("can't convert %s to float" % type(x).__name__)
    return x if x > 0 else 0


def sleep(sec):
    _p.slept(_num(sec))


def sleep_ms(ms):
    _p.slept(_num(ms) / 1000)


def sleep_us(us):
    _p.slept(_num(us) / 1000000)


def ticks_ms():
    return int(_h.now() * 1000) & _MASK


def ticks_us():
    return int(_h.now() * 1000000) & _MASK


ticks_cpu = ticks_us


def ticks_diff(a, b):
    return ((a - b + 0x20000000) & _MASK) - 0x20000000


def ticks_add(a, delta):
    return (a + delta) & _MASK


def time():
    return _EPOCH + int(_h.now())


def time_ns():
    return int((_EPOCH + _h.now()) * 1000000000)


def localtime(secs=None):
    return _t.localtime(time() if secs is None else secs)


def gmtime(secs=None):
    return _t.gmtime(time() if secs is None else secs)


mktime = _t.mktime
