import { describe, expect, it } from "vitest";
import { MissionEngine } from "./mission";
import { climbOf, courseOf, flightMissions, flightOver, fly, HIGH, LOW, RINGS, STARS, startFlight, type FlightState } from "./flight";

const DT = 1 / 60;
const play = (g: FlightState, pitch: (g: FlightState) => number, sec = 60) => { for (let t = 0; t < sec; t += DT) fly(g, pitch(g), DT); return g; };
/** 링을 잇는 길을 보고 모는 조종사. late 는 늦게 알아채는 초, every 는 다시 판단하는 간격 */
const pilot = (late = 0, every = 0) => {
  let last = -1, hold = 20;
  return (g: FlightState) => {
    if (g.running && g.time - last < every) return hold;
    last = g.time;
    const at = g.x + 130 * (0.22 - late), rings = g.course.rings;
    const i = rings.findIndex((r) => r.x > at), b = rings[i < 0 ? RINGS - 1 : i], a = i > 0 ? rings[i - 1] : { x: 0, y: 70 };
    const want = i < 0 ? b.y : a.y + ((b.y - a.y) * (at - a.x)) / (b.x - a.x);
    return (hold = !g.running ? 20 : Math.max(-30, Math.min(30, (want - g.y - g.vy * 0.2) * 1.8)));
  };
};
const facts = (g: FlightState) => ({ rings: g.passed.size, stars: g.got.size, lives: g.lives, finished: flightOver(g) && g.lives > 0 });
const seeds = Array.from({ length: 80 }, (_, i) => i + 1);

describe("자이로 비행", () => {
  it("앞을 들 때까지 기다린다 (손떨림으로는 떠나지 않는다)", () => {
    expect(play(startFlight(), () => 5, 5)).toMatchObject({ x: 0, y: 70, running: false });
  });
  it("앞을 들면 떠오르고 숙이면 내려오며, 하늘과 땅을 벗어나지 않는다", () => {
    const g = startFlight();
    play(g, () => 30, 0.6);
    expect(g.y).toBeGreaterThan(85);
    const high = g.y;
    play(g, () => -30, 1);
    expect(g.y).toBeLessThan(high);
    for (const pitch of [60, -60]) {
      const s = startFlight();
      fly(s, 20, DT);
      for (let i = 0; i < 1500; i++) { fly(s, pitch, DT); expect(s.y).toBeGreaterThanOrEqual(LOW); expect(s.y).toBeLessThanOrEqual(HIGH); }
    }
  });
  it("많이 기울일수록 빨리 바뀌고, 평평하면 그 높이로 난다", () => {
    expect([0, 3, -4].map((p) => Math.abs(climbOf(p)))).toEqual([0, 0, 0]);
    expect(climbOf(12)).toBeGreaterThan(0);
    expect(climbOf(20)).toBeGreaterThan(climbOf(12));
    expect(climbOf(-20)).toBe(-climbOf(20));
    expect(climbOf(80)).toBe(climbOf(30));
    const g = startFlight();
    play(g, () => 30, 0.6);
    play(g, () => 0, 1.5);
    const y = g.y;
    play(g, () => 2, 2);
    expect(Math.abs(g.y - y)).toBeLessThan(1);
  });
  it("어느 판이든 길을 잘 따라가면 링과 별을 모두 얻고 부딪히지 않는다", () => {
    for (const seed of seeds) {
      const g = play(startFlight(seed), pilot());
      expect([seed, g.passed.size, g.got.size, g.lives, flightOver(g)]).toEqual([seed, RINGS, STARS, 3, true]);
    }
  });
  it("사람처럼 조금 늦고 띄엄띄엄 조종해도 대부분 첫 미션을 마친다", () => {
    const won = seeds.filter((seed) => { const g = play(startFlight(seed), pilot(0.12, 0.25)); return g.lives > 0 && g.passed.size >= 7; });
    expect(won.length).toBeGreaterThan(seeds.length * 0.8);
  });
  it("한 자세로만 있어서는 어느 판도 미션을 마칠 수 없다", () => {
    for (const seed of seeds) for (const pitch of [30, 0, -30]) {
      const g = play(startFlight(seed), (f) => (f.running ? pitch : 20));
      expect(g.passed.size).toBeLessThan(7);
    }
  });
  it("부딪히면 기회를 하나 잃고, 잠깐은 다시 잃지 않는다", () => {
    const g = startFlight();
    fly(g, 20, DT);
    const h = g.course.hazards[0];
    g.x = h.x - 1; g.y = LOW;
    fly(g, 0, DT);
    expect(g.lives).toBe(2);
    g.hit.clear();
    fly(g, 0, DT);
    expect(g.lives).toBe(2);
  });
  it("하늘길은 판마다 다르고 같은 판 번호면 같다", () => {
    expect(new Set(seeds.map((s) => JSON.stringify(courseOf(s)))).size).toBe(seeds.length);
    expect(courseOf(7)).toEqual(courseOf(7));
  });
  it("미션: 도착해야 1번, 새 판에서 한 번도 부딪히지 않아야 2번", () => {
    const e = new MissionEngine(flightMissions);
    const tick = (g: FlightState) => { for (let i = 0; i < 4; i++) e.tick({ dt: DT, facts: facts(g), inputs: null, outputs: null, running: true }); };
    tick(startFlight(2));
    expect(e.state.status).toBe("active");
    tick(play(startFlight(2), pilot()));
    expect(e.state.status).toBe("done");
    e.next();
    tick(startFlight(3));
    const hurt = play(startFlight(3), pilot());
    hurt.lives = 2;
    tick(hurt);
    expect(e.state.status).toBe("failed");
    e.retry();
    tick(play(startFlight(4), pilot()));
    expect(e.state.status).toBe("done");
  });
});
