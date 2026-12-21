from machine import Pin, ADC
import time
import dht

dht11 = dht.DHT11(Pin(13))
light = ADC(Pin(34))  # 조도 센서 모듈 AO → 34번 (어두울수록 값이 커요)
light.atten(ADC.ATTN_11DB)
light.width(ADC.WIDTH_12BIT)

temps = []
lights = []  # 빛 값을 적어 둘 리스트 하나 더
while True:
    dht11.measure()
    t = dht11.temperature()
    temps.append(t)
    if len(temps) > 10:
        temps.pop(0)
    lights.append(light.read())
    if len(lights) > 10:
        lights.pop(0)
    print(temps)
    print("MAX:", max(temps))
    print("AVG:", sum(temps) / len(temps))
    print(lights)
    print("BRIGHTEST:", min(lights))  # 가장 밝을 때 = 가장 작은 값
    time.sleep(2)
