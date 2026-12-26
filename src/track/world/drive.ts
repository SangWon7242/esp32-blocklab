import { num, type Mission } from "./mission";

/*
 * 조이스틱 주행 게임의 규칙 (화면을 모른다 — 장면은 worlds/DrivingRange.tsx).
 *   두 축을 읽을 때: 민 쪽으로 차가 머리를 돌려 달린다. 살짝 밀면 천천히, 놓으면 멈춘다.
 *   X 축만 읽을 때(수업의 서보 코드): X 는 핸들이 되고 차는 저절로 나아간다 — Y 를 모르는데 아는 척하지 않는다.
 */

type P = readonly [number, number];
/** 길 가운데를 지나는 점 (닫힌 길, x · z) */
const PATH: readonly P[] = [
  [0, 132], [90, 132], [172, 120], [212, 70], [202, 8], [186, -50], [184, -106], [134, -140], [78, -114], [30, -68],
  [-36, -68], [-84, -114], [-144, -142], [-202, -110], [-212, -48], [-190, 14], [-206, 74], [-168, 120], [-90, 132],
];
export const ROAD = 24; // 길 폭의 절반
export const EDGE = { x: 262, z: 186 } as const;
const PER = 12;

/** 점들을 부드럽게 잇는다 (Catmull-Rom) */
export const track: readonly P[] = PATH.flatMap((_, i) => {
  const at = (k: number) => PATH[(i + k + PATH.length) % PATH.length];
  const [a, b, c, d] = [at(-1), at(0), at(1), at(2)];
  return Array.from({ length: PER }, (_, j): P => {
    const t = j / PER;
    const mix = (k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
    return [mix(0), mix(1)];
  });
});

/** 길의 i 번째 점에서 옆으로 side 만큼 떨어진 자리 (+ 가 길 바깥쪽) */
export function beside(i: number, side: number): [number, number] {
  const n = track.length, [ax, az] = track[(i - 1 + n) % n], [bx, bz] = track[(i + 1) % n], [x, z] = track[i % n];
  const l = Math.hypot(bx - ax, bz - az) || 1;
  return [x - ((bz - az) / l) * side, z + ((bx - ax) / l) * side];
}

const every = (count: number, from: number) => Array.from({ length: count }, (_, i) => Math.round(from + (i * track.length) / count) % track.length);
/** 차례로 지나야 하는 문 (질러가면 세지 않는다). 마지막 문이 출발선이다 */
export const gates: readonly P[] = every(8, track.length / 8).map((i) => track[i]);
export const stars: readonly P[] = every(10, 11).map((i, k) => beside(i, k % 2 ? 9 : -9));
export const cones: readonly P[] = every(5, 21).map((i, k) => beside(i, k % 2 ? -14 : 14));

export type Stick = { x: number; y: number | null };
export const startCar = () => ({
  x: track[0][0], z: track[0][1], yaw: 0, speed: 0,
  /** 이번 바퀴: 지난 초 · 지난 문 · 모은 별 · 쓰러뜨린 콘 */
  time: 0, passed: 0, got: new Set<number>(), down: new Set<number>(),
  /** 부딪혀 멈칫하는 남은 초 */
  stun: 0, grass: false, rolling: false,
  /** 마친 바퀴 수와 마지막 바퀴의 기록 */
  laps: 0, last: { time: 0, stars: 0, cones: 0 }, best: 0,
});
export type CarState = ReturnType<typeof startCar>;

const TOP = 128;
const clean = (n: number) => (Math.abs(n) < 0.16 ? 0 : n);
const near = (car: CarState, [x, z]: P, r: number) => Math.hypot(car.x - x, car.z - z) < r;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function offRoad(x: number, z: number): boolean {
  let d = Infinity;
  for (const [tx, tz] of track) d = Math.min(d, (tx - x) ** 2 + (tz - z) ** 2);
  return d > (ROAD + 4) ** 2;
}

/** input 이 없으면(멈춤 · 측정 전 · 끊김) 그 자리에 선다 */
export function drive(car: CarState, input: Stick | undefined, dt: number) {
  if (!input || dt <= 0) { car.speed = 0; return; }
  const x = clean(input.x), y = input.y === null ? null : clean(input.y);
  if (x || y) car.rolling = true;
  if (!car.rolling) return;
  car.time += dt;
  car.stun = Math.max(0, car.stun - dt);

  let want: number;
  if (y === null) {
    car.yaw -= x * 2.7 * dt;
    want = 0.52;
  } else {
    want = Math.min(1, Math.hypot(x, y));
    if (want) {
      const turn = wrap(Math.atan2(-y, x) - car.yaw);
      car.yaw += Math.sign(turn) * Math.min(Math.abs(turn), dt * 6.5);
      // 크게 꺾는 동안에는 속도를 줄인다 (제자리에서 미끄러지지 않게)
      want *= Math.max(0.25, Math.cos(turn));
    }
  }
  car.yaw = wrap(car.yaw);
  car.grass = offRoad(car.x, car.z);
  const goal = car.stun ? 0 : want * TOP * (car.grass ? 0.42 : 1);
  car.speed += (goal - car.speed) * Math.min(1, dt * (goal < car.speed ? 9 : 4));
  if (car.speed < 1.5 && !goal) car.speed = 0;
  const step = car.speed * dt;
  const nx = car.x + Math.cos(car.yaw) * step, nz = car.z - Math.sin(car.yaw) * step;
  car.x = Math.max(-EDGE.x, Math.min(EDGE.x, nx));
  car.z = Math.max(-EDGE.z, Math.min(EDGE.z, nz));
  if (step) car.speed *= Math.min(1, Math.hypot(car.x - nx + Math.cos(car.yaw) * step, car.z - nz - Math.sin(car.yaw) * step) / step);

  stars.forEach((s, i) => { if (!car.got.has(i) && near(car, s, 25)) car.got.add(i); });
  cones.forEach((c, i) => { if (!car.down.has(i) && near(car, c, 19)) { car.down.add(i); car.stun = 0.55; car.speed *= 0.3; } });
  if (near(car, gates[car.passed], ROAD + 12)) car.passed += 1;
  if (car.passed < gates.length) return;
  car.laps += 1;
  car.last = { time: car.time, stars: car.got.size, cones: car.down.size };
  car.best = car.best ? Math.min(car.best, car.time) : car.time;
  car.time = 0;
  car.passed = 0;
  car.rolling = false; // 다음 바퀴의 시계는 다시 움직일 때부터
  car.got.clear();
  car.down.clear();
}

/** 미션을 시작한 뒤에 마친 바퀴 수 */
const lapsSince = (facts: Parameters<Mission["check"]>[0]["facts"], memo: Record<string, unknown>) =>
  num(facts, "laps") - Number((memo.from ??= num(facts, "laps")));

export const STAR_GOAL = 8;
export const drivingMissions: Mission[] = [
  {
    id: "lap",
    title: "한 바퀴 달리기",
    goal: "조이스틱을 가고 싶은 쪽으로 밀어요. 깃발을 따라 길을 한 바퀴 돌아 봐요.",
    success: "깃발 8개를 차례로 지나 출발선으로 돌아와요.",
    hints: ["살짝 밀면 천천히, 끝까지 밀면 빠르게 달려요. 굽은 길에서는 살짝만 밀어 보세요.", "잔디에 들어가면 느려져요. 다음 깃발이 있는 쪽으로 돌아오세요."],
    explain: "조이스틱의 X 와 Y 를 함께 읽으면 민 방향과 세기를 모두 알 수 있어요. 방향은 차의 머리를, 세기는 빠르기를 정해요.",
    check({ facts }, memo) {
      if (lapsSince(facts, memo) > 0) return { progress: 1, done: true };
      const n = num(facts, "gates");
      return { progress: n / gates.length, now: `지난 깃발 ${n} / ${gates.length}` };
    },
  },
  {
    id: "clean",
    title: "별을 모으며 안전 운전",
    goal: "콘을 쓰러뜨리지 않고, 길 위의 별을 모으며 한 바퀴 돌아요.",
    success: `한 바퀴 동안 별을 ${STAR_GOAL}개 이상 모으고 콘은 하나도 쓰러뜨리지 않아요.`,
    hints: ["콘 앞에서는 조이스틱을 가운데로 조금 돌려놓아 속도를 줄여요.", "이번 바퀴에서 콘을 건드렸다면 출발선을 지나 새 바퀴로 다시 도전해요."],
    explain: "조이스틱은 0 과 1 이 아니라 0~4095 를 보내요. 그래서 '조금' 과 '많이' 를 나눠 섬세하게 움직일 수 있어요.",
    check({ facts }, memo) {
      if (lapsSince(facts, memo) > Number(memo.seen ?? 0)) {
        memo.seen = lapsSince(facts, memo);
        if (num(facts, "lastStars") >= STAR_GOAL && num(facts, "lastCones") === 0) return { progress: 1, done: true };
      }
      const got = num(facts, "stars"), down = num(facts, "cones");
      return { progress: down ? 0 : Math.min(1, got / STAR_GOAL) * 0.95, now: down ? `콘을 ${down}개 쓰러뜨렸어요. 다음 바퀴에 다시 도전해요` : `별 ${got} / ${STAR_GOAL}` };
    },
  },
];
