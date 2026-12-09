from machine import Pin, PWM
import tm1637
import time

tm = tm1637.TM1637(clk=Pin(18), dio=Pin(19))  # 숫자 화면 (CLK 18번, DIO 19번)
button_a = Pin(14, Pin.IN, Pin.PULL_UP)  # a 버튼: 10초 더하기
button_b = Pin(27, Pin.IN, Pin.PULL_UP)  # b 버튼: 시작
beeper = PWM(Pin(25))  # 수동 부저 (25번)
beeper.freq(440)
beeper.duty(0)

total = 0  # 남은 시간 (초)
while True:
    # ① 시간 정하기: b 버튼을 누를 때까지
    while button_b.value() == 1:
        if button_a.value() == 0:
            total = total + 10
            time.sleep(0.3)  # 한 번 누를 때 한 번만 더하게
        tm.numbers(total // 60, total % 60, True)  # 분 = 초 // 60, 남은 초 = 초 % 60
        time.sleep(0.05)
    # ② 1초마다 하나씩 줄이기
    while total > 0:
        time.sleep(1)
        total = total - 1
        tm.numbers(total // 60, total % 60, True)
        if total == 0:  # ③ 0 이 되는 순간 부저 울리기
            beeper.freq(880)
            beeper.duty(512)
            time.sleep(1)
            beeper.duty(0)
        if button_a.value() == 0 and button_b.value() == 0:  # 두 버튼을 함께 누르면
            total = 0  # 소리 없이 0:00 으로 (② 를 빠져나가 ① 로)
            tm.numbers(0, 0, True)
