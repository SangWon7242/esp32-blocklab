from machine import Pin, SoftI2C
import mpu6050
import time

i2c = SoftI2C(scl=Pin(22), sda=Pin(21))
gyro = mpu6050.MPU6050(i2c)
led = Pin(26, Pin.OUT)
buzzer = Pin(25, Pin.OUT)  # 능동 부저

while True:
    angle = gyro.tilt()
    print(angle)
    if angle > 45:  # 넘어졌으면 삐삐 경보
        led.value(1)
        buzzer.value(1)
        time.sleep(0.2)
        buzzer.value(0)
        time.sleep(0.2)
    else:
        led.value(0)
        buzzer.value(0)
    time.sleep(0.1)
