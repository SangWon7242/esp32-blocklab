import { describe, expect, it } from "vitest";
import { DAY, dayFlows, dayK, dayPhase, newDay, stepDay, touchDay } from "./day";

const DT = 1 / 60;
/** sec 초 동안 흘려 보내며 해의 자리를 모은다 */
function run(d: ReturnType<typeof newDay>, k: number, sec: number, flows = true, held = false) {
  const ks: number[] = [];
  for (let t = 0; t < sec - 1e-9; t += DT) { k = stepDay(d, k, DT, flows, held); ks.push(k); }
  return { k, ks };
}
const biggest = (ks: number[]) => ks.reduce((m, v, i) => (i ? Math.max(m, Math.abs(v - ks[i - 1])) : 0), 0);
/** 수업 코드가 보는 밝기 (바깥 밝기 = 해의 자리의 제곱) */
const sun = (k: number) => k * k;

describe("저절로 흐르는 하루", () => {
  it("해가 낮은 데서 한낮까지 올랐다가 다시 내려온다 (끝에서 끝까지)", () => {
    expect(dayK(0)).toBeCloseTo(DAY.low);
    expect(dayK(0.5)).toBeCloseTo(1);
    expect(dayK(1)).toBeCloseTo(DAY.low);
    for (const k of [DAY.low, 0.2, 0.5, 0.866, 1]) for (const falling of [false, true]) expect(dayK(dayPhase(k, falling))).toBeCloseTo(k, 6);
    expect(dayPhase(0.5, false)).toBeLessThan(0.5);
    expect(dayPhase(0.5, true)).toBeGreaterThan(0.5);
  });

  it("처음 자리에서 튀지 않고 바로 움직이기 시작해, 한 바퀴 뒤에 제자리로 온다", () => {
    const d = newDay(), k0 = Math.sqrt(0.75);
    const first = stepDay(d, k0, DT, true, false);
    expect(Math.abs(first - k0)).toBeLessThan(0.002);
    // 처음에는 기우는 쪽: 3초 안에 눈에 띄게 내려간다
    const early = run(d, first, 3);
    expect(k0 - early.k).toBeGreaterThan(0.08);
    const day = run(d, early.k, DAY.period - 3);
    expect(day.k).toBeCloseTo(k0, 2);
    // 하루 동안 맨 아래(깜깜해지지는 않는다)와 맨 위를 다 지난다
    expect(Math.min(...day.ks)).toBeCloseTo(DAY.low, 2);
    expect(Math.max(...day.ks)).toBeGreaterThan(0.99);
  });

  it("끊기지 않는다: 한 화면에 움직이는 크기가 작다", () => {
    const d = newDay();
    const { ks } = run(d, Math.sqrt(0.75), DAY.period * 2);
    expect(biggest(ks)).toBeLessThan(0.002);
    // 가장 느린 화면(0.05초)에서도 한 걸음이 1% 를 넘지 않는다
    const slow = newDay(), out: number[] = [];
    let k = 0.3;
    for (let i = 0; i < 2000; i++) { k = stepDay(slow, k, 0.05, true, false); out.push(k); }
    expect(biggest(out)).toBeLessThan(0.006);
  });

  it("미션이 볼 만큼 머문다: 센 햇빛(80% 넘게)도 흐린 날(30% 아래)도 6초 넘게 이어진다", () => {
    const d = newDay();
    const { ks } = run(d, DAY.low, DAY.period);
    const longest = (ok: (k: number) => boolean) => { let best = 0, cur = 0; for (const k of ks) { cur = ok(k) ? cur + DT : 0; best = Math.max(best, cur); } return best; };
    expect(longest((k) => sun(k) > 0.8)).toBeGreaterThan(6);
    expect(longest((k) => sun(k) < 0.3)).toBeGreaterThan(6);
    // 한 바퀴는 40~60초
    expect(DAY.period).toBeGreaterThanOrEqual(40);
    expect(DAY.period).toBeLessThanOrEqual(60);
  });

  it("학생이 해를 만지면 쉬었다가, 학생이 놓은 자리에서 이어 간다", () => {
    const d = newDay();
    let { k } = run(d, Math.sqrt(0.75), 5);
    // 학생이 해를 맨 위 가까이로 옮긴다
    k = 0.97;
    touchDay(d);
    const rest = run(d, k, DAY.rest - 0.5);
    expect(rest.ks.every((v) => v === 0.97)).toBe(true);
    const after = run(d, rest.k, 1.5);
    // 다시 흐르는 첫 화면에 튀지 않는다
    expect(biggest([0.97, ...after.ks])).toBeLessThan(0.002);
    expect(after.k).not.toBe(0.97);
    // 가던 쪽(기우는 쪽)으로 이어 간다
    expect(after.k).toBeLessThan(0.97);
  });

  it("학생이 해를 하루의 길보다 아래로 내려 두어도 튀지 않고 천천히 길로 돌아온다", () => {
    const d = newDay();
    run(d, Math.sqrt(0.75), 5);
    touchDay(d);
    run(d, 0.02, DAY.rest);
    const after = run(d, 0.02, 8);
    expect(biggest([0.02, ...after.ks])).toBeLessThan(0.002);
    expect(after.k).toBeGreaterThan(DAY.low);
    expect(Math.abs(d.off)).toBeLessThan(0.001);
  });

  it("쥐고 있는 동안에는 얼마나 오래든 쉰다", () => {
    const d = newDay();
    const held = run(d, 0.4, DAY.rest * 3, true, true);
    expect(held.k).toBe(0.4);
    // 놓은 뒤에도 쉬는 시간만큼은 그대로
    expect(run(d, 0.4, DAY.rest - 1).k).toBe(0.4);
    expect(run(d, 0.4, 3).k).not.toBe(0.4);
  });

  it("멈추면 언다 (쉬는 시간도 흐르지 않는다). 다시 실행하면 그 자리에서 이어 간다", () => {
    const d = newDay();
    const { k } = run(d, Math.sqrt(0.75), 4);
    const stopped = run(d, k, 30, false);
    expect(stopped.k).toBe(k);
    const again = run(d, k, 1);
    expect(biggest([k, ...again.ks])).toBeLessThan(0.002);
    expect(again.k).toBeLessThan(k);
    // 쉬는 중에 멈추면 쉬는 시간이 남아 있다
    touchDay(d);
    run(d, again.k, 60, false);
    expect(d.rest).toBe(DAY.rest);
  });

  it("실제 보드 모드 · 빛 센서가 없는 장면에서는 흐르지 않는다", () => {
    expect(dayFlows(true, true, true)).toBe(false);
    expect(dayFlows(true, false, false)).toBe(false);
    expect(dayFlows(false, false, true)).toBe(false);
    expect(dayFlows(true, false, true)).toBe(true);
    // 실제 보드에서 센서가 해를 다른 자리에 놓은 뒤 가상으로 돌아오면 그 자리에서 잇는다
    const d = newDay();
    run(d, Math.sqrt(0.75), 5);
    const real = run(d, 0.2, 10, dayFlows(true, true, true));
    expect(real.k).toBe(0.2);
    const back = run(d, 0.2, 1);
    expect(biggest([0.2, ...back.ks])).toBeLessThan(0.002);
  });
});
