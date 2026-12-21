from machine import Pin, PWM, SoftI2C
import ssd1306
import time
import dht

dht11 = dht.DHT11(Pin(4))
i2c = SoftI2C(scl=Pin(22), sda=Pin(21))
oled = ssd1306.SSD1306_I2C(128, 64, i2c)
motor1a = PWM(Pin(13))
motor1b = PWM(Pin(12))
motor1a.freq(1000)
motor1b.freq(1000)


def plot(values, low, high):
    oled.fill(0)
    step = 128 // len(values)
    x = 0
    last = 0
    for value in values:
        y = 63 - int((value - low) * 63 / (high - low))
        if x > 0:
            oled.line(x - step, last, x, y, 1)
        last = y
        x = x + step
    oled.show()


def forward(speed):
    motor1a.duty(speed)
    motor1b.duty(0)


def backward(speed):
    motor1a.duty(0)
    motor1b.duty(speed)


def stop():
    motor1a.duty(0)
    motor1b.duty(0)


temps = []
while True:
    dht11.measure()
    t = dht11.temperature()
    temps.append(t)
    if len(temps) > 20:
        temps.pop(0)
    plot(temps, 10, 40)
    oled.text("T:" + str(t) + " MAX:" + str(max(temps)), 0, 0)
    oled.show()
    if t >= 28:
        forward(1023)  # 28도 이상이면 팬을 켜요
    else:
        stop()  # 그보다 낮으면 팬을 멈춰요
    time.sleep(2)
