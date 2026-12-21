import type { BlockContent } from "../types";

const OLED_SETUP = "i2c = SoftI2C(scl=Pin(22), sda=Pin(21))\noled = ssd1306.SSD1306_I2C(128, 64, i2c)\n";

/** 두 줄 보여주기 블록을 쓰는 예시: 그 블록이 함께 만드는 show(a, b) 함수까지 */
const OLED_SHOW_SETUP = [
  "i2c = SoftI2C(scl=Pin(22), sda=Pin(21))", "oled = ssd1306.SSD1306_I2C(128, 64, i2c)",
  "", "",
  "def show(a, b):", "    oled.fill(0)", "    oled.text(a, 0, 20)", "    oled.text(b, 0, 36)", "    oled.show()",
  "", "",
].join("\n");

/** 그래프 블록을 쓰는 예시: 그 블록이 함께 만드는 plot(values, low, high) 함수까지 */
const OLED_PLOT_SETUP = [
  "i2c = SoftI2C(scl=Pin(22), sda=Pin(21))", "oled = ssd1306.SSD1306_I2C(128, 64, i2c)",
  "", "",
  "def plot(values, low, high):",
  "    oled.fill(0)",
  "    step = 128 // len(values)",
  "    x = 0",
  "    last = 0",
  "    for value in values:",
  "        y = 63 - int((value - low) * 63 / (high - low))",
  "        if x > 0:",
  "            oled.line(x - step, last, x, y, 1)",
  "        last = y",
  "        x = x + step",
  "    oled.show()",
  "", "",
].join("\n");

const LCD_SETUP = "lcd = lcd128_32(21, 22, 0, 0x3f)\nlcd.Init()\nlcd.Clear()";

const TM_SETUP = "tm = tm1637.TM1637(clk=Pin(18), dio=Pin(19))\n";

const OLED_TIP = "먼저 OLED 화면 준비 블록이 있어야 해요.";
const BUFFER_TIP = "적고 그리는 블록은 보이지 않는 버퍼에만 그려요. 마지막에 'OLED 화면에 내보내기' 를 해야 화면에 나타나요.";
const LCD_TIP = "먼저 LCD 준비 블록이 있어야 해요.";
const TM_TIP = "먼저 숫자 화면(TM1637) 준비 블록이 있어야 해요.";

/** 화면 카테고리 블록 설명 (src/devices/specs/display.ts) */
export const displayContent: Record<string, BlockContent> = {
  esp_oled_setup: {
    concept: "128×64 점으로 된 OLED 화면을 I2C(scl·sda 두 선) 로 준비해요. 화면을 다루는 oled 가 만들어지고, 이름은 i2c, oled 로 정해져 있어요. 그 뒤 적기·그리기 블록으로 버퍼에 그리고 내보내기로 화면에 보여요.",
    example: { title: "인사 한 줄 띄우기", code: `${OLED_SETUP}oled.fill(0)\noled.text("Hello", 0, 0)\noled.show()` },
    tips: ["화면을 쓰려면 ssd1306.py 라이브러리가 보드에 있어야 해요. 보드에 저장할 때 앱이 알아서 함께 올려 줘요."],
  },
  esp_oled_show: {
    concept: "OLED 화면을 지우고 두 줄의 글을 가운데쯤에 띄워요. 코드로는 show(\"AUTO DOOR\", \"Come closer\") 이고, 지우기·적기·내보내기를 한 번에 해 줍니다. 이 블록을 쓰면 그 일을 하는 show(a, b) 함수가 코드에 함께 만들어져요.",
    example: {
      title: "버튼을 누르면 글 바꾸기",
      code: `${OLED_SHOW_SETUP}button = Pin(14, Pin.IN, Pin.PULL_UP)\nwhile True:\n    if button.value() == 0:\n        show("Button", "pressed")\n    else:\n        show("AUTO DOOR", "Come closer")\n    time.sleep(0.1)`,
    },
    tips: [OLED_TIP, "글은 영문·숫자·기호만 보여요. 한 줄에 16글자쯤 들어가요."],
  },
  dev_oled_text: {
    concept: "OLED 의 (x, y) 자리에 글을 적어요. x 는 왼쪽에서 0~127, y 는 위에서 0~63 점이고, 글자 하나는 가로·세로 8점입니다. 코드로는 oled.text(\"hello\", 0, 0) 이에요.",
    example: {
      title: "세 줄 적어서 보여 주기",
      code: `${OLED_SETUP}oled.fill(0)\noled.text("hello", 0, 0)\noled.text("ESP32", 0, 16)\noled.text("block lab", 0, 32)\noled.show()`,
    },
    tips: [OLED_TIP, BUFFER_TIP, "글은 영문·숫자·기호만 보여요."],
  },
  dev_oled_clear: {
    concept: "OLED 버퍼를 모두 검은색으로 지워요. 코드로는 oled.fill(0) 입니다. 새로 그리기 전에 먼저 지워야 앞의 글과 겹치지 않아요.",
    example: {
      title: "글을 바꿔 가며 보여 주기",
      code: `${OLED_SETUP}while True:\n    oled.fill(0)\n    oled.text("ON", 0, 0)\n    oled.show()\n    time.sleep(1)\n    oled.fill(0)\n    oled.text("OFF", 0, 0)\n    oled.show()\n    time.sleep(1)`,
    },
    tips: [OLED_TIP, "지우기도 버퍼에만 해요. 화면을 바로 비우려면 뒤에 내보내기를 붙여요."],
  },
  dev_oled_update: {
    concept: "지금까지 버퍼에 적고 그린 것을 OLED 화면에 한꺼번에 내보내요. 코드로는 oled.show() 입니다. 여러 개를 다 그린 뒤 마지막에 한 번 하면 화면이 깜빡이지 않아요.",
    example: { title: "글과 선을 그린 뒤 내보내기", code: `${OLED_SETUP}oled.fill(0)\noled.text("hello", 0, 0)\noled.line(0, 12, 127, 12, 1)\noled.show()` },
    tips: [OLED_TIP],
  },
  dev_oled_line: {
    concept: "OLED 에 두 점 (x1, y1) 과 (x2, y2) 를 잇는 곧은 선을 그려요. 코드로는 oled.line(0, 0, 127, 63, 1) 이고, 마지막 1 은 흰 점으로 그린다는 뜻이에요.",
    example: { title: "X 자 그리기", code: `${OLED_SETUP}oled.fill(0)\noled.line(0, 0, 127, 63, 1)\noled.line(0, 63, 127, 0, 1)\noled.show()` },
    tips: [OLED_TIP, BUFFER_TIP],
  },
  dev_oled_rect: {
    concept: "OLED 에 테두리만 있는 사각형을 그려요. (x, y) 는 왼쪽 위 모서리이고, 너비와 높이는 점의 개수입니다. 코드로는 oled.rect(0, 0, 40, 20, 1) 이에요.",
    example: { title: "글 둘레에 상자 그리기", code: `${OLED_SETUP}oled.fill(0)\noled.rect(0, 0, 60, 20, 1)\noled.text("BOX", 6, 6)\noled.show()` },
    tips: [OLED_TIP, BUFFER_TIP],
  },
  dev_oled_fill_rect: {
    concept: "OLED 에 속까지 하얗게 채운 사각형을 그려요. (x, y) 는 왼쪽 위 모서리이고, 너비와 높이는 점의 개수입니다. 코드로는 oled.fill_rect(70, 30, 20, 20, 1) 이에요.",
    example: { title: "빈 네모와 채운 네모 나란히 그리기", code: `${OLED_SETUP}oled.fill(0)\noled.rect(10, 30, 20, 20, 1)\noled.fill_rect(40, 30, 20, 20, 1)\noled.show()` },
    tips: [OLED_TIP, BUFFER_TIP],
  },
  dev_oled_plot: {
    concept: "리스트에 모은 값을 OLED 에 꺾은선 그래프로 그려요. 아래 값은 화면 맨 아래, 위 값은 맨 위 자리이고, 값마다 점을 찍어 앞 점과 선으로 이어요. 그리고 화면에 바로 내보내요. 코드로는 plot(values, 0, 50) 이고, 이 블록을 쓰면 plot 함수가 함께 만들어져요.",
    example: {
      title: "가변저항 값 20개를 그래프로",
      code: `knob = ADC(Pin(34))\nknob.atten(ADC.ATTN_11DB)\nknob.width(ADC.WIDTH_12BIT)\n${OLED_PLOT_SETUP}values = []\nwhile True:\n    values.append(knob.read())\n    if len(values) > 20:\n        values.pop(0)\n    plot(values, 0, 4095)\n    time.sleep(0.2)`,
    },
    tips: [
      OLED_TIP,
      "리스트가 비어 있으면 오류가 나요. 값을 먼저 하나 이상 추가한 뒤 그려요.",
      "값이 2~64 개일 때 보기 좋아요. 오래된 값은 '0 번째 항목 지우기'로 빼서 개수를 지켜요.",
      "아래 · 위 값 밖의 값은 화면 밖으로 나가 잘려요. 온도면 아래 0, 위 50 처럼 정해요.",
    ],
  },
  dev_lcd_setup: {
    concept: "128×32 LCD 화면을 I2C(sda·scl 두 선)로 준비해요. 주소(0x3f)는 I2C 선에서 이 화면을 찾는 번호입니다. 준비하면서 화면을 켜고(Init) 지워요(Clear). 이름은 lcd 로 정해져 있어요.",
    example: { title: "LCD 에 인사 적기", code: `${LCD_SETUP}\nlcd.Cursor(0, 0)\nlcd.Display("hello")` },
    tips: [
      "lcd128_32.py, lcd128_32_fonts.py 라이브러리가 필요해요. 보드에 저장할 때 앱이 알아서 함께 올려 줘요.",
      "주소(0x3f)가 모듈과 다르면 화면이 켜지지 않아요. 모듈에 적힌 I2C 주소를 확인해요.",
    ],
  },
  dev_lcd_text: {
    concept: "LCD 의 정한 줄·칸에 글을 적어요. 커서를 옮기는 lcd.Cursor(줄, 칸) 과 글을 쓰는 lcd.Display(글) 두 줄이 만들어집니다. 줄은 0~3, 칸은 0~17 로 왼쪽에서 셉니다.",
    example: { title: "두 줄 적기", code: `${LCD_SETUP}\nlcd.Cursor(0, 0)\nlcd.Display("hello")\nlcd.Cursor(2, 0)\nlcd.Display("ESP32")` },
    tips: [LCD_TIP, "글은 영문·숫자·기호만 보여요."],
  },
  dev_lcd_clear: {
    concept: "LCD 화면의 글을 모두 지워요. 코드로는 lcd.Clear() 입니다. 같은 자리에 새 글을 적기 전에 지우면 앞의 글자가 남지 않아요.",
    example: {
      title: "글을 바꿔 가며 보여 주기",
      code: `${LCD_SETUP}\nwhile True:\n    lcd.Clear()\n    lcd.Cursor(0, 0)\n    lcd.Display("ON")\n    time.sleep(1)\n    lcd.Clear()\n    lcd.Cursor(0, 0)\n    lcd.Display("OFF")\n    time.sleep(1)`,
    },
    tips: [LCD_TIP],
  },
  dev_tm_setup: {
    concept: "네 자리 숫자와 가운데 점(:)을 보여 주는 숫자 화면(TM1637 모듈)을 준비해요. 선은 CLK · DIO 두 개면 되고, 화면을 다루는 tm 이 만들어져요. 보드에 tm1637.py 라이브러리가 함께 올라가요.",
    example: { title: "1234 보여 주기", code: `${TM_SETUP}tm.number(1234)` },
    tips: ["이름은 tm 으로 정해져 있어요.", "모듈의 VCC 는 3.3V, GND 는 GND 에 이어요."],
  },
  dev_tm_number: {
    concept: "숫자 하나를 오른쪽에 맞춰 보여 줘요. -999 부터 9999 까지 돼요. 코드로는 tm.number(42) 예요.",
    example: { title: "0부터 9999까지 세기", code: `${TM_SETUP}n = 0\nwhile n <= 9999:\n    tm.number(n)\n    time.sleep(0.1)\n    n = n + 1` },
    tips: [TM_TIP, "9999 보다 크면 9999 로, -999 보다 작으면 -999 로 보여요."],
  },
  dev_tm_numbers: {
    concept: "두 자리 숫자 둘을 가운데 점(:)을 사이에 두고 보여 줘요. 분:초, 시:분을 보여 줄 때 써요. 한 자리 숫자는 앞에 0 이 붙어요 (1, 5 → 01:05). 코드로는 tm.numbers(1, 5, True) 예요.",
    example: { title: "초시계", code: `${TM_SETUP}minute = 0\nsecond = 0\nwhile True:\n    tm.numbers(minute, second, True)\n    time.sleep(1)\n    second = second + 1\n    if second == 60:\n        second = 0\n        minute = minute + 1` },
    tips: [TM_TIP, "가운데 점을 끄기로 고르면 점 없이 네 자리만 보여요. 켜기 · 끄기를 번갈아 하면 시계처럼 깜빡여요."],
  },
  dev_tm_show: {
    concept: "글자를 왼쪽부터 네 칸까지 보여 줘요. 영문 · 숫자 · 빈칸 · - 를 쓸 수 있어요. 막대 일곱 개로 그리는 글자라 몇몇 글자(M, W, X)는 비슷한 모양으로 보여요. 네 칸을 다 채워 쓰세요 — 글자가 모자라면 남은 칸에 전에 있던 숫자가 그대로 남아요(빈칸으로 채우기: tm.show(\"End \")).",
    example: { title: "글자 바꿔 보여 주기", code: `${TM_SETUP}while True:\n    tm.show("PLAY")\n    time.sleep(1)\n    tm.show("End ")\n    time.sleep(1)` },
    tips: [TM_TIP, "한글과 . , 같은 기호는 보여 줄 수 없어요 (오류가 나요)."],
  },
  dev_tm_clear: {
    concept: "네 칸과 가운데 점을 모두 꺼요. 코드로는 tm.write([0, 0, 0, 0]) 이고, 네 칸에 \"모두 꺼짐\"(0)을 보냅니다.",
    example: { title: "숫자를 깜빡이기", code: `${TM_SETUP}while True:\n    tm.number(8888)\n    time.sleep(0.5)\n    tm.write([0, 0, 0, 0])\n    time.sleep(0.5)` },
    tips: [TM_TIP],
  },
  dev_tm_brightness: {
    concept: "숫자 화면의 밝기를 0(가장 어둡게)부터 7(가장 밝게)까지 정해요. 코드로는 tm.brightness(3) 예요.",
    example: { title: "어둡게 · 밝게", code: `${TM_SETUP}tm.number(7)\nwhile True:\n    tm.brightness(1)\n    time.sleep(0.5)\n    tm.brightness(7)\n    time.sleep(0.5)` },
    tips: [TM_TIP],
  },
};
