from machine import Pin, PWM, SoftI2C
import ssd1306
import time
import dht
from blocklab_net import *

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


def show_graph(t):  # 그래프와 지금 온도를 OLED 에
    plot(temps, 10, 40)
    oled.text("T:" + str(t) + " MAX:" + str(max(temps)), 0, 0)
    oled.show()


def keep_cool(t):  # 28도 이상이면 팬을 켜고, 아니면 멈춰요
    if t >= 28:
        forward(1023)
    else:
        stop()


ip = wifi_connect("MyWiFi", "12345678")
server = web_start(80)

print(ip)
temps = []
saved = time.ticks_ms()
while True:
    conn, path, query = web_accept(server)
    if time.ticks_diff(time.ticks_ms(), saved) >= 2000:
        saved = time.ticks_ms()
        dht11.measure()
        t = dht11.temperature()
        temps.append(t)
        if len(temps) > 10:
            temps.pop(0)
        show_graph(t)
        keep_cool(t)
    rows = ""
    for value in temps:
        rows = rows + str(value) + "C " + "#" * (value - 10) + ","
    web_send(conn, web_page("교실 쾌적 지킴이", "", rows, 2))
