from machine import Pin
import time
import dht
from blocklab_net import *

dht11 = dht.DHT11(Pin(4))

ip = wifi_connect("MyWiFi", "12345678")  # 교실 WiFi 이름과 비밀번호로 바꿔요
server = web_start(80)

print(ip)
temps = []
saved = time.ticks_ms()
while True:
    conn, path, query = web_accept(server)  # 폰이 요청할 때까지 기다려요
    if time.ticks_diff(time.ticks_ms(), saved) >= 2000:  # 2초 지났을 때만 새로 재서 기록해요
        saved = time.ticks_ms()
        dht11.measure()
        t = dht11.temperature()
        temps.append(t)
        if len(temps) > 10:
            temps.pop(0)
    rows = ""  # 폰에 보일 줄을 새로 모아요
    for value in temps:
        rows = rows + str(value) + "C " + "#" * (value - 10) + ","  # 온도만큼 # 막대
    web_send(conn, web_page("교실 쾌적 지킴이", "", rows, 2))
