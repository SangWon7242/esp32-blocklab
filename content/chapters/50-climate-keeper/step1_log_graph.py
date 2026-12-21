from machine import Pin, SoftI2C
import ssd1306
import time
import dht

dht11 = dht.DHT11(Pin(4))  # 팬이 13번을 쓰니 DHT11 은 4번 핀에
i2c = SoftI2C(scl=Pin(22), sda=Pin(21))
oled = ssd1306.SSD1306_I2C(128, 64, i2c)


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


temps = []  # 잰 온도를 차례로 모아 두는 빈 리스트
while True:
    dht11.measure()
    t = dht11.temperature()
    temps.append(t)  # 맨 뒤에 새 온도를 붙여요
    if len(temps) > 20:
        temps.pop(0)  # 20개가 넘으면 가장 오래된 값을 빼요
    plot(temps, 10, 40)  # 아래 10도, 위 40도인 꺾은선 그래프
    oled.text("T:" + str(t) + " MAX:" + str(max(temps)), 0, 0)
    oled.show()
    time.sleep(2)
