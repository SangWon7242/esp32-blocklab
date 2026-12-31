import { STOP_X, CROSSING } from "./roadScale";
// 가상 연출 전용. 회로 입력과 미션 상태에 쓰지 않는다.
export const crossingStart = () => ({ z: 105, destination: 105, car: -370, ready: true, open: 0 });
export function advanceCrossing(c: ReturnType<typeof crossingStart>, green: boolean, angle: number, dt: number) {
  const clear = green && angle >= 75;
  c.open = clear ? c.open + dt : 0;
  if (!clear) c.ready = true;
  // 이미 정지선을 넘은 차량이 빠져나간 다음 출발한다.
  if (c.ready && c.open > 0.55 && c.z === c.destination && (c.car <= STOP_X || c.car > CROSSING.rearClear)) {
    c.destination = c.z > 0 ? -98 : 105;
    c.ready = false;
  }
  const dz = c.destination - c.z;
  const step = Math.sign(dz) * Math.min(Math.abs(dz), dt * 76);
  c.z += step;
  const mustStop = (green || dz !== 0) && c.car <= STOP_X;
  const speed = mustStop ? Math.min(126, Math.sqrt(Math.max(0, 220 * (STOP_X - c.car)))) : 126;
  c.car = Math.min(mustStop ? STOP_X : 600, c.car + speed * dt);
  if (c.car >= 590) c.car = -590;
  return { walking: step !== 0, speed };
}

export const rescueStart = () => ({ x: 0, door: 0, speed: 0, quiet: 0, called: false });
export function dispatch(r: ReturnType<typeof rescueStart>, hz: number, dt: number) {
  r.quiet = hz > 0 ? 0 : r.quiet + dt;
  if (hz > 0) r.called = true;
  if (r.quiet > 0.65) r.called = false;
  r.door = Math.max(0, Math.min(1, r.door + dt * (r.called ? 1.8 : -1.35)));
  const remaining = 272 - r.x;
  const target = r.called && r.door >= 1 ? Math.min(144, Math.sqrt(260 * Math.max(0, remaining))) : 0;
  r.speed += Math.max(-dt * 160, Math.min(dt * 102, target - r.speed));
  r.x = Math.min(272, r.x + r.speed * dt);
  if (r.x === 272) r.speed = 0;
}

export const emptyRegister = () => ({ pending: "", elapsed: 0, latched: "00000000" });
export function shiftExample(r: ReturnType<typeof emptyRegister>, bits: string, dt: number) {
  if (bits !== r.pending) {
    r.pending = bits;
    r.elapsed = 0;
  }
  r.elapsed += dt;
  const count = Math.min(8, Math.floor(r.elapsed / 0.22));
  if (count === 8) r.latched = bits;
  return count;
}
