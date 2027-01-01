// 모형 좌표계. 자전거 두 수업은 1 m를 50단위로 표현하고 시점만 다르게 둔다.
export const BIKE_SCALE = 0.4;
export const BIKE = { axle: 74, radius: 39, lane: 32, centre: 64, width: 148 };
export const CROSSING = { scale: 0.4, stripe: -66, rearClear: 112 };
export const bumperStop = (line: number, length: number, scale: number) =>
  Math.sign(line) * (Math.abs(line) + (length * scale) / 2 + 10);
export const STOP_X = bumperStop(CROSSING.stripe, 380, CROSSING.scale);
export const TRANSIT = {
  bus: { dir: -1, start: 278, stop: bumperStop(48, 640, 0.39), speed: 96, size: 0.39 },
  car: { dir: 1, start: -235, stop: bumperStop(-48, 380, 0.39), speed: 92, size: 0.39 },
};

// 주차 보조는 차체와 거리 센서 모두 같은 cm 축척을 쓴다.
export const PARKING_SCALE = 0.39;
export const parkingCentre = (cm: number) => 117 - (190 + cm) * PARKING_SCALE;
