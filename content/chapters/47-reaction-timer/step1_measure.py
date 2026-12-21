from machine import Pin
import tm1637
import time

button1 = Pin(14, Pin.IN, Pin.PULL_UP)
led1 = Pin(13, Pin.OUT)
tm = tm1637.TM1637(clk=Pin(18), dio=Pin(19))

led1.value(0)
while button1.value() == 0:
    time.sleep(0.01)
time.sleep(2)
led1.value(1)
start = time.ticks_ms()
while button1.value() != 0:
    time.sleep_ms(1)
elapsed = time.ticks_diff(time.ticks_ms(), start)
led1.value(0)
tm.number(min(elapsed, 9999))
print(elapsed, "ms")
