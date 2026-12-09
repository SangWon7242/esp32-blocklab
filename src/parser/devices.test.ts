import { describe, expect, it } from "vitest";
import { codeToBlocks } from "./index";
import { workspaceJsonToCode } from "@/codegen";
import { normalizeCode } from "./normalize";
import type { BlockJson } from "./types";

const body = (code: string): BlockJson[] => {
  const r = codeToBlocks(code);
  if (!r.ok) throw new Error(r.error.message);
  const start = (r.json.blocks.blocks as BlockJson[]).find((b) => b.type === "start_program");
  const out: BlockJson[] = []; let cur = start?.inputs?.BODY?.block;
  while (cur) { out.push(cur); cur = cur.next?.block; }
  return out;
};
const roundtrip = (src: string) => { const r = codeToBlocks(src); if (!r.ok) throw new Error(); return { out: workspaceJsonToCode(r.json), unparsed: r.unparsed }; };

describe("레지스트리 접기", () => {
  it("서보 3줄은 서보, PWM 2줄은 PWM, 핀 1줄은 핀으로 접힌다 (우선순위)", () => {
    const b = body("servo = PWM(Pin(4))\nservo.freq(50)\nservo.duty_u16(1638)\npwm = PWM(Pin(2))\npwm.freq(1000)\nled = Pin(26, Pin.OUT)\n");
    expect(b.map((x) => x.type)).toEqual(["esp_servo_setup", "esp_pwm_setup", "esp_pin_setup"]);
  });
  it("서보 각도는 set_angle(servo, 각도) 꼴만 각도 블록, duty_u16(8100) 숫자는 서보든 PWM 이든 세기 블록 (lib-v1.17.0)", () => {
    const b = body("servo = PWM(Pin(4))\nservo.freq(50)\nservo.duty_u16(1638)\npwm = PWM(Pin(2))\npwm.freq(1000)\n\ndef set_angle(servo, angle):\n    servo.duty_u16(1638 + angle * 36)\n\nset_angle(servo, 180)\nservo.duty_u16(8100)\npwm.duty_u16(8100)\n");
    // 도우미 def 는 따로 함수 블록이라 본문에는 없다
    expect(b.slice(2).map((x) => x.type)).toEqual(["dev_servo_angle", "esp_pwm_duty", "esp_pwm_duty"]);
  });
  it("도우미 def 가 없어도 준비는 접힌다 (도우미 def 는 따로 함수 블록)", () => {
    const withHelper = "trig = Pin(13, Pin.OUT)\necho = Pin(12, Pin.IN)\n\ndef get_distance():\n    trig.value(1)\n    time.sleep_us(10)\n    trig.value(0)\n    while not echo.value():\n        pass\n    start = time.ticks_us()\n    while echo.value():\n        pass\n    stop = time.ticks_us()\n    t = time.ticks_diff(stop, start) // 2\n    return int(340 * t // 10000)\n\nprint(get_distance())\n";
    expect(body(withHelper).map((x) => x.type)).toEqual(["esp_ultrasonic_setup", "esp_print"]);
    const r = codeToBlocks(withHelper);
    if (!r.ok) throw new Error();
    expect((r.json.blocks.blocks as BlockJson[]).map((b) => [b.type, b.fields?.NAME])).toEqual([["procedures_defreturn", "get_distance"], ["start_program", undefined]]);
    expect(body("trig = Pin(13, Pin.OUT)\necho = Pin(12, Pin.IN)\n").map((x) => x.type)).toEqual(["esp_ultrasonic_setup"]);
  });
  it("pins = [...] 는 flow_leds 를 정의·호출하거나 pins 를 다른 데서 안 쓸 때 흐르는 LED 준비, 아니면 리스트 만들기", () => {
    expect(body("pins = [18, 5]\nprint(pins)\n").map((x) => x.type)).toEqual(["list_create_from", "esp_print"]);
    expect(body("pins = [18, 5]\nflow_leds(100)\n")[0].type).toBe("dev_flow_setup");
    // 준비 블록만 둔 프로그램(pins 를 아무도 읽지 않는다)도 흐르는 LED 준비로 돌아온다
    expect(body("pins = [18, 5]\nprint(1)\n").map((x) => x.type)).toEqual(["dev_flow_setup", "esp_print"]);
  });
  it("접힌 장치의 준비 줄 주석은 준비 블록 코멘트로 남는다", () => {
    const { out } = roundtrip("servo = PWM(Pin(4))  # 문\nservo.freq(50)\nservo.duty_u16(1638)\n");
    expect(out).toContain("servo = PWM(Pin(4))  # 문");
  });
  it("알려진 import 는 사라지고 다시 생긴다", () => {
    const { out, unparsed } = roundtrip("from machine import Pin\nimport time\nled = Pin(26, Pin.OUT)\ntime.sleep(1)\n");
    expect(normalizeCode(out)).toEqual(["from machine import Pin", "import time", "led = Pin(26, Pin.OUT)", "time.sleep(1)"]);
    expect(unparsed).toEqual([]);
  });
});
