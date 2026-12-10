from machine import Pin, PWM, SoftI2C, time_pulse_us  # 화면을 쓰려고 SoftI2C 추가
import ssd1306                            # OLED 설명서 펼치기
import time

trig = Pin(13, Pin.OUT)                   # 초음파를 쏘는 핀
echo = Pin(12, Pin.IN)                    # 메아리를 듣는 핀

servo = PWM(Pin(4))                       # 문이 될 서보
servo.freq(50)                            # 서보는 50Hz
servo.duty_u16(1638)                      # 처음엔 문 닫기

i2c = SoftI2C(scl=Pin(22), sda=Pin(21))   # 화면이 쓸 두 선 정하기
oled = ssd1306.SSD1306_I2C(128, 64, i2c)  # 128x64 화면 준비


def set_angle(servo, angle):              # 각도만 주면 서보(문)를 돌려 주는 함수
    servo.duty_u16(1638 + angle * 36)     # 각도(0~180)를 서보가 알아듣는 신호로 바꿔요


def get_distance():                       # 거리를 재는 함수
    trig.value(1)                         # 초음파 쏘기
    time.sleep_us(10)                     # 10마이크로초만
    trig.value(0)                         # 그만 쏘기
    t = time_pulse_us(echo, 1, 30000)     # 다녀온 시간 (0.03초까지만 기다리기)
    if t < 0:                             # 메아리를 못 들었으면
        cm = 999                          # 아주 멀다고 치기
    else:                                 # 들었으면
        cm = t // 58                      # 1cm 를 다녀오는 데 58마이크로초
    return cm                             # 거리 알려 주기


def show(a, b):                           # 두 줄을 화면에 띄우는 함수
    oled.fill(0)                          # 화면 지우기
    oled.text(a, 0, 20)                   # 첫 줄 적어 두기
    oled.text(b, 0, 36)                   # 둘째 줄 적어 두기
    oled.show()                           # 화면에 나타내기


time.sleep(2)                             # 센서 준비 2초
show("AUTO DOOR", "Come closer")          # 대기 화면

while True:
    d = get_distance()                    # 거리 재기
    if d < 15:                            # 15cm 안으로 들어오면
        show("DOOR OPEN", str(d) + " cm")  # 열렸다고 화면에 알리고
        set_angle(servo, 180)             # 문 열기
        time.sleep(3)                     # 3초 열어 두기
        show("DOOR CLOSE", "Bye~")        # 닫힌다고 화면에 알리고
        set_angle(servo, 0)               # 문 닫기
        time.sleep(1)                     # 1초 쉬고
        show("AUTO DOOR", "Come closer")  # 다시 대기 화면
    time.sleep_ms(300)                    # 0.3초마다 다시 재기
