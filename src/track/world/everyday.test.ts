import { expect, it } from "vitest";
import { device, run, simFor } from "../sim/testing";
import { applications } from "./everyday";
import { response } from "./response";
import { worldKind } from "./registry";
import { CARDS } from "../sim/engine";

it("생활 장면 26개에 서로 다른 장소와 관찰 활동이 있다", () => {
  const places = Object.values(applications);
  expect(places.length).toBe(26);
  expect(new Set(places.map(([name]) => name)).size).toBe(26);
  for (const id of Object.keys(applications)) expect(worldKind(id)).toBe("world");
});

it("주차 경고는 예제의 15cm 미만에서만 켜진다", () => {
  const s = simFor("17-ultrasonic");
  run(s, 2.1); // 초음파 센서 예열
  for (const cm of [16, 14, 16]) {
    s.inputs.distance[device(s, "ultrasonic").part] = cm;
    run(s, 1);
    expect(response(s.devices, s.outputs).leds[0]).toBe(Number(cm < 15));
  }
});
it("카드의 종류에 따라 도서관 인증등이 바뀐다", () => {
  const s = simFor("22-rfid");
  s.inputs.card = CARDS.unknown;
  run(s, 0.5);
  expect(response(s.devices, s.outputs).leds[0]).toBeFalsy();
  s.inputs.card = CARDS.known;
  run(s, 0.5);
  expect(response(s.devices, s.outputs).leds[0]).toBe(1);
  s.inputs.card = null;
  run(s, 1.2);
  expect(response(s.devices, s.outputs).leds[0]).toBe(0);
});
it("잔량 모형의 양 끝에서 LED가 0개와 8개 켜진다", () => {
  const s = simFor("27-led-bar");
  for (const n of [0, 1]) {
    s.inputs.knob[device(s, "pot").part] = n;
    run(s, 0.4);
    expect(response(s.devices, s.outputs).leds.filter(Boolean)).toHaveLength(n * 8);
  }
});
