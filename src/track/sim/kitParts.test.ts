import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Scene3D } from "../wiring3d";
import { readDevices, SR_PIN_BASE } from "./circuit";
import { defaultInputs, Simulator, type Behavior } from "./engine";
import { readFlow } from "./flow";

/*
 * 키트 부품(74HC595 LED 8개 · 적외선 장애물 감지 센서) 시뮬레이션: 배선 키트 본보기(scripts/wiring/chapters/kit-demo.mjs)의
 * 장면을 그 자리에서 그려 읽는다 — 세 보드 모두 같은 핀(DS 23 · SHCP 5 · STCP 2, 장애물 DO 17)이어야 한다.
 */

const WIRING = join(import.meta.dirname, "../../../scripts/wiring");
type Builder = () => unknown;

async function scenes(): Promise<Record<string, Scene3D>> {
  const record = await import(/* @vite-ignore */ join(WIRING, "record.mjs"));
  const demo = await import(/* @vite-ignore */ join(WIRING, "chapters/kit-demo.mjs"));
  const out: Record<string, Scene3D> = {};
  for (const [name, fn] of Object.entries(demo.builders as Record<string, Builder>)) {
    record.startScene();
    fn();
    out[name] = record.endScene() as Scene3D;
  }
  return out;
}

const all = await scenes();
const BOARDS = ["Plus", "Devkit", "Expansion"] as const;

/** 학생 코드 show_bits(n) 과 같은 차례로 핀을 바꾼다 (STCP 0 → 8비트 밀기 → STCP 1) */
const showBits = (n: number): Behavior => (b) => {
  b.write(2, 0);
  for (let k = 7; k >= 0; k--) {
    b.write(5, 0);
    b.write(23, (n >> k) & 1);
    b.write(5, 1);
  }
  b.write(2, 1);
};

describe("74HC595 LED 8개", () => {
  for (const board of BOARDS) {
    const scene = all[`sr${board}`];
    it(`${board}: 칩은 DS 23 · SHCP 5 · STCP 2, LED 8개는 Q0~Q7 의 가짜 핀`, () => {
      const devices = readDevices(scene);
      expect(devices.find((d) => d.kind === "shift595")).toMatchObject({ ds: 23, shcp: 5, stcp: 2, base: SR_PIN_BASE });
      const leds = devices.flatMap((d) => (d.kind === "led" ? [d.pin] : []));
      expect([...leds].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7].map((k) => SR_PIN_BASE + k));
    });
    it(`${board}: 핀을 학생 코드처럼 바꾸면 k 번째 비트의 LED 가 켜진다 (show_bits(0b10100101))`, () => {
      const sim = new Simulator(readDevices(scene), showBits(0b10100101), defaultInputs());
      sim.step(1 / 60);
      const lit = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => sim.outputs.pins[SR_PIN_BASE + k]);
      expect(lit).toEqual([1, 0, 1, 0, 0, 1, 0, 1]);
    });
  }
  it("b.shift595(bits) 로 바로 보여도 같다 (show_bar(3) = 0b111)", () => {
    const sim = new Simulator(readDevices(all.srPlus), (b) => b.shift595(0b111), defaultInputs());
    sim.step(1 / 60);
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((k) => sim.outputs.pins[SR_PIN_BASE + k])).toEqual([1, 1, 1, 0, 0, 0, 0, 0]);
  });
  it("신호 흐름: 보드 → 칩 DS · SHCP · STCP 는 ESP32 → 부품", () => {
    const flow = readFlow(all.srDevkit);
    const out = flow.wires.filter((w) => w.role === "out").map((w) => w.text).join("\n");
    for (const n of ["DS", "SHCP", "STCP"]) expect(out).toContain(`74HC595 ${n}`);
  });
});

describe("적외선 장애물 감지 센서", () => {
  for (const board of BOARDS) {
    it(`${board}: DO → 17번, 앞에 물건이 있으면 0`, () => {
      const devices = readDevices(all[`obs${board}`]);
      const d = devices.find((x) => x.kind === "obstacle");
      expect(d).toMatchObject({ pin: 17 });
      const inputs = defaultInputs();
      const seen: number[] = [];
      const sim = new Simulator(devices, (b) => { seen.push(b.read(17)); }, inputs);
      sim.step(1 / 60);
      inputs.obstacle[d!.part] = true;
      sim.step(1 / 60);
      expect(seen).toEqual([1, 0]);
    });
  }
  it("신호 흐름: 센서 DO → 보드는 부품 → ESP32", () => {
    const flow = readFlow(all.obsDevkit);
    expect(flow.wires.find((w) => /DO/.test(w.text))?.role).toBe("in");
  });
});
