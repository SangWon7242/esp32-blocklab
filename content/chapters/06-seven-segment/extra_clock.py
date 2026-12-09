from machine import Pin
import tm1637
import time

tm = tm1637.TM1637(clk=Pin(18), dio=Pin(19))  # 숫자 화면 (CLK 18번, DIO 19번)

hour = 12  # 시 (지금 시각으로 바꿔요)
minute = 0  # 분
second = 0  # 초
while True:
    tm.numbers(hour, minute, True)  # 시:분, 가운데 점 켜기
    time.sleep(0.5)
    tm.numbers(hour, minute, False)  # 가운데 점 끄기 (켜고 끄기를 되풀이하면 깜빡여요)
    time.sleep(0.5)
    second = second + 1
    if second == 60:
        second = 0
        minute = minute + 1
    if minute == 60:
        minute = 0
        hour = hour + 1
    if hour == 24:
        hour = 0
