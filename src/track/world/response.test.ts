import { expect, it } from "vitest";
import { simFor, run } from "../sim/testing";
import { CARDS } from "../sim/engine";
import { lessons } from "./lessons";
import { MissionEngine } from "./mission";
import { challenge, response } from "./response";
for (const board of ["plus", "devkit", "expansion"] as const) {
  it.each(Object.entries(lessons))(board + " %s 완성 예시로 미션을 달성한다", (id, l) => {
    const sim = simFor(id, board),
      i = sim.inputs,
      m = new MissionEngine([challenge(l, sim.devices)]);
    for (let j = 0; j < 720; j++) {
      const k = Math.floor(j / 26),
        x = k % 2;
      if (j % 26 === 0) {
        for (const d of sim.devices) {
          i.knob[d.part] = x;
          i.pressed[d.part] = !!x;
          i.tilted[d.part] = !!x;
          i.gyro[d.part] = { pitch: x ? 60 : 0, roll: 0 };
          i.obstacle[d.part] = !!x;
          i.joy[d.part] = { x: x ? 1 : -1, y: 0, pressed: false };
          i.distance[d.part] = x ? 5 : 100;
        }
        i.sound = x;
        i.card = x ? CARDS.known : null;
        i.humidity = x ? 75 : 40;
        i.temp = x ? 34 : 18;
        i.light = x;
        i.motion = !!x;
        i.soil = 0;
        i.water = 1;
        i.aiLabel = x ? "박수" : "조용";
        i.aiCard = (id.startsWith("56") ? ["paper", "can", "plastic"] : ["red", "green", "blue"])[k % 3];
        i.body = { left: x ? 95 : 10, right: k % 4 > 1 ? 95 : 20, head: 70 };
        i.ir.push(x ? "OK" : "1");
        const b = sim.outputs.phone?.buttons;
        if (b?.length) i.web.push(b[k % b.length].path);
      }
      // 짧게, 두 번, 길게 누르기 / 시간 더하기 / 무작위로 켜진 LED에 대응하는 버튼 누르기
      if (id.startsWith("23") || id.startsWith("06") || id.startsWith("47")) {
        for (const d of sim.devices)
          if (d.kind === "button") {
            if (id.startsWith("23")) i.pressed[d.part] = [2, 3, 20, 21, 25, 26].includes(j) || (j >= 45 && j < 60);
            if (id.startsWith("06")) i.pressed[d.part] = d.pin === 14 && j > 3 && j < 10;
            if (id.startsWith("47"))
              i.pressed[d.part] = !!sim.outputs.pins[[13, 16, 17, 23, 32][[14, 27, 26, 25, 33].indexOf(d.pin)]] && j % 7 === 0;
          }
      }
      run(sim, 0.05);
      m.tick({ dt: 0.05, facts: {}, inputs: i, outputs: sim.outputs, running: true });
      if (m.state.status === "done") break;
    }
    expect(m.state.status, JSON.stringify(response(sim.devices, sim.outputs))).toBe("done");
    m.retry();
    m.tick({ dt: 0.05, facts: {}, inputs: i, outputs: sim.outputs, running: false });
    expect(m.state.progress).toBe(0);
  });
}
