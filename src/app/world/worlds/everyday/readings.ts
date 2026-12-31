import type { EverydayId } from "@/track/world/everyday";
import type { response } from "@/track/world/response";
import type { ViewerState } from "../../../track/wiring3d/store";
import { unmeasured } from "../../api";

export function everydayReadings(id: EverydayId, s: ViewerState, v: ReturnType<typeof response>): [string, string][] {
  const i = s.sim?.inputs;
  if (!i) return [];
  const rows: [string, string][] = [];
  const pc = (n: number) => Math.round(100 * n) + "%";
  const add = (key: string, value: string) => rows.push([key, value]);
  const knob = s.devices.find((d) => d.kind === "pot");
  if (knob) add("손잡이", unmeasured(s, knob) ? "측정 전" : pc(i.knob[knob.part] ?? 0.5));
  const dht = s.devices.find((d) => d.kind === "dht");
  if (dht && !unmeasured(s, dht)) {
    const t = Math.round(i.temp),
      h = Math.round(i.humidity);
    add("온도 · 습도", t + "℃ · " + h + "%");
    if (id === "15-temp-humidity") add("불쾌지수 예상", (0.81 * t + 0.01 * h * (0.99 * t - 14.3) + 46.3).toFixed(1));
  }
  if (id === "14-light-sensor" && !s.world?.real) add("주변 밝기", pc(i.light));
  if (id === "03-traffic-light" || id === "90-first-signal")
    add("신호", ["빨강", "노랑", "초록"].filter((_, k) => !!v.leds[k]).join(" · ") || "꺼짐");
  if(id==="23-button-king" && s.world?.facts.press)add("버튼",String(s.world.facts.press));
  if (id === "27-led-bar") add("표시등", v.leds.filter(Boolean).length + " / 8");
  if (v.leds.length === 1 && v.leds[0] !== undefined) add("LED 출력", pc(v.leds[0]));
  if (v.angle !== undefined) add("서보 명령", Math.round(v.angle) + "°");
  if (v.rgb.some((x) => x !== undefined)) add("R · G · B", v.rgb.map((x) => pc(x ?? 0)).join(" "));
  if (id === "17-ultrasonic" && !s.world?.real) add("코드가 읽은 거리", s.sim?.outputs.serial.at(-1) ?? "예열 중");
  if (id === "07-fan") add("환풍기", v.fan ? (v.fan > 0 ? "정방향 " : "역방향 ") + pc(Math.abs(v.fan)) : "정지");
  if (v.hz) add("부저", v.hz + " Hz");
  if (v.digits) add("남은 시간", v.digits);
  return rows;
}
