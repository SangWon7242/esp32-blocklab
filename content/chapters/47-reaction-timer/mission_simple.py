from machine import Pin
import tm1637
import time
import random

button1 = Pin(14, Pin.IN, Pin.PULL_UP)
button2 = Pin(27, Pin.IN, Pin.PULL_UP)
button3 = Pin(26, Pin.IN, Pin.PULL_UP)
button4 = Pin(25, Pin.IN, Pin.PULL_UP)
button5 = Pin(33, Pin.IN, Pin.PULL_UP)
led1 = Pin(13, Pin.OUT)
led2 = Pin(16, Pin.OUT)
led3 = Pin(17, Pin.OUT)
led4 = Pin(23, Pin.OUT)
led5 = Pin(32, Pin.OUT)
buzzer = Pin(4, Pin.OUT)
tm = tm1637.TM1637(clk=Pin(18), dio=Pin(19))

buzzer.value(0)
led1.value(0)
led2.value(0)
led3.value(0)
led4.value(0)
led5.value(0)
count = 0
total = 0
while count < 5:
    while button1.value() == 0 or button2.value() == 0 or button3.value() == 0 or button4.value() == 0 or button5.value() == 0:
        time.sleep(0.01)
    time.sleep(0.05)  # 손을 뗀 순간의 버튼 떨림이 가라앉게
    target = random.randint(1, 5)
    wait = random.randint(1000, 3000)
    tm.write([0, 0, 0, 0])
    start = time.ticks_ms()
    foul = False
    while time.ticks_diff(time.ticks_ms(), start) < wait and not foul:
        if button1.value() == 0 or button2.value() == 0 or button3.value() == 0 or button4.value() == 0 or button5.value() == 0:
            foul = True
        time.sleep_ms(1)
    elapsed = 0
    if not foul:
        if target == 1:
            led1.value(1)
        elif target == 2:
            led2.value(1)
        elif target == 3:
            led3.value(1)
        elif target == 4:
            led4.value(1)
        else:
            led5.value(1)
        start = time.ticks_ms()
        hit = 0
        while hit == 0 and elapsed < 9999:
            if button1.value() == 0:
                hit = 1
            elif button2.value() == 0:
                hit = 2
            elif button3.value() == 0:
                hit = 3
            elif button4.value() == 0:
                hit = 4
            elif button5.value() == 0:
                hit = 5
            elapsed = time.ticks_diff(time.ticks_ms(), start)
            time.sleep_ms(1)
        led1.value(0)
        led2.value(0)
        led3.value(0)
        led4.value(0)
        led5.value(0)
        if hit != target or elapsed >= 9999:
            foul = True
    if foul:
        tm.show("----")
        print("반칙이에요, 다시 해요")
        buzzer.value(1)
        time.sleep(0.3)
        buzzer.value(0)
        time.sleep(0.7)
    else:
        count = count + 1
        total = total + elapsed
        tm.number(elapsed)
        print("기록 ms", elapsed)
        time.sleep(1)
average = total // 5
tm.number(average)
print("평균 ms", average)
