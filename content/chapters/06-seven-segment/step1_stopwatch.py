from machine import Pin
import tm1637
import time

tm = tm1637.TM1637(clk=Pin(18), dio=Pin(19))  # 숫자 화면 (CLK 18번, DIO 19번)

minute = 0  # 분
second = 0  # 초
while True:
    tm.numbers(minute, second, True)  # 분:초 보여 주기 (True: 가운데 점 켜기)
    time.sleep(1)  # 1초 기다리기
    second = second + 1
    if second == 60:  # 60초가 되면
        second = 0  # 초는 다시 0
        minute = minute + 1  # 분을 1 올리기
