# 화면 속 보드의 자이로 센서 모듈 (MPU6050). 화면에서 기울인 각도를 그대로 읽는다 (public/lib/mpu6050.py 와 같은 이름).
from math import acos, cos, degrees, radians, sqrt
import __pysim__ as _p
import _pysim as _h


class MPU6050:
    def __init__(self, i2c, addr=0x68):
        self.i2c = i2c
        self.addr = addr
        self.last = None
        self._spin = None
        _p.watch("gyro")

    def _read(self):
        v = _p.get("gyro", "0,0")
        if v == "x":
            # 센서가 이어져 있지 않으면 실물처럼 대답을 못 받는다
            raise OSError(19)
        p, r = v.split(",")
        self.last = (round(float(p)), round(float(r)))
        return float(p), float(r)

    def tilt(self):
        p, r = self._read()
        return round(degrees(acos(max(-1, min(1, cos(radians(p)) * cos(radians(r)))))))

    def pitch(self):
        self._read()
        return self.last[0]

    def roll(self):
        self._read()
        return self.last[1]

    def spin(self):
        p, r = self._read()
        t = _h.now()
        was = self._spin
        if was is None or t - was[0] > 1:
            self._spin = (t, p, r, 0)
        elif t - was[0] >= 0.02:
            self._spin = (t, p, r, round(sqrt((p - was[1]) ** 2 + (r - was[2]) ** 2) / (t - was[0])))
        return self._spin[3]
