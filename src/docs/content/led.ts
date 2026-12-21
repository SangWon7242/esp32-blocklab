import type { BlockContent } from "../types";

const RGB_SETUP = [
  "red = PWM(Pin(27))", "green = PWM(Pin(25))", "blue = PWM(Pin(26))",
  "red.freq(1000)", "green.freq(1000)", "blue.freq(1000)",
  "", "",
  "def set_color(r, g, b):", "    red.duty(r * 10)", "    green.duty(g * 10)", "    blue.duty(b * 10)",
  "", "",
].join("\n");

const FLOW_SETUP = [
  "pins = [18, 5, 14, 17, 26]",
  "", "",
  "def flow_leds(ms):", "    for pin in pins:", "        led = Pin(pin, Pin.OUT)", "        led.value(1)", "        time.sleep_ms(ms)", "        led.value(0)",
  "", "",
].join("\n");

/** 74HC595 + LED 8개: 준비 세 줄과 show_bits 도우미 (키트 배선 DS 23 · SHCP 5 · STCP 2) */
const SR_SETUP = [
  "ds = Pin(23, Pin.OUT)", "shcp = Pin(5, Pin.OUT)", "stcp = Pin(2, Pin.OUT)",
  "", "",
  "def show_bits(n):",
  "    stcp.value(0)",
  "    for k in range(7, -1, -1):",
  "        bit = (n >> k) & 1",
  "        shcp.value(0)",
  "        ds.value(bit)",
  "        shcp.value(1)",
  "    stcp.value(1)",
  "", "",
].join("\n");
const SR_BAR = "def show_bar(k):\n    show_bits(2 ** k - 1)\n\n\n";
const SR_TIP = "먼저 74HC595 준비 블록이 있어야 해요.";

const LED_PWM_SETUP = "led = PWM(Pin(26))\nled.freq(1000)";

/** LED 카테고리 블록 설명 (src/devices/specs/led.ts) */
export const ledContent: Record<string, BlockContent> = {
  dev_led_blink: {
    concept: "LED 를 켰다 끄기를 정한 번만큼 되풀이해요. 블록 하나가 for 반복과 켜기·기다리기·끄기·기다리기 네 줄을 만들어 줍니다. 간격은 켜져 있는 시간이자 꺼져 있는 시간이에요.",
    example: {
      title: "LED 를 세 번 깜빡이기",
      code: "led = Pin(26, Pin.OUT)\nfor i in range(3):\n    led.value(1)\n    time.sleep(0.5)\n    led.value(0)\n    time.sleep(0.5)",
    },
    tips: ["LED 는 먼저 핀 준비 블록(출력)으로 준비해요.", "코드를 블록으로 바꾸면 반복 블록과 켜기·끄기 블록으로 돌아와요. 뜻은 같아요."],
  },
  dev_led_pwm_setup: {
    concept: "밝기를 조절할 수 있는 LED 를 준비해요. 핀을 PWM 으로 만들고 주파수를 1000Hz 로 정해서 밝기 블록과 세기 블록을 쓸 수 있게 합니다.",
    example: { title: "LED 를 30% 밝기로 켜기", code: `${LED_PWM_SETUP}\nled.duty(30 * 10)` },
    tips: ["이름을 led 로 시작하게 지어야 코드를 블록으로 바꿀 때 이 블록으로 돌아와요."],
  },
  dev_led_brightness: {
    concept: "LED 밝기를 0~100 퍼센트로 정해요. 블록이 퍼센트에 10을 곱해 세기(0~1000)로 바꾼 led.duty(50 * 10) 같은 코드를 만듭니다. 0 이면 꺼지고 100 이면 가장 밝아요.",
    example: {
      title: "어둡게, 밝게 번갈아 켜기",
      code: `${LED_PWM_SETUP}\nwhile True:\n    led.duty(10 * 10)\n    time.sleep(1)\n    led.duty(100 * 10)\n    time.sleep(1)`,
    },
  },
  dev_pwm_duty10: {
    concept: "PWM 세기를 0~1023 사이 수로 정해요. 0 은 꺼짐, 1023 은 가장 세게입니다. 코드로는 led.duty(값) 이고, 밝기 LED 나 PWM 핀의 세기를 정할 때 씁니다.",
    example: {
      title: "세기를 바꿔 가며 켜기",
      code: `${LED_PWM_SETUP}\nwhile True:\n    led.duty(100)\n    time.sleep(1)\n    led.duty(1023)\n    time.sleep(1)`,
    },
    tips: ["0~65535 로 정하는 세기 블록(duty_u16)과 범위가 달라요. 512 는 절반쯤이에요."],
  },
  dev_rgb_setup: {
    concept: "빨강·초록·파랑 세 핀으로 RGB LED 를 준비해요. 세 빛의 세기를 섞어 여러 색을 만들며, 색 블록을 쓰면 색을 정하는 set_color(r, g, b) 함수가 함께 만들어집니다. 이름은 red, green, blue 로 정해져 있어요.",
    example: { title: "빨강, 파랑 차례로 켜기", code: `${RGB_SETUP}set_color(100, 0, 0)\ntime.sleep(1)\nset_color(0, 0, 100)` },
  },
  dev_rgb_colour: {
    concept: "색 고르기 칸에서 고른 색으로 RGB LED 를 켜요. 고른 색을 빨강·초록·파랑 세 밝기(0~100%)로 바꿔 set_color(100, 41, 71) 처럼 부릅니다.",
    example: { title: "분홍색으로 켜기", code: `${RGB_SETUP}set_color(100, 41, 71)` },
    tips: ["먼저 RGB LED 준비 블록이 있어야 해요."],
  },
  dev_rgb_set: {
    concept: "빨강·초록·파랑 밝기를 0~100(%) 수로 직접 정해요. 셋 다 100 이면 흰색, 셋 다 0 이면 꺼집니다. 변수나 계산 블록을 끼우면 색이 조금씩 바뀌게 할 수도 있어요.",
    example: {
      title: "파랑에서 빨강으로 바뀌기",
      code: `${RGB_SETUP}level = 0\nwhile level <= 100:\n    set_color(level, 0, 100 - level)\n    level = level + 20\n    time.sleep(0.5)`,
    },
  },
  dev_rgb_off: {
    concept: "RGB LED 를 꺼요. 코드로는 set_color(0, 0, 0) 이고, 세 빛을 모두 0 으로 만듭니다.",
    example: { title: "초록으로 1초 켰다 끄기", code: `${RGB_SETUP}set_color(0, 100, 0)\ntime.sleep(1)\nset_color(0, 0, 0)` },
    tips: ["코드를 블록으로 바꾸면 검은색 RGB 색 블록으로 돌아와요. 뜻은 같아요."],
  },
  dev_flow_setup: {
    concept: "여러 LED 를 차례로 켜는 흐르는 LED 를 준비해요. 핀 번호 목록을 pins 로 만들고, 차례로 켜기 블록을 쓰면 목록의 LED 를 하나씩 켰다 끄는 flow_leds(ms) 함수가 함께 만들어집니다.",
    example: { title: "LED 가 계속 흐르게 하기", code: `${FLOW_SETUP}while True:\n    flow_leds(100)` },
    tips: ["핀 목록은 18, 5, 14 처럼 쉼표로 나눠 적어요."],
  },
  dev_flow_run: {
    concept: "목록의 LED 를 하나씩 차례로 켰다 꺼요. 간격(ms)은 LED 하나가 켜져 있는 시간이라서 작을수록 빨리 흘러갑니다. 코드로는 flow_leds(100) 이에요.",
    example: { title: "느리게, 빠르게 흐르기", code: `${FLOW_SETUP}flow_leds(300)\nflow_leds(50)` },
  },
  dev_sr_setup: {
    concept: "74HC595 칩으로 LED 8개를 다룰 준비를 해요. 보드 핀은 셋(ds · shcp · stcp)만 쓰고, 칩이 Q0~Q7 여덟 다리로 LED 를 켜 줍니다. ds 에 0 이나 1 을 두고 shcp 를 톡 치면 한 칸씩 밀려 들어가고, 여덟 칸을 다 밀면 stcp 를 톡 쳐서 한꺼번에 내보내요.",
    example: { title: "LED 8개 모두 켜기", code: `${SR_SETUP}show_bits(255)` },
    tips: ["이름(ds, shcp, stcp)은 칩 다리 이름과 같게 정해져 있어요. 바꾸면 코드를 블록으로 바꿀 때 이 블록으로 돌아오지 않아요.", "칩의 VCC 와 MR 은 3.3V, GND 와 OE 는 GND 에 이어요."],
  },
  dev_sr_bits: {
    concept: "0~255 숫자 하나로 LED 8개를 한꺼번에 정해요. 숫자를 0 과 1 여덟 칸(2진수)으로 보고, 1 인 칸의 LED 가 켜집니다. 1 은 Q0 만, 5(0b101)는 Q0 · Q2, 255 는 모두 켜져요. 코드로는 show_bits(5) 예요.",
    example: {
      title: "0부터 255까지 2진수로 세기",
      code: `${SR_SETUP}n = 0\nwhile n <= 255:\n    show_bits(n)\n    time.sleep(0.2)\n    n = n + 1`,
    },
    tips: [SR_TIP, "show_bits(0) 은 모두 꺼요.", "n 의 k 번째 칸은 (n >> k) & 1 로 꺼내요. >> 는 칸을 오른쪽으로 밀고, & 1 은 맨 끝 칸만 남겨요."],
  },
  dev_sr_bar: {
    concept: "Q0 부터 정한 개수만큼 LED 를 켜서 막대그래프를 만들어요. 3 이면 앞의 세 개가 켜지고 나머지는 꺼집니다. 센서 값을 0~8 로 바꿔 넣으면 값이 클수록 막대가 길어져요. 코드로는 show_bar(3) 이에요.",
    example: {
      title: "가변저항을 돌리면 막대가 길어지기",
      code: `knob = ADC(Pin(34))\nknob.atten(ADC.ATTN_11DB)\nknob.width(ADC.WIDTH_12BIT)\n${SR_SETUP}${SR_BAR}while True:\n    show_bar(knob.read() * 8 // 4095)\n    time.sleep(0.1)`,
    },
    tips: [SR_TIP, "2 ** k - 1 은 아래 k 칸이 모두 1 인 수예요 (3 → 7 = 0b111).", "0~8 밖의 수를 넣으면 이상하게 켜져요."],
  },
};
