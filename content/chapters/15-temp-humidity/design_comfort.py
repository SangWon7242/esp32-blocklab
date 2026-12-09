from machine import Pin
import time
import dht

dht11 = dht.DHT11(Pin(13))
led = Pin(26, Pin.OUT)


def discomfort(t, h):  # 온도와 습도로 불쾌지수를 계산해 돌려줘요
    return 0.81 * t + 0.01 * h * (0.99 * t - 14.3) + 46.3


while True:
    dht11.measure()
    t = dht11.temperature()
    h = dht11.humidity()
    di = discomfort(t, h)  # 기상청 식으로 불쾌지수를 계산해요
    print(di)
    if di >= 75:
        led.value(1)
    else:
        led.value(0)
    time.sleep(2)
