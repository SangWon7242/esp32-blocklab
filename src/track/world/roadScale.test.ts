import { expect, it } from "vitest";
import { BIKE, BIKE_SCALE, CROSSING, parkingCentre, PARKING_SCALE, STOP_X, TRANSIT } from "./roadScale";
import { ridePath } from "./arrivals";

it("자전거는 양쪽 회전 구간에서도 두 바퀴가 가장자리 선 안에 있다", () => {
  const length = 2 * (BIKE.axle + BIKE.radius) * BIKE_SCALE;
  expect(length / 50).toBeCloseTo(1.808);
  for (let d = 0; d < 510; d++) {
    const { z, turn } = ridePath(d);
    const extent = Math.abs(z - BIKE.centre) + Math.abs(Math.sin(turn)) * length / 2;
    expect(extent).toBeLessThan(BIKE.width / 2 - 8);
  }
});

it("정차 중인 세 차량의 앞 범퍼가 정지선보다 10단위 앞에서 멈춘다", () => {
  expect(TRANSIT.bus.stop - 320 * TRANSIT.bus.size - 48).toBeCloseTo(10);
  expect(-48 - (TRANSIT.car.stop + 190 * TRANSIT.car.size)).toBeCloseTo(10);
  expect(CROSSING.stripe - (STOP_X + 190 * CROSSING.scale)).toBeCloseTo(10);
});

it.each([2, 15, 40, 200])("주차 보조 %i cm에서 범퍼와 벽 사이의 실제 간격을 유지한다", cm => {
  const bumper = parkingCentre(cm) + 190 * PARKING_SCALE;
  expect((117 - bumper) / PARKING_SCALE).toBeCloseTo(cm);
});
