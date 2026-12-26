// 분류판은 축에서 바깥으로 1:5 경사. 각도는 보드가 결정하고 시간은 시각화에만 쓴다.
export const BIN_RADIUS = 54;
export const SLOPE = .2;
export const binAt = (degrees: number): [number, number, number] => {
  const a = degrees * Math.PI / 180;
  return [-Math.cos(a) * BIN_RADIUS, 0, Math.sin(a) * BIN_RADIUS];
};

export function samplePath(t: number, degrees: number) {
  const [x, , z] = binAt(degrees);
  // 최대 180° 회전이 끝난 후에 판에 닿고 경사면을 따라 가속한다.
  const drop = Math.min(1, Math.max(0, (t - .33) / .6));
  const slide = Math.min(1, Math.max(0, (t - .93) / .79)) ** 2;
  const fall = Math.min(1, Math.max(0, (t - 1.72) / .34));
  const y = 54 + 48 * (1 - drop ** 2) - BIN_RADIUS * slide * SLOPE - 41 * fall ** 2;
  return { x: x * slide, y, z: z * slide, visible: t >= .33 && t < 2.06 };
}
