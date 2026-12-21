from machine import Pin
import time
import dht

dht11 = dht.DHT11(Pin(13))  # 온습도 센서 S → 13번

temps = []  # 잰 온도를 차례로 적어 둘 리스트 (처음엔 비어 있어요)
while True:
    dht11.measure()
    t = dht11.temperature()
    temps.append(t)  # 리스트 맨 뒤에 새 값을 적어요
    if len(temps) > 10:  # 10개를 넘으면
        temps.pop(0)  # 가장 오래된 맨 앞 값을 지워요
    print(temps)
    print("MAX:", max(temps))  # 리스트에서 가장 큰 값
    print("AVG:", sum(temps) / len(temps))  # 모두 더해서 개수로 나누기
    time.sleep(2)
