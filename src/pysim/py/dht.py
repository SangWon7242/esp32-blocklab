# 화면 속 보드의 온습도 센서 (DHT11 · DHT22)
import __pysim__ as _p
from machine import Pin


def _tidy(x):
    x = float(x)
    return int(x) if x == int(x) else x


class DHTBase:
    def __init__(self, pin):
        if not isinstance(pin, Pin):
            raise TypeError("DHT needs a Pin")
        self._key = "h%d" % pin._id
        self._t = 0
        self._h = 0
        _p.watch(self._key)

    def measure(self):
        v = _p.get(self._key, "24,45")
        if v == "x":
            # 그 핀에 센서가 없으면 실물처럼 대답을 못 받는다
            raise OSError(116)
        t, h = v.split(",")
        self._t = _tidy(t)
        self._h = _tidy(h)

    def temperature(self):
        return self._t

    def humidity(self):
        return self._h


class DHT11(DHTBase):
    pass


class DHT22(DHTBase):
    pass
