// 표시용 운동만 보간한다. 핀, 입력값, 미션 판정에는 관여하지 않는다.
export function follow(value: number, goal: number, dt: number, seconds: number) {
  return goal + (value - goal) * Math.exp(-Math.max(0, dt) / seconds);
}

// 서보 축의 각속도에 상한을 두고 목표 근처에서 감속한다. 단위는 라디안.
export function servoTravel(angle: number, target: number, dt: number) {
  const step = Math.min(0.05, Math.max(0, dt)) * 4.8;
  const delta = follow(angle, target, dt, 0.085) - angle;
  return angle + Math.max(-step, Math.min(step, delta));
}

export function rotorSpeed(speed: number, demand: number, dt: number) {
  return follow(speed, demand, dt, Math.abs(speed) > Math.abs(demand) ? 0.46 : 0.24);
}
export function fall(phase: number) {
  const p = Math.max(0, Math.min(1, phase));
  return p * p;
}
