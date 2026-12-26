import { expect, it } from "vitest";
import { binAt, samplePath } from "./sortingMotion";

it.each([0, 90, 180])("%i도에서 시료가 분류판을 따라 통 안에 들어간다", degrees => {
  const [x, , z] = binAt(degrees);
  const start = samplePath(.93, degrees);
  expect(start.y).toBeCloseTo(54);
  expect(Math.hypot(start.x, start.z)).toBeCloseTo(0);
  let previous = start;
  for (let ms = 940; ms <= 2050; ms += 10) {
    const next = samplePath(ms / 1000, degrees);
    expect(next.y).toBeLessThanOrEqual(previous.y);
    if (next.y <= 32) {
      expect(next.x).toBeCloseTo(x);
      expect(next.z).toBeCloseTo(z);
    }
    previous = next;
  }
  expect(previous.y).toBeLessThan(8);
  expect(samplePath(2.1, degrees).visible).toBe(false);
});
