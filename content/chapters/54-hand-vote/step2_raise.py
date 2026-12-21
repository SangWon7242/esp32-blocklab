from machine import Pin
import tm1637

tm = tm1637.TM1637(clk=Pin(18), dio=Pin(19))  # 숫자 화면 (CLK 18번, DIO 19번)


def on_body(head, left, right):
    global yes
    global right_up
    if right > head:
        if not right_up:
            yes = yes + 1
        right_up = True
    else:
        right_up = False
    tm.numbers(yes, no, True)


yes = 0  # 찬성 수
no = 0  # 반대 수
right_up = False  # 지금 오른손을 들고 있는지 기억해요
tm.numbers(yes, no, True)
print("AI 눈을 기다려요")
