from machine import Pin, PWM
import tm1637
import time

tm = tm1637.TM1637(clk=Pin(18), dio=Pin(19))
button_b = Pin(27, Pin.IN, Pin.PULL_UP)
beeper = PWM(Pin(25))
beeper.freq(440)
beeper.duty(0)

total = 180
tm.numbers(3, 0, True)
while button_b.value() == 1:
    time.sleep(0.05)
while total > 0:
    time.sleep(1)
    total = total - 1
    tm.numbers(total // 60, total % 60, True)
tm.show("End ")
for i in range(3):
    beeper.freq(880)
    beeper.duty(512)
    time.sleep(0.3)
    beeper.duty(0)
    time.sleep(0.2)
