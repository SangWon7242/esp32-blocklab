from machine import Pin, PWM, SoftI2C
import ssd1306
import time
import dht

dht11 = dht.DHT11(Pin(4))
i2c = SoftI2C(scl=Pin(22), sda=Pin(21))
oled = ssd1306.SSD1306_I2C(128, 64, i2c)
red = PWM(Pin(27))
green = PWM(Pin(25))
blue = PWM(Pin(26))
red.freq(1000)
green.freq(1000)
blue.freq(1000)
motor1a = PWM(Pin(13))
motor1b = PWM(Pin(12))
motor1a.freq(1000)
motor1b.freq(1000)


def set_color(r, g, b):
    red.duty(r * 10)  # 밝기 %에 10을 곱해 보드 세기(0~1000)로
    green.duty(g * 10)
    blue.duty(b * 10)


def forward(speed):
    motor1a.duty(speed)
    motor1b.duty(0)


def backward(speed):
    motor1a.duty(0)
    motor1b.duty(speed)


def stop():
    motor1a.duty(0)
    motor1b.duty(0)


def discomfort(t, h):  # 온도와 습도로 불쾌지수를 계산해 돌려줘요
    return 0.81 * t + 0.01 * h * (0.99 * t - 14.3) + 46.3


while True:
    dht11.measure()
    t = dht11.temperature()
    h = dht11.humidity()
    di = discomfort(t, h)
    oled.fill(0)
    oled.text("T: " + str(t) + "C", 0, 16)
    oled.text("H: " + str(h) + "%", 0, 32)
    oled.text("DI: " + str(int(di)), 0, 48)
    oled.show()
    if di >= 80:
        set_color(100, 0, 0)
    elif di >= 75:
        set_color(100, 50, 0)
    elif di >= 68:
        set_color(100, 100, 0)
    else:
        set_color(0, 100, 0)
    if di >= 75:
        forward(1023)
    else:
        stop()
    time.sleep(2)
