import { describe, expect, it } from "vitest";
import { beside, cones, drive, drivingMissions, gates, offRoad, ROAD, stars, startCar, track, type CarState, type Stick } from "./drive";
import { MissionEngine } from "./mission";

const DT = 1 / 60;
/** 길을 보고 모는 사람: 조금 앞의 길 쪽으로 민다 */
function driver(car: CarState, push: (x: number, z: number) => Stick, sec = 60) {
  let at = 0;
  for (let t = 0; t < sec && !car.laps; t += DT) {
    while (Math.hypot(track[at][0] - car.x, track[at][1] - car.z) < 34) at = (at + 1) % track.length;
    const dx = track[at][0] - car.x, dz = track[at][1] - car.z, l = Math.hypot(dx, dz);
    drive(car, push(dx / l, dz / l), DT);
  }
  return car;
}
const facts = (c: CarState) => ({ laps: c.laps, gates: c.passed, stars: c.got.size, cones: c.down.size, lastStars: c.last.stars, lastCones: c.last.cones });

describe("조이스틱 주행", () => {
  it("민 쪽으로 달리고, 놓으면 선다", () => {
    const car = startCar();
    for (let i = 0; i < 60; i++) drive(car, { x: 1, y: 0 }, DT);
    expect(car.x).toBeGreaterThan(60);
    for (let i = 0; i < 60; i++) drive(car, { x: 0, y: 0 }, DT);
    expect(car.speed).toBe(0);
    const { z } = car;
    for (let i = 0; i < 60; i++) drive(car, { x: 0, y: -1 }, DT);
    expect(car.z).toBeLessThan(z - 30);
  });
  it("살짝 밀면 천천히 달린다", () => {
    const far = (x: number) => { const car = startCar(); for (let i = 0; i < 40; i++) drive(car, { x, y: 0 }, DT); return car.x; };
    expect(far(0.4)).toBeLessThan(far(1) * 0.6);
  });
  it("가운데 잡음 · 끊긴 입력으로는 움직이지 않는다", () => {
    const car = startCar();
    for (let i = 0; i < 30; i++) drive(car, { x: 0.08, y: -0.12 }, DT);
    expect(car).toEqual(startCar());
    drive(car, { x: 1, y: 0 }, DT);
    const { x } = car;
    drive(car, undefined, DT);
    expect([car.x, car.speed]).toEqual([x, 0]);
  });
  it("아날로그로도, 방향키 여덟 방향으로도 한 바퀴를 돈다", () => {
    expect(driver(startCar(), (x, y) => ({ x, y })).laps).toBe(1);
    const key = (v: number) => (Math.abs(v) > 0.38 ? Math.sign(v) : 0);
    expect(driver(startCar(), (x, z) => ({ x: key(x), y: key(z) })).laps).toBe(1);
  });
  it("코드가 X 만 읽으면 핸들이 되어 그것만으로 한 바퀴를 돈다", () => {
    const car = startCar();
    drive(car, { x: 0, y: null }, DT);
    expect(car.x).toBe(startCar().x); // 핸들을 건드리기 전에는 출발하지 않는다
    drive(car, { x: 0.3, y: null }, DT);
    let at = 0;
    for (let t = 0; t < 60 && !car.laps; t += DT) {
      while (Math.hypot(track[at][0] - car.x, track[at][1] - car.z) < 30) at = (at + 1) % track.length;
      const turn = Math.atan2(car.z - track[at][1], track[at][0] - car.x) - car.yaw;
      drive(car, { x: Math.max(-1, Math.min(1, -Math.atan2(Math.sin(turn), Math.cos(turn)) * 2.5)), y: null }, DT);
    }
    expect(car.laps).toBe(1);
  });
  it("제자리에서 맴돌거나 한쪽으로만 밀면 바퀴로 세지 않는다", () => {
    const car = startCar();
    for (let i = 0; i < 3000; i++) drive(car, { x: Math.cos(i / 40), y: Math.sin(i / 40) }, DT);
    expect(car.laps).toBe(0);
  });
  it("굽은 곳에서도 길 안쪽이 접히지 않는다 (가장 작은 반지름이 길 폭의 절반보다 넉넉하다)", () => {
    const n = track.length, d = (p: readonly number[], q: readonly number[]) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    track.forEach((p, i) => {
      const q = track[(i + 3) % n], r = track[(i + n - 3) % n];
      const area = Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / 2;
      expect((d(p, q) * d(p, r) * d(q, r)) / (4 * area || 1e-9)).toBeGreaterThan(ROAD + 5);
    });
  });
  it("별과 콘은 길 위에 있고, 콘은 별 · 출발선과 겹치지 않는다", () => {
    for (const [x, z] of [...stars, ...cones, ...gates]) expect(offRoad(x, z)).toBe(false);
    for (const c of cones) for (const o of [...stars, track[0]]) expect(Math.hypot(c[0] - o[0], c[1] - o[1])).toBeGreaterThan(20);
  });
  it("콘을 비켜 가면 콘을 하나도 건드리지 않고 별을 8개 넘게 모을 수 있다", () => {
    const car = startCar();
    let at = 0;
    for (let t = 0; t < 60 && !car.laps; t += DT) {
      // 콘 가까이에서는 콘의 반대쪽으로 붙어 달린다
      const goal = () => {
        const k = cones.findIndex((c) => Math.hypot(c[0] - track[at][0], c[1] - track[at][1]) < 46);
        return beside(at, k < 0 ? 0 : k % 2 ? 11 : -11);
      };
      while (Math.hypot(goal()[0] - car.x, goal()[1] - car.z) < 22) at = (at + 1) % track.length;
      const [x, z] = goal(), l = Math.hypot(x - car.x, z - car.z);
      drive(car, { x: (0.6 * (x - car.x)) / l, y: (0.6 * (z - car.z)) / l }, DT);
    }
    expect(car.last.cones).toBe(0);
    expect(car.last.stars).toBeGreaterThanOrEqual(8);
  });
  it("미션: 첫 바퀴로 1번을 마치고, 2번은 새 바퀴의 별 · 콘으로만 판정한다", () => {
    const e = new MissionEngine(drivingMissions);
    const tick = (f: Record<string, number>) => { for (let i = 0; i < 4; i++) e.tick({ dt: DT, facts: f, inputs: null, outputs: null, running: true }); };
    const car = startCar();
    tick(facts(car));
    driver(car, (x, y) => ({ x, y }));
    tick(facts(car));
    expect(e.state.status).toBe("done");
    e.next();
    const now = { laps: 1, gates: 0, stars: 0, cones: 0, lastStars: 10, lastCones: 0 };
    tick(now);
    expect(e.state.status).toBe("active"); // 지난 바퀴의 기록으로 성공하지 않는다
    tick({ ...now, laps: 2, lastCones: 1 });
    expect(e.state.status).toBe("active");
    tick({ ...now, laps: 3, lastStars: 8 });
    expect(e.state.status).toBe("done");
  });
});
