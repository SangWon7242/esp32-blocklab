import { describe, expect, it } from "vitest";
import { readDevices } from "../sim/circuit";
import { defaultInputs, Simulator } from "../sim/engine";
import { allRecipes, parseProjectId } from "./recipe";
import { DEMO_PERIOD, realPlan } from "./real";
import { projectScene } from "./scene";
import { projectBehavior } from "./sim";

const setup = (id: string) => {
  const r = parseProjectId(id)!;
  const scene = projectScene(r);
  return { r, scene, plan: realPlan(r, scene.index) };
};

describe("실물 따라가기", () => {
  it("읽는 식은 변수 · 핀 값뿐이다 (센서를 다시 재지 않는다)", () => {
    expect(setup("mix-ultrasonic-led-servo").plan.exprs).toEqual(["d", "led.value()", "servo.duty_u16()"]);
    expect(setup("mix-rfid-servo-oled").plan.exprs).toEqual(["servo.duty_u16()"]);
    expect(setup("mix-sound-oled").plan.exprs).toEqual([]);
    // 움직이는 부품을 고르지 않으면 보드의 파란 LED
    expect(setup("mix-tilt-button-and").plan.exprs).toEqual(["tilt.value()", "button.value()", "led.value()"]);
  });

  it("실물 값이 모형의 세상을 고친다", () => {
    const { plan, scene } = setup("mix-ultrasonic-led-servo");
    const inputs = defaultInputs();
    expect(plan.apply(["7", "1", "8118"], inputs)).toBe(true);
    expect(inputs.distance[scene.index.ultrasonic]).toBe(7);
    expect(plan.apply(["80", "0", "1638"], inputs)).toBe(false);
    expect(inputs.distance[scene.index.ultrasonic]).toBe(80);
  });

  it("빈 값은 건드리지 않고, 움직이는 부품을 하나도 못 읽으면 null", () => {
    const { plan, scene } = setup("mix-ultrasonic-led-servo");
    const inputs = defaultInputs();
    inputs.distance[scene.index.ultrasonic] = 33;
    expect(plan.apply([null, null, null], inputs)).toBeNull();
    expect(inputs.distance[scene.index.ultrasonic]).toBe(33);
    // 하나라도 켜져 있으면 켜진 것
    expect(plan.apply([null, "0", "8118"], inputs)).toBe(true);
  });

  it("흙 · 버튼 · 빛 값을 거꾸로 푼다", () => {
    const soil = setup("mix-soil-relay");
    const i = defaultInputs();
    soil.plan.apply(["300", "1"], i);
    expect(i.soil).toBe(0);
    soil.plan.apply(["3600", "0"], i);
    expect(i.soil).toBe(1);

    const button = setup("mix-button-led");
    const j = defaultInputs();
    button.plan.apply(["0", "1"], j);
    expect(j.pressed[button.scene.index.button]).toBe(true);

    // 빛: 엔진이 만든 값을 넣으면 같은 밝기로 돌아온다
    const light = setup("mix-light-led");
    for (const lux of [0.05, 0.3, 0.75]) {
      const k = defaultInputs();
      const adc = 4095 - 4095 * (lux / (lux + 0.25)) * 1.25;
      light.plan.apply([String(Math.round(adc)), "0"], k);
      expect(k.light).toBeCloseTo(lux, 1);
    }
  });

  it("가짜 보드 시연: 평소에는 꺼지고 물결의 꼭대기에서 켜진다 (모든 조합)", () => {
    for (const r of allRecipes()) {
      const plan = realPlan(r, projectScene(r).index);
      if (!plan.exprs.length) continue;
      const idle = plan.demo(0), peak = plan.demo(DEMO_PERIOD / 2);
      expect(idle).toHaveLength(plan.exprs.length);
      const readable = plan.apply(idle, defaultInputs());
      if (readable === null) continue; // 화면(OLED)만 있는 조합: 켜짐을 읽을 부품이 없다
      expect(readable, r.id).toBe(false);
      expect(plan.apply(peak, defaultInputs()), r.id).toBe(true);
    }
  });

  it("실물이 켜면 규칙과 달라도 모형이 켜진다", () => {
    const { r, scene } = setup("mix-ultrasonic-led");
    let real: boolean | null = null;
    const sim = new Simulator(readDevices(scene), projectBehavior(r, { real: () => real }), defaultInputs());
    const led = r.pins.get("led")!.pin;
    const run = (sec: number) => { for (let t = 0; t < sec; t += 0.05) sim.step(0.05); };
    sim.inputs.distance[scene.index.ultrasonic] = 100;
    run(3);
    expect(sim.outputs.pins[led] ?? 0).toBe(0);
    real = true;
    run(1);
    expect(sim.outputs.pins[led]).toBe(1);
    real = false;
    run(1);
    expect(sim.outputs.pins[led]).toBe(0);
    // 실물이 멈추면 다시 규칙대로 (가까이 대면 켜진다)
    real = null;
    sim.inputs.distance[scene.index.ultrasonic] = 5;
    run(1);
    expect(sim.outputs.pins[led]).toBe(1);
  });
});
