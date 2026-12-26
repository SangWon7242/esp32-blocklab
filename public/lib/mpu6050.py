# 자이로 센서 모듈 MPU6050 (GY-521 기판) — 블록랩이 직접 만든 짧은 드라이버
# 센서가 둘 들어 있다: 가속도 센서(지구가 당기는 쪽을 느낀다) · 자이로 센서(얼마나 빨리 도는지 느낀다)
#   gyro = mpu6050.MPU6050(i2c)
#   gyro.tilt()   평평한 자세에서 기울어진 각도 0 ~ 180 도 (어느 쪽으로 기울여도 커진다)
#   gyro.pitch()  앞뒤 기울기 -90 ~ 90 도 (기판에 찍힌 X 화살표 쪽을 들면 +)
#   gyro.roll()   옆 기울기 -180 ~ 180 도 (기판에 찍힌 Y 화살표 쪽을 들면 +)
#   gyro.spin()   1초에 몇 도나 도는 빠르기 (가만히 두면 0 근처)
from math import acos, atan2, degrees, sqrt


def _signed(high, low):
    v = high << 8 | low
    return v - 65536 if v > 32767 else v


class MPU6050:
    def __init__(self, i2c, addr=0x68):
        self.i2c = i2c
        self.addr = addr
        self.last = None  # 마지막으로 잰 (앞뒤, 옆) 기울기
        i2c.writeto_mem(addr, 0x6B, b"\x01")  # 잠에서 깨우기
        i2c.writeto_mem(addr, 0x1A, b"\x03")  # 잔떨림 줄이기
        i2c.writeto_mem(addr, 0x1B, b"\x08")  # 자이로: 1초에 500도까지
        i2c.writeto_mem(addr, 0x1C, b"\x00")  # 가속도: 2g 까지

    def _read(self):
        b = self.i2c.readfrom_mem(self.addr, 0x3B, 14)
        v = [_signed(b[k], b[k + 1]) for k in (0, 2, 4, 8, 10, 12)]
        x, y, z = v[:3]
        self.last = (round(degrees(atan2(x, sqrt(y * y + z * z)))), round(degrees(atan2(y, z))))
        return v

    def tilt(self):
        x, y, z = self._read()[:3]
        size = sqrt(x * x + y * y + z * z)
        return round(degrees(acos(max(-1, min(1, z / size))))) if size else 0

    def pitch(self):
        self._read()
        return self.last[0]

    def roll(self):
        self._read()
        return self.last[1]

    def spin(self):
        x, y, z = self._read()[3:]
        return round(sqrt(x * x + y * y + z * z) / 65.5)
