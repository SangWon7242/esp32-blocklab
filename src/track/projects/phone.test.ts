import { describe, expect, it } from "vitest";
import { CARDS, defaultInputs } from "../sim/engine";
import { PHONE_MINUTES, RATE_MAX, checkPhoneMessage, cleanPhoneMessage, newPhoneDevice, parsePhoneMessage, parsePhoneState, phoneControls, phoneGate, phoneState } from "./phone";
import { allRecipes, parseProjectId } from "./recipe";
import { projectScene } from "./scene";

const D = "abcdefgh1234";
const recipe = (id: string) => parseProjectId(id)!;
const gateOf = (id: string) => phoneGate(recipe(id), projectScene(recipe(id)).index);

describe("폰 조작 칸", () => {
  it("모든 조합: 알아채는 부품마다 조작 칸이 있고 id 가 겹치지 않는다", () => {
    for (const r of allRecipes()) {
      const controls = phoneControls(r);
      expect(controls.length, r.id).toBeGreaterThanOrEqual(r.inputs.length);
      expect(new Set(controls.map((c) => c.id)).size, r.id).toBe(controls.length);
      for (const c of controls) {
        expect(c.id).toMatch(/^[a-z-]{2,16}$/);
        if (c.kind === "range") {
          expect(c.min).toBeLessThan(c.max);
          expect(c.start).toBeGreaterThanOrEqual(c.min);
          expect(c.start).toBeLessThanOrEqual(c.max);
        }
      }
    }
  });

  it("카드 리더기는 등록된 카드 · 모르는 카드 두 칸", () => {
    expect(phoneControls(recipe("mix-rfid-servo")).map((c) => c.id)).toEqual(["rfid", "rfid-x"]);
  });
});

describe("폰에서 온 것 따지기", () => {
  it("모양이 조금이라도 다르면 버린다", () => {
    const bad: unknown[] = [
      null, 1, "x", [], {}, { c: "ultrasonic", v: 10 }, { c: "ultrasonic", v: "10", d: D }, { c: "ultrasonic", v: NaN, d: D },
      { c: "ultrasonic", v: Infinity, d: D }, { c: "ultrasonic", v: 10, d: "short" }, { c: "ultrasonic", v: 10, d: "ABCDEFGH1234" },
      { c: "ultrasonic", v: 10, d: D, extra: 1 }, { c: "__proto__", v: 1, d: D }, { c: "a".repeat(40), v: 1, d: D }, { c: 3, v: 1, d: D },
    ];
    for (const raw of bad) expect(parsePhoneMessage(raw), JSON.stringify(raw)).toBeNull();
    expect(parsePhoneMessage({ c: "ultrasonic", v: 10, d: D })).toEqual({ c: "ultrasonic", v: 10, d: D });
  });

  it("이 프로젝트에 없는 부품의 칸은 받지 않는다", () => {
    const r = recipe("mix-ultrasonic-led");
    expect(cleanPhoneMessage(r, { c: "soil", v: 10, d: D })).toBeNull();
    expect(cleanPhoneMessage(r, { c: "led", v: 1, d: D })).toBeNull();
    expect(checkPhoneMessage("mix-nope", { c: "ultrasonic", v: 10, d: D })).toBeNull();
    expect(checkPhoneMessage("17-ultrasonic", { c: "ultrasonic", v: 10, d: D })).toBeNull();
  });

  it("숫자는 칸의 범위로 자르고, 누르는 칸은 0 · 1 만 남긴다", () => {
    expect(checkPhoneMessage("mix-ultrasonic-led", { c: "ultrasonic", v: 99999, d: D })?.v).toBe(100);
    expect(checkPhoneMessage("mix-ultrasonic-led", { c: "ultrasonic", v: -5, d: D })?.v).toBe(2);
    expect(checkPhoneMessage("mix-ultrasonic-led", { c: "ultrasonic", v: 12.6, d: D })?.v).toBe(13);
    expect(checkPhoneMessage("mix-button-led", { c: "button", v: 7, d: D })?.v).toBe(0);
    expect(checkPhoneMessage("mix-button-led", { c: "button", v: 1, d: D })?.v).toBe(1);
  });

  it("받아들인 값만 모형의 세상에 들어간다", () => {
    const r = recipe("mix-ultrasonic-button-led-and");
    const part = projectScene(r).index;
    const gate = phoneGate(r, part);
    const inputs = defaultInputs();
    gate.accept({ c: "ultrasonic", v: 7, d: D }, 0)?.(inputs);
    gate.accept({ c: "button", v: 1, d: D }, 1)?.(inputs);
    expect(inputs.distance[part.ultrasonic]).toBe(7);
    expect(inputs.pressed[part.button]).toBe(true);
    expect(gate.accept({ c: "soil", v: 0, d: D }, 2)).toBeNull();
    expect(inputs.soil).toBe(defaultInputs().soil);
  });

  it("카드 · 흙 · 밝기", () => {
    const inputs = defaultInputs();
    gateOf("mix-rfid-servo").accept({ c: "rfid", v: 1, d: D }, 0)?.(inputs);
    expect(inputs.card).toBe(CARDS.known);
    gateOf("mix-rfid-servo").accept({ c: "rfid-x", v: 1, d: D }, 0)?.(inputs);
    expect(inputs.card).toBe(CARDS.unknown);
    gateOf("mix-rfid-servo").accept({ c: "rfid", v: 0, d: D }, 0)?.(inputs);
    expect(inputs.card).toBeNull();
    gateOf("mix-soil-relay").accept({ c: "soil", v: 10, d: D }, 0)?.(inputs);
    expect(inputs.soil).toBeCloseTo(0.1);
    gateOf("mix-light-led").accept({ c: "light", v: 0, d: D }, 0)?.(inputs);
    expect(inputs.light).toBe(0);
  });

  it("먼저 이어진 폰 한 대만 받는다", () => {
    const gate = gateOf("mix-ultrasonic-led");
    expect(gate.connected).toBe(false);
    expect(gate.accept({ c: "ultrasonic", v: 10, d: D }, 0)).not.toBeNull();
    expect(gate.connected).toBe(true);
    expect(gate.accept({ c: "ultrasonic", v: 10, d: "zzzzzzzz9999" }, 10)).toBeNull();
    expect(gate.accept({ c: "ultrasonic", v: 11, d: D }, 20)).not.toBeNull();
  });

  it("너무 잦으면 버린다 (1초에 RATE_MAX 개까지), 1초 뒤에는 다시 받는다", () => {
    const gate = gateOf("mix-ultrasonic-led");
    let taken = 0;
    for (let k = 0; k < RATE_MAX + 20; k++) if (gate.accept({ c: "ultrasonic", v: 10, d: D }, k)) taken++;
    expect(taken).toBe(RATE_MAX);
    expect(gate.accept({ c: "ultrasonic", v: 10, d: D }, 1500)).not.toBeNull();
  });
});

describe("화면 → 폰", () => {
  it("켜졌는지 하나만 보낸다", () => {
    expect(phoneState(true)).toEqual({ o: 1 });
    expect(parsePhoneState({ o: 0 })).toEqual({ o: 0 });
    for (const raw of [null, {}, { o: 2 }, { o: 1, name: "x" }, [1]]) expect(parsePhoneState(raw)).toBeNull();
  });

  it("폰 이름표는 받는 모양에 맞고, 주소는 10분", () => {
    const d = newPhoneDevice();
    expect(parsePhoneMessage({ c: "button", v: 1, d })).not.toBeNull();
    expect(newPhoneDevice()).not.toBe(d);
    expect(PHONE_MINUTES).toBe(10);
  });
});
