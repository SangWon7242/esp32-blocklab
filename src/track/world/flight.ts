import { num, type Mission } from "./mission";

/*
 * 자이로 비행 게임의 규칙 (화면을 모른다 — 장면은 worlds/Flight.tsx).
 * 센서의 앞을 들면 떠오르고 숙이면 내려온다. 많이 기울일수록 빨리 바뀌고, 평평하면 그 높이로 난다.
 * 링을 지나고 별을 모으고, 바위 · 먹구름 · 몬스터를 피해 활주로까지 간다. 비행기는 늘 앞으로 날고 높이만 바뀐다.
 */
export const RINGS = 10;
export const LOW = 20, HIGH = 214; // 날 수 있는 높이
export const RING = 31; // 링 안쪽 반지름
const FIRST = 330, GAP = 300;
export const FINISH = FIRST + (RINGS - 1) * GAP + 330;
const HIT = 11; // 비행기 몸의 반지름

export type Hazard = {
  /** 바위(땅에서 솟는다) · 먹구름(위에 떠 있다) · 몬스터(오르내린다) */
  kind: "rock" | "storm" | "monster";
  x: number;
  /** 바위는 꼭대기, 나머지는 가운데 높이 */
  y: number;
  r: number;
  /** 오르내리는 폭과 시작 박자 */
  swing: number; beat: number;
};
export type Course = { rings: { x: number; y: number }[]; stars: { x: number; y: number }[]; hazards: Hazard[] };

/** 판마다 다른 하늘길. 링을 잇는 길은 늘 비워 두므로 어떤 판이든 다 지날 수 있다 */
export function courseOf(seed: number): Course {
  let n = (Math.imul(seed, 2654435761) ^ 0x9e3779b9) >>> 0;
  const rnd = () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let t = Math.imul(n ^ (n >>> 15), n | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rings: Course["rings"] = [], stars: Course["stars"] = [], hazards: Hazard[] = [];
  for (let i = 0; i < RINGS; i++) {
    const prev = rings[i - 1];
    // 높낮이가 이어서 바뀌어 한 자리에만 떠 있으면 지날 수 없다
    const up = !prev || prev.y < 85 || (prev.y < 150 && rnd() < 0.5);
    const y = prev ? Math.max(58, Math.min(172, prev.y + (up ? 1 : -1) * (52 + rnd() * 34))) : 96 + rnd() * 24;
    rings.push({ x: FIRST + i * GAP, y });
    if (!prev) continue;
    const from = prev.x, mid = (prev.y + y) / 2;
    for (const t of [0.27, 0.73]) stars.push({ x: from + GAP * t, y: prev.y + (y - prev.y) * t });
    const x = from + GAP / 2;
    const kind = (["rock", "monster", "storm"] as const)[(i - 1) % 3];
    if (kind === "rock") hazards.push({ kind, x, y: mid - 40, r: 15, swing: 0, beat: 0 });
    else if (kind === "storm") hazards.push({ kind, x, y: mid + 62, r: 23, swing: 0, beat: 0 });
    else hazards.push({ kind, x, y: mid + (mid > 115 ? -66 : 66), r: 17, swing: 15, beat: rnd() * 6 });
    // 뒤로 갈수록 몬스터가 하나씩 더 나온다 (바위 위 · 먹구름 아래의 빈 하늘에)
    if (i > 4 && kind !== "monster") hazards.push({ kind: "monster", x: x + 12, y: kind === "rock" ? mid + 70 : mid - 70, r: 17, swing: 15, beat: rnd() * 6 });
  }
  return { rings, stars, hazards };
}
export const STARS = (RINGS - 1) * 2;
export const heightOf = (h: Hazard, t: number) => h.y + Math.sin(t * 2.1 + h.beat) * h.swing;

export const startFlight = (seed = 1) => ({
  course: courseOf(seed), running: false, x: 0, y: 70, vy: 0, time: 0, lives: 3,
  /** 부딪힌 뒤 깜빡이며 봐주는 남은 초 */
  safe: 0,
  /** 지난 링 · 놓친 링 · 모은 별 · 부딪힌 것 */
  passed: new Set<number>(), missed: new Set<number>(), got: new Set<number>(), hit: new Set<number>(),
});
export type FlightState = ReturnType<typeof startFlight>;
export const flightOver = (g: FlightState) => !g.lives || g.x >= FINISH;
export const flightSpeed = (g: FlightState) => (g.running ? 112 + 38 * (g.x / FINISH) : 0);

/** 손떨림으로 보고 넘기는 각도 · 가장 빨리 오르내리는 각도 · 이륙하는 각도 (도) */
export const STILL = 4, FULL = 30, TAKEOFF = 8;
/** 앞뒤 기울기(도) → 오르내리는 빠르기 */
export const climbOf = (pitch: number) => Math.sign(pitch) * 104 * Math.max(0, Math.min(1, (Math.abs(pitch) - STILL) / (FULL - STILL)));

export function fly(g: FlightState, pitch: number, dt: number) {
  if (flightOver(g)) { g.running = false; return; }
  if (pitch > TAKEOFF) g.running = true;
  if (!g.running || dt <= 0) return;
  g.time += dt;
  g.safe = Math.max(0, g.safe - dt);
  g.vy += (climbOf(pitch) - g.vy) * Math.min(1, dt * 4.2);
  g.y += g.vy * dt;
  if (g.y < LOW || g.y > HIGH) { g.y = Math.max(LOW, Math.min(HIGH, g.y)); g.vy = 0; }
  const from = g.x;
  g.x += flightSpeed(g) * dt;
  g.course.rings.forEach((r, i) => {
    if (from < r.x && g.x >= r.x) (Math.abs(g.y - r.y) < RING - 4 ? g.passed : g.missed).add(i);
  });
  g.course.stars.forEach((s, i) => { if (Math.hypot(s.x - g.x, s.y - g.y) < 24) g.got.add(i); });
  g.course.hazards.forEach((h, i) => {
    if (g.safe || g.hit.has(i)) return;
    const y = heightOf(h, g.time);
    // 바위는 꼭대기 아래가 모두 돌이고, 아래로 갈수록 넓다
    const touch = h.kind === "rock" ? g.y - HIT < y && Math.abs(h.x - g.x) < HIT + 3 + (y - g.y + HIT) * 0.16 : Math.hypot(h.x - g.x, y - g.y) < h.r + HIT;
    if (touch) { g.hit.add(i); g.lives -= 1; g.safe = 1.4; }
  });
  if (flightOver(g)) g.running = false;
}

export const RING_GOAL = 7, STAR_GOAL = 14;
export const flightMissions: Mission[] = [
  {
    id: "rings",
    title: "링을 지나 활주로까지",
    goal: "앞을 들면 떠오르고 숙이면 내려와요. 노란 링을 지나며 활주로까지 날아가요.",
    success: `세 번 부딪히기 전에 링을 ${RING_GOAL}개 이상 지나 도착해요.`,
    hints: ["원하는 높이가 되면 센서를 평평하게 되돌려요. 그러면 그 높이로 똑바로 날아요.", "지금 링이 아니라 그다음 링의 높이를 보고 미리 움직여요."],
    explain: "자이로 센서 모듈은 몇 도 기울었는지까지 알려 줘요. 그래서 조금 기울이면 천천히, 많이 기울이면 빨리 오르내리게 할 수 있어요.",
    check({ facts }) {
      const n = num(facts, "rings");
      if (num(facts, "lives", 3) <= 0) return { progress: n / RING_GOAL, failed: "세 번 부딪혔어요. 바위 · 먹구름 · 몬스터를 조금 더 일찍 피해요." };
      if (facts.finished === true && n < RING_GOAL) return { progress: n / RING_GOAL, failed: `도착했지만 링을 ${n}개만 지났어요. ${RING_GOAL}개 이상 지나 봐요.` };
      return { progress: Math.min(1, n / RING_GOAL) * (facts.finished === true ? 1 : 0.95), now: `지난 링 ${n} / ${RINGS}`, done: facts.finished === true };
    },
  },
  {
    id: "ace",
    title: "한 번도 부딪히지 않고 별 모으기",
    goal: `몬스터와 장애물을 모두 피하면서 별을 ${STAR_GOAL}개 이상 모아요. 하늘길은 판마다 달라져요.`,
    success: `한 번도 부딪히지 않고 별을 ${STAR_GOAL}개 이상 모아 도착해요.`,
    hints: ["별은 링과 링을 잇는 길에 놓여 있어요. 별을 따라가면 장애물도 피하게 돼요.", "몬스터는 오르내려요. 지나갈 때의 높이를 보고 길을 잡아요."],
    explain: `가만히 들고 있어도 손은 조금씩 떨려요. 그래서 ${STILL}도보다 작은 기울기는 평평한 것으로 보고 똑바로 날게 했어요.`,
    check({ facts }) {
      const n = num(facts, "stars");
      if (num(facts, "lives", 3) < 3) return { progress: 0, failed: "부딪혔어요. 새 하늘길에서 다시 도전해요." };
      if (facts.finished === true && n < STAR_GOAL) return { progress: n / STAR_GOAL, failed: `별을 ${n}개 모았어요. ${STAR_GOAL}개 이상 모아 봐요.` };
      return { progress: Math.min(1, n / STAR_GOAL) * (facts.finished === true ? 1 : 0.95), now: `별 ${n} / ${STARS}`, done: facts.finished === true };
    },
  },
];
