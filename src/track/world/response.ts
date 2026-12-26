import type { Device } from "../sim/circuit";
import type { Outputs } from "../sim/engine";
import type { Lesson } from "./lessons";
import type { Mission } from "./mission";

/** 장치에 보낸 값만 읽는다. 명령이 아직 없는 상태와 0을 구분한다. */
export function response(devices: readonly Device[], out: Outputs) {
  const pin = (n?: number) => (n === undefined ? undefined : out.pins[n]);
  const leds = devices.filter((d) => d.kind === "led").map((d) => pin(d.pin));
  const fan = devices.find((d) => d.kind === "fan");
  const rgb = devices.find((d) => d.kind === "rgb");
  const servo = devices.find((d) => d.kind === "servo");
  const tones = devices.filter((d) => d.kind === "buzzer").map((d) => out.tone[d.pin] || (d.active && pin(d.pin) ? 2300 : 0));
  return {
    leds,
    rgb: [pin(rgb?.r), pin(rgb?.g), pin(rgb?.b)],
    fan: (pin(fan?.inP) ?? 0) - (pin(fan?.inM) ?? 0),
    angle: servo && out.servo[servo.pin],
    hz: Math.max(0, ...tones),
    pump: pin(devices.find((d) => d.kind === "relay")?.pin),
    screen: out.oled?.join(" / "),
    digits: out.tm,
    web: out.phone?.lines.join(" / "),
  };
}

type Signal = ReturnType<typeof response>;
function sample(target: Lesson["target"], v: Signal) {
  switch (target) {
    case "traffic":
    case "wave":
      return v.leds.filter((x) => x && x > 0.5).length === 1 ? v.leds.findIndex((x) => x && x > 0.5) : undefined;
    case "light":
    case "toggle":
      return v.leds[0];
    case "bar":
      return v.leds.some((x) => x !== undefined) ? v.leds.map((x) => Number(!!x)).join("") : undefined;
    case "angle":
      return v.angle;
    case "pitch":
    case "sound":
      return v.hz || undefined;
    case "fan":
    case "reverse":
      return Math.sign(v.fan) || undefined;
    case "pump":
      return v.pump || undefined;
    case "color":
      return v.rgb.some((x) => x && x > 0.1) ? v.rgb.map((x) => Math.round((x ?? 0) * 4)).join("/") : undefined;
    case "digits":
      return v.digits?.includes("-") ? undefined : v.digits?.trim() || undefined;
    case "screen":
    case "web":
      return v[target]?.trim() || undefined;
  }
}

const targets = {
  traffic: [3, "세 신호가 하나씩 켜지면 성공이에요."],
  wave: [5, "다섯 곳에 한 번씩 빛이 닿으면 성공이에요."],
  light: [2, "밝기가 20%p 이상 달라져야 해요."],
  toggle: [2, "켜짐과 꺼짐을 모두 관찰해요."],
  bar: [2, "서로 다른 두 가지 불빛 배열을 만들어요."],
  angle: [2, "두 각도 명령이 30° 이상 달라야 해요."],
  pitch: [2, "서로 다른 두 주파수를 찾아요."],
  sound: [1, "부저가 울리면 성공이에요."],
  fan: [1, "모터에 회전 신호가 들어오면 성공이에요."],
  reverse: [2, "정방향과 역방향을 모두 찾아요."],
  pump: [1, "급수 신호가 켜지면 성공이에요."],
  color: [3, "서로 다른 세 색을 만들어요."],
  screen: [2, "화면에 다른 두 내용을 표시해요."],
  digits: [2, "숫자 표시가 바뀌면 성공이에요."],
  web: [2, "서로 다른 두 웹 응답을 확인해요."],
} as const;

export function challenge(lesson: Lesson, devices: readonly Device[]): Mission {
  const { title, goal, target } = lesson;
  const [count, success] = targets[target];
  return {
    id: target,
    title,
    goal,
    success,
    hints: ["완성 예시에서 출력이 바뀌는 순간을 먼저 살펴보세요.", success],
    explain: "같은 입력이라도 실행한 코드에 따라 장치에 보내는 값이 달라져요. 내 코드에서도 비교해 보세요.",
    check(o, memo) {
      if (!o.running || !o.outputs) return { progress: 0 };
      const value = sample(target, response(devices, o.outputs));
      const found = (memo.values ??= new Set()) as Set<string | number>;
      if (value !== undefined) {
        if (typeof value === "number" && (target === "light" || target === "angle")) {
          const min = Math.min(Number(memo.min ?? value), value),
            max = Math.max(Number(memo.max ?? value), value);
          memo.min = min;
          memo.max = max;
          const diff = max - min,
            limit = target === "angle" ? 30 : 0.2;
          return {
            progress: Math.min(1, diff / limit),
            done: diff >= limit,
            now: target === "angle" ? "각도 차이 " + Math.round(diff) + "°" : "밝기 차이 " + Math.round(diff * 100) + "%p",
          };
        }
        found.add(target === "toggle" ? Number(!!value) : value);
      }
      return {
        progress: Math.min(1, found.size / count),
        done: found.size >= count,
        now: "관찰한 결과 " + found.size + " / " + count,
      };
    },
  };
}
