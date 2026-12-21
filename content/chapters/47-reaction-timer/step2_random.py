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
while True:
    while read_button() != 0:
        time.sleep(0.01)
    target = random.randint(1, 5)
    wait = random.randint(1000, 3000)
    tm.write([0, 0, 0, 0])
    time.sleep_ms(wait)
    show_target(target)
    start = time.ticks_ms()
    hit = 0
    elapsed = 0
    while hit == 0 and elapsed < 9999:
        hit = read_button()
        elapsed = time.ticks_diff(time.ticks_ms(), start)
        time.sleep_ms(1)
    show_target(0)
    if hit == target and elapsed < 9999:
        tm.number(elapsed)
        print("기록 ms", elapsed)
    else:
        tm.show("----")
        print("다른 번호예요, 다시 해요")
    time.sleep(1)
