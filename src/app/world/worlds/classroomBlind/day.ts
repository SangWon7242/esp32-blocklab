/*
 * 저절로 흐르는 하루: 해가 스스로 뜨고 진다 (아침 → 한낮 → 구름 낀 저녁 → 다시 아침).
 * 여기서 움직이는 것은 바깥 세상의 해뿐이다 — 빛 센서 값 · 서보 · 블라인드는 지금처럼 코드가 낸 값만 따른다.
 * 그래서 코드가 맞으면 한낮에 블라인드가 닫히고 저녁에 열리며, 틀리면 눈부신 채로 남는다.
 *   - 실행 중일 때만 흐른다. 멈추면 그 자리에서 언다 (쉬는 시간도 흐르지 않는다).
 *   - 실제 보드 모드에서는 흐르지 않는다 (실물 빛 센서가 해의 자리를 정한다).
 *   - 학생이 해를 만지면 잠깐 쉬었다가, 학생이 놓은 그 자리에서 이어 간다 (튀지 않는다).
 */

export const DAY = {
  /** 하루 한 바퀴(초) */
  period: 44,
  /** 학생이 해를 만진 뒤 쉬는 시간(초) */
  rest: 9,
  /**
   * 저절로 지는 해가 내려가는 가장 낮은 자리. 0 까지 내리지 않는다: 깜깜해지면 블라인드를 활짝 연 교실도 어두워져,
   * 코드가 맞는데도 학생이 고칠 수 없는 「어두워요」 가 뜬다. 학생은 끌어서 더 아래로 내릴 수 있다
   */
  low: 0.13,
} as const;

export type Day = {
  /** 하루의 때 0~1: 0 해가 가장 낮다 → 0.5 한낮 → 1 다시 가장 낮다 */
  p: number;
  /** 학생이 만진 뒤 남은 쉬는 시간(초) */
  rest: number;
  /** 지난 화면에 하루가 해를 움직였는지 (아니었으면 지금 해의 자리에서 이어 간다) */
  on: boolean;
  /** 이어 갈 때 해가 하루의 길 밖(low 보다 아래)에 있던 만큼. 튀지 않게 조금씩 0 으로 줄인다 */
  off: number;
};

/** 처음에는 한낮을 지난 쪽이다: 열자마자 해가 기울기 시작해 블라인드가 움직인다 */
export const newDay = (): Day => ({ p: 0.75, rest: 0, on: false, off: 0 });

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/**
 * 하루의 때 p 일 때 해의 자리 k (low 낮게 뜬 약한 해 ~ 1 높이 뜬 센 해).
 * 맨 위와 맨 아래에서는 천천히 돌아서고(센 햇빛 · 흐린 날이 한동안 이어진다) 그 사이는 고르게 지나간다 —
 * 블라인드가 움직이는 밝기가 코드마다 달라도 어느 한때에 몰리지 않는다.
 */
export function dayK(p: number): number {
  return DAY.low + (1 - DAY.low) * (0.5 - 0.5 * Math.cos(2 * Math.PI * p));
}

/** 해의 자리 k 가 되는 하루의 때 (dayK 의 거꾸로, low 보다 아래는 맨 아래로 본다). falling 이면 한낮을 지난 쪽 */
export function dayPhase(k: number, falling: boolean): number {
  const p = Math.acos(1 - 2 * clamp01((k - DAY.low) / (1 - DAY.low))) / (2 * Math.PI);
  return falling ? 1 - p : p;
}

/** 하루가 흐르는 때인지: 실행 중이고, 실제 보드가 아니고, 해(빛 센서)가 있는 장면 */
export const dayFlows = (running: boolean, real: boolean, hasSun: boolean) => running && !real && hasSun;

/** 학생이 해를 만졌다: 한동안 쉰다 */
export function touchDay(d: Day) { d.rest = DAY.rest; }

/**
 * 한 화면만큼 하루를 보낸다. k 는 지금 해의 자리, 돌려주는 값이 새 자리다 (움직이지 않았으면 k 그대로).
 *   flows — dayFlows() · held — 학생이 해를 쥐고 있는 중
 */
export function stepDay(d: Day, k: number, dt: number, flows: boolean, held: boolean): number {
  if (held) d.rest = DAY.rest;
  if (!flows) { d.on = false; return k; }
  if (d.rest > 0) { d.rest = Math.max(0, d.rest - dt); d.on = false; return k; }
  // 쉬다가 · 멈췄다가 · 실제 보드에서 돌아와 다시 흐른다: 지금 해가 있는 자리에서, 가던 쪽으로 이어 간다
  if (!d.on) { d.on = true; d.p = dayPhase(k, d.p >= 0.5); d.off = k - dayK(d.p); }
  d.p = (d.p + dt / DAY.period) % 1;
  d.off -= d.off * Math.min(1, dt * 0.7);
  return clamp01(dayK(d.p) + d.off);
}
