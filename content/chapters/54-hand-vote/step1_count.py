from machine import Pin
import tm1637

tm = tm1637.TM1637(clk=Pin(18), dio=Pin(19))  # 숫자 화면 (CLK 18번, DIO 19번)


def on_body(head, left, right):
    global yes
    print("오른손", right)
    if right > head:
        yes = yes + 1
    tm.numbers(yes, 0, True)


yes = 0  # 찬성 수
tm.numbers(0, 0, True)
print("AI 눈을 기다려요")
