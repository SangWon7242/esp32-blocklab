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


def read_button():
    pressed = 0
    if button1.value() == 0:
        pressed = 1
    elif button2.value() == 0:
        pressed = 2
    elif button3.value() == 0:
        pressed = 3
    elif button4.value() == 0:
        pressed = 4
    elif button5.value() == 0:
        pressed = 5
    return pressed


def show_target(target):
    if target == 1:
        led1.value(1)
    else:
        led1.value(0)
    if target == 2:
        led2.value(1)
    else:
        led2.value(0)
    if target == 3:
        led3.value(1)
    else:
        led3.value(0)
    if target == 4:
        led4.value(1)
    else:
        led4.value(0)
    if target == 5:
        led5.value(1)
    else:
        led5.value(0)


buzzer.value(0)
show_target(0)
count = 0
total = 0
best = 9999
while count < 5:
    while read_button() != 0:
        time.sleep(0.01)
    target = random.randint(1, 5)
    wait = random.randint(1000, 3000)
    tm.write([0, 0, 0, 0])
    start = time.ticks_ms()
    foul = False
    while time.ticks_diff(time.ticks_ms(), start) < wait and not foul:
        if read_button() != 0:
            foul = True
        time.sleep_ms(1)
    elapsed = 0
    if not foul:
        show_target(target)
        start = time.ticks_ms()
        hit = 0
        while hit == 0 and elapsed < 9999:
            hit = read_button()
            elapsed = time.ticks_diff(time.ticks_ms(), start)
            time.sleep_ms(1)
        show_target(0)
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
        if elapsed < best:
            best = elapsed
        tm.number(elapsed)
        print("기록 ms", elapsed)
        time.sleep(1)
average = total // 5
print("평균 ms", average)
print("가장 빠른 ms", best)
while True:
    tm.number(average)
    time.sleep(2)
    tm.number(best)
    time.sleep(2)
