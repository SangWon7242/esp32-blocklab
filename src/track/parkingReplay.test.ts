import { it, expect } from "vitest";
import { experiments } from "./experiments";
import { parkingFrame } from "./parkingReplay";

const cases = experiments["46-parking-spots"]!.cases;
it.each(cases)("주차장 다시 보기 / %s", (_, args, goal) => {
  const frames = [0, 1, 2].map((i) => parkingFrame(args.slice(0, 3), args[3], "99", i));
  expect(frames.map((f) => f.distance)).toEqual(args.slice(0, 3));
  expect(frames.map((f) => f.display)).toEqual(["-", "-", "?"]);
  const last = frames[2];
  expect(2 - Number(last.occupied) - Number(last.second)).toBe(goal);
});
it("거리 오류와 학생의 오답은 차를 옮기지 않는다", () => {
  const frame = parkingFrame([25, 24, 6], 1, "1", 2);
  expect(frame).toMatchObject({ occupied: false, second: false, mismatch: true, display: "1" });
  expect(parkingFrame([6, 7, 24], 1, "2", 2).occupied).toBe(true);
});
