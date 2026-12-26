from machine import Pin, SoftI2C
import mpu6050
import time

i2c = SoftI2C(scl=Pin(22), sda=Pin(21))  # 센서와 이야기할 두 선
gyro = mpu6050.MPU6050(i2c)  # 자이로 센서 모듈
led = Pin(26, Pin.OUT)

while True:
    angle = gyro.tilt()  # 몇 도 기울었는지 (평평하면 0)
    print(angle)
    if angle > 45:  # 45도보다 많이 기울었으면
        led.value(1)
    else:
        led.value(0)
    time.sleep(0.1)
