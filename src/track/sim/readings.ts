import type { Simulator } from "./engine";

/** 완성 예시의 실제 입출력에서 표시값을 만든다. 센서를 다시 읽으면 잡음으로 값이 달라진다. */
export function simulationReadings(id: string | null, sim: Simulator): [string, string][] {
  const rows = new Map(sim.readings);
  const { servo, pins, serial } = sim.outputs;
  if (id === "49-auto-blind") {
    const manual = serial.at(-1) === "1";
    rows.clear();
    const channel = manual ? 35 : 34;
    const value = sim.readings.get(channel + "번 아날로그");
    if (value !== undefined) {
      rows.set(manual ? "수동 · 손잡이" : "자동 · 빛 센서", value);
      const condition = manual ? "값 × 180 ÷ 4095" : Number(value) < 1500 ? "값 < 1500" : Number(value) < 3000 ? "1500 ≤ 값 < 3000" : "값 ≥ 3000";
      rows.set(condition, "서보 " + servo[4] + "°");
    }
  } else if (id === "52-arm-signal") {
    rows.set("머리보다 높은 손", pins[14] ? "양손 → 노랑" : pins[13] ? "오른손 → 빨강" : pins[16] ? "왼손 → 초록" : "없음 → 꺼짐");
  } else if (id === "01-led" && pins[26] !== undefined) {
    rows.set("26번 출력", pins[26] ? "1 → LED 켜짐" : "0 → LED 꺼짐");
  }
  return [...rows];
}
