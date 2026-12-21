import { expect, it } from "vitest";
import { lessonDuration } from "./duration";

it("필수 시간 하나라도 빠지면 잘못된 합계를 보여 주지 않는다", () => {
  expect(lessonDuration([{ minutes: 6 }, {}])).toBe("");
  expect(lessonDuration([])).toBe("");
});
it("선택 활동은 필수 시간과 구분한다", () => {
  expect(lessonDuration([{ minutes: 6 }, { minutes: 4 }, { optional: true }])).toBe("필수 약 10분 · 선택 별도");
  expect(lessonDuration([{ minutes: 6 }])).toBe("약 6분");
});
