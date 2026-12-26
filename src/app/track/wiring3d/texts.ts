/* 3D 배선 보기의 설명 글 (초등 4~5학년 말투) */

export const TEXT = {
  led: "전기가 긴 다리(+)로 들어가 짧은 다리(−)로 나올 때 빛나요. 거꾸로 꽂으면 켜지지 않아요.",
  resistor: "전기가 너무 많이 흐르지 않게 길을 좁혀 줘요. 방향이 없어서 어느 쪽으로 꽂아도 돼요.",
  pin: "코드가 이 핀을 켜면(HIGH) 전기가 나오고, 끄면(LOW) 멈춰요.",
  gpio: "켜고 끄거나(출력) 값을 읽을 수 있는(입력) 핀이에요.",
  inputOnly: "입력만 되는 핀이에요. 센서 값을 읽을 때 써요.",
  v5: "5V 전기가 나오는 핀이에요. 모터나 초음파 센서처럼 힘이 필요한 부품에 써요.",
  v33: "3.3V 전기가 나오는 핀이에요. 센서 대부분은 여기서 전기를 받아요.",
  reset: "보드를 처음부터 다시 시작하게 하는 핀이에요.",
  i2c: "화면(OLED)이나 카드 읽개 같은 부품과 이야기하는 핀이에요.",
  serial: "컴퓨터와 이야기할 때 쓰는 핀이라 보통 비워 둬요.",
  board: "ESP32 를 쓰기 쉽게 올려 둔 판이에요. 가장자리의 핀에 선을 꽂아 부품과 이어요.",
  usbChip: "컴퓨터와 보드가 서로 말을 알아듣게 통역해 주는 칩이에요.",
  regulator: "USB 로 들어온 5V 를 보드가 쓰는 3.3V 로 낮춰 주는 부품이에요.",
  powerLed: "보드에 전기가 들어오면 켜지는 빨간 불이에요.",
  hole: "이 다섯 칸은 속에서 서로 이어져 있어요. 같은 줄에 꽂은 부품끼리 전기가 통해요.",
  railPlus: "옆으로 길게 이어진 + 줄이에요. 전원(3V3 · 5V)을 여러 부품이 나눠 쓸 때 써요.",
  railMinus: "옆으로 길게 이어진 − 줄이에요. GND 를 여러 부품이 나눠 쓸 때 써요.",
  wire: "부품과 핀을 이어 전기가 지나가게 하는 선이에요.",
  tact: "누르고 있는 동안만 전기가 통하는 스위치예요. 다리 네 개 중 대각선에 있는 둘을 써요.",
  buzzer: "전기가 빠르게 켜졌다 꺼지면 떨면서 소리를 내요. + 표시가 있는 다리가 핀 쪽이에요.",
  pot: "손잡이를 돌리면 가운데 다리로 나오는 전기의 세기가 바뀌어요.",
  photo: "빛을 받으면 전기가 잘 통하고 어두우면 덜 통해요. 그래서 밝기를 숫자로 읽을 수 있어요.",
  tilt: "안에 작은 쇠구슬이 있어요. 기울이면 구슬이 굴러 다리 사이가 끊겨요.",
  rgb: "빨강 · 초록 · 파랑 LED 셋이 한 몸에 들어 있어요. 셋의 밝기를 섞어 여러 색을 만들어요.",
  irrx: "리모컨이 쏘는 눈에 안 보이는 빛을 받아요.",
  dip: "핀 세 개로 불 여덟 개를 켜고 끌 수 있게 도와주는 칩이에요. 반달 홈으로 방향을 맞춰요.",
  servo: "정해 준 각도만큼만 도는 모터예요. 갈색은 GND, 빨강은 5V, 주황은 신호예요.",
  gnd: "전기가 한 바퀴 돌아 다시 보드로 돌아가는 곳이에요.",
  module: "보드의 두뇌예요. 우리가 쓴 코드를 읽고 핀을 켜고 꺼요. WiFi 안테나도 이 안에 들어 있어요.",
  usb: "컴퓨터에서 전기와 코드를 받는 문이에요. 배선을 바꿀 때는 먼저 빼 둬요.",
  breadboard: "같은 번호 줄의 다섯 칸은 속에서 서로 이어져 있어요. + − 줄은 옆으로 길게 이어져 있어요.",
  bootLed: "보드에 붙어 있는 작은 LED 예요. 2번 핀을 켜면 함께 켜져요.",
  button: "EN 은 보드를 처음부터 다시 시작하고, BOOT 는 새 프로그램을 받을 때 써요.",
  flash: "보드 안의 저장 칩(플래시)과 이어진 핀이라 쓰지 않아요.",
  expansion: "ESP32 를 꽂아 쓰는 확장 보드예요. 핀마다 S(신호) · V(전원) · G(접지) 세 핀이 한 기둥으로 나와 있어서 모듈 선을 바로 꽂아요. 검정 G 핀은 모두 GND 라 가까운 G 핀 아무 데나 써요.",
  female: "ESP32 DevKit 의 다리를 꽂는 노란 구멍 줄이에요. USB 가 전원 잭 쪽을 보게 꽂아요.",
  jumper: "노란 점퍼 캡을 어디에 꽂느냐에 따라 V 줄 전압이 정해져요. 평소에는 V–3.3V, 서보 · 초음파처럼 5V 가 필요한 수업만 5V–V 로 옮겨요.",
  usbPower: "USB5V: 전기만 넣는 USB-C 구멍이에요. 코드는 위에 꽂은 DevKit 의 USB 로 올려요.",
  microUsb: "전기를 넣는 마이크로 USB 구멍이에요.",
  dcJack: "6.5~16V 어댑터로 전기를 넣는 곳이에요. 모터처럼 전기를 많이 쓰는 작품에 써요.",
  caps: "전기를 잠깐 모아 두었다가 고르게 내보내는 콘덴서예요 (47µF 35V).",
  powerHeader: "GND 넷, 3V 둘, 5V 둘이 모인 전원 핀이에요. 여러 부품이 전원을 나눠 쓸 때 써요.",
  i2cHeader: "OLED 같은 I2C 부품을 꽂는 자리예요: GND · VCC · D21(SDA) · D22(SCL). VCC 는 V 줄 전압(점퍼)을 따라가요. 바깥 줄은 UART(RX · TX).",
};

/** 확장 보드 핀 이름 → 쓰임 ("P13 S" · "P13 V" · "P13 G" · "VCC" · "3V3" · 점퍼 "5V" "V" "3V3") */
export function expansionPinText(label: string, used: boolean, jumper: "3V3" | "5V", row?: string): string {
  const volt = jumper === "5V" ? "5V" : "3.3V";
  const col = label.replace(/ [SVG]$/, "");
  const text =
    row === "jump" ? TEXT.jumper
    : / V$/.test(label) || label === "VCC" ? `V 줄 전원 핀이에요. 전압은 JUMP 점퍼가 정해요 (지금 ${volt}).`
    : / G$/.test(label) ? `${TEXT.gnd} 검정 G 핀은 모두 GND 예요.`
    : /^GND/.test(label) ? TEXT.gnd
    : /^(CMD|CLK|SD\d)$/.test(col) ? TEXT.flash
    : /^SV[PN]$/.test(col) ? TEXT.inputOnly
    : pinText(col, false);
  return used ? `${text} 이번에 선을 꽂는 핀이에요.` : text;
}

export const MODULE: Record<string, { name: string; text: string }> = {
  ultrasonic: { name: "초음파 센서", text: "귀에 안 들리는 소리를 쏘고 메아리가 돌아오는 시간을 재서 거리를 알아내요." },
  oled: { name: "OLED 화면", text: "작은 점들이 빛나서 글자와 그림을 보여 주는 화면이에요." },
  rfid: { name: "RFID 모듈", text: "카드를 가까이 대면 카드마다 다른 번호를 읽어요." },
  mpu6050: { name: "자이로 센서", text: "지구가 당기는 쪽을 느껴 몇 도 기울었는지 알려 줘요. 여덟 핀 가운데 VCC · GND · SCL · SDA 네 개만 써요. 누르면 눕고, 위아래로 끌면 원하는 만큼 기울어요." },
  dht: { name: "온습도 센서", text: "주변의 온도와 습도를 재요." },
  pir: { name: "PIR 센서", text: "사람 몸에서 나오는 열의 움직임을 느껴요." },
  sound: { name: "소리 센서", text: "소리가 크면 값이 커지는 작은 마이크예요." },
  rgbmod: { name: "RGB LED 모듈", text: "가운데 LED 안에 빨강 · 초록 · 파랑 LED 셋이 들어 있어요. R · G · B 핀에 주는 세기를 섞어 여러 색을 만들고, − 핀은 셋이 함께 쓰는 GND 예요. 색마다 저항이 기판에 들어 있어서 저항을 따로 달지 않아요." },
  ldr: { name: "조도 센서 모듈", text: "끝에 달린 포토레지스터가 빛을 느껴요. 어두울수록 AO 값이 커져요. DO 핀과 파란 가변저항은 이번에 쓰지 않아요." },
  flame: { name: "불꽃 센서", text: "불꽃에서 나오는 빛을 느껴요." },
  ir: { name: "IR 수신 모듈", text: "리모컨이 쏘는 눈에 안 보이는 빛을 받아요." },
  lm35: { name: "온도 센서", text: "온도를 전기의 세기로 바꿔 알려 줘요." },
  joystick: { name: "조이스틱", text: "막대를 기울인 방향과 정도를 숫자 둘로 알려 주고, 누르면 버튼이 돼요." },
  keypad: { name: "4×4 키패드", text: "눌린 키가 어느 줄, 어느 칸인지로 숫자를 알아내요." },
  fan: { name: "팬 모듈", text: "작은 모터가 날개를 돌려 바람을 만들어요. 힘이 필요해서 5V 를 써요." },
  soil: { name: "토양 수분 센서", text: "두 갈래 다리를 흙에 꽂아요. 흙에 물이 많을수록 전기가 잘 통해서 값이 달라져요." },
  water: { name: "수위 센서", text: "줄무늬 판이 물에 잠긴 만큼 전기가 잘 통해서 물이 얼마나 남았는지 알려 줘요." },
  tm1637: { name: "숫자 화면 (TM1637)", text: "숫자 네 칸과 가운데 점(:)을 켜요. 보드는 CLK · DIO 두 선으로 어느 칸에 무엇을 켤지 보내요." },
  relay: { name: "릴레이 모듈", text: "보드의 작은 신호로 안의 스위치를 철컥 붙여서, 펌프처럼 큰 전기가 필요한 것을 켜고 꺼요." },
  rgb: { name: "RGB LED 모듈", text: "빨강 · 초록 · 파랑 LED 셋이 한 몸에 들어 있어요. R · G · B 핀에 주는 세기를 섞어 여러 색을 만들어요." },
  irobstacle: { name: "장애물 감지 센서", text: "투명한 LED 가 눈에 안 보이는 빛을 쏘고, 검은 LED 가 물건에 부딪혀 돌아온 빛을 받아요. 앞에 물건이 있으면 DO 가 0 이 되고 초록 불이 켜져요. 파란 가변저항을 돌리면 알아채는 거리가 바뀌어요. 누르면 앞에 손을 대요." },
  generic: { name: "모듈", text: "보드와 선으로 이어 쓰는 부품이에요." },
};

/** 보드 핀 이름 → 그 핀의 쓰임 */
export function pinText(label: string, used: boolean): string {
  const n = label;
  const num = Number(/(\d+)/.exec(n.replace(/^I2C /, ""))?.[1] ?? NaN);
  const text =
    /GND|\bG$/.test(n) ? TEXT.gnd
    : /3V3/.test(n) ? TEXT.v33
    : /5V|VIN|\bV$/.test(n) ? TEXT.v5
    : /^(EN|RST)$/.test(n) ? TEXT.reset
    : /SDA|SCL/.test(n) || num === 21 || num === 22 ? TEXT.i2c
    : /^(TX|RX|TX0|RX0)$/.test(n) ? TEXT.serial
    : /^(VP|VN)$/.test(n) || [34, 35, 36, 39].includes(num) ? TEXT.inputOnly
    : TEXT.gpio;
  return used ? `${text} 이번에 선을 꽂는 핀이에요.` : text;
}
