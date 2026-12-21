from machine import Pin, ADC
import time
import dht

dht11 = dht.DHT11(Pin(13))
light = ADC(Pin(34))
light.atten(ADC.ATTN_11DB)
light.width(ADC.WIDTH_12BIT)

temps = []
lights = []
while True:
    dht11.measure()
    t = dht11.temperature()
    temps.append(t)
    if len(temps) > 10:
        temps.pop(0)
    v = light.read()  # 지금 빛 값을 v 에 먼저 담아요
    lights.append(v)
    if len(lights) > 10:
        lights.pop(0)
    print(temps)
    print("MAX:", max(temps))
    print("AVG:", sum(temps) / len(temps))
    print("BRIGHTEST:", min(lights))
    time.sleep(2)
