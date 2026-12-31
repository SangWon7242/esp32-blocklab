// 46강의 7개 기록. 마지막 한 번만 뒤집힌 신호는 차량 이동이 아니라 센서 오차다.
// 같은 방향의 두 샘플이 이어지는 입출차에서는 첫 변화 시점부터 차가 움직인다.
export function parkingFrame(distances: number[], sensor: number, actual: string, step: number) {
  const near = distances.map((cm) => cm < 10);
  const occupied = step === 0 || near[0] === near[2] ? near[0] : near[1];
  const mismatch = near[step] !== occupied;
  return {
    occupied,
    second: sensor === 0,
    mismatch,
    distance: distances[step],
    display: step < 2 ? "-" : /^[012]$/.test(actual) ? actual : "?",
  };
}
