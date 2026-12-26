import { wordsOf } from "@/track/projects/code";
import { inputById } from "@/track/projects/modules";
import { parseProjectId } from "@/track/projects/recipe";
import type { Facts } from "@/track/world/mission";
import { CREW_PATH, ENGINE_FAR, EXTING, GROW_SEC, ROOM_Z, SITES, SPOT, engineStop, type Crew, type FireState } from "./layout";

/*
 * 화재 한 건(불이 붙고 → 알림 → 대피 → 꺼짐)의 진행. 화면을 모르는 셈만 모았다 (시험할 수 있게).
 * 장면(fireAlarm.tsx)이 「돌고 있는 동안」 에만 부른다 — 멈췄거나 실제 보드의 값이 끊긴 동안에는 부르지 않아 그 자리에 선다.
 * 조건을 다시 따지지 않는다: 알림이 켜졌는지는 장면이 출력에서 읽어 넘겨준다.
 */

const ease = (cur: number, goal: number, dt: number, rate = 6) => cur + (goal - cur) * Math.min(1, dt * rate);

/* ── 안내판(OLED)의 말 ── */

/**
 * 안내판에 띄우는 말 [알릴 때, 평소]. 프로젝트가 정한 말이다 (code.ts wordsOf — 입력이 둘이면 첫 입력 부품의 말:
 * 초음파 + 불꽃이면 NEAR · FAR). 프로젝트가 아니면 불꽃 센서의 말.
 */
export function noticeWords(chapterId: string | null | undefined): readonly [string, string] {
  const r = chapterId ? parseProjectId(chapterId) : null;
  return r ? wordsOf(r) : inputById("flame")?.words ?? ["", ""];
}

const WORD_CACHE = new Map<string, RegExp>();
/**
 * 안내판이 「알리는 중」 인지: 화면에 알림 말이 (낱말로) 보일 때만이다.
 * 평소 말 · 빈 화면 · 그 밖의 글자(센서값을 찍은 숫자 …)는 알림으로 보지 않는다 — 아무 글자나 알림으로 치면 평소 화면이 거짓 경보가 된다.
 */
export function noticeAlert(text: string, word: string): boolean {
  if (!word || !text) return false;
  let re = WORD_CACHE.get(word);
  if (!re) {
    re = new RegExp(`(^|[^A-Za-z0-9])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^A-Za-z0-9]|$)`, "i");
    WORD_CACHE.set(word, re);
  }
  return re.test(text);
}

/* ── 불 ── */

/** 알림이 모두 더해 이만큼(초)은 울려야 누군가 알아챈다 (0.3초 깜빡인 알림으로는 아무도 모른다) */
const NOTICE = 0.6;

/** 새 판: 지난 판의 불 · 시간 · 횟수 · 소방차를 처음으로 돌린다 (경보기를 단 방은 그대로). 사람들은 epoch 을 보고 제자리로 간다 */
export function resetIncident(st: FireState) {
  st.fire = 0; st.burning = false; st.age = 0; st.exting = false; st.wet = 0;
  st.alarm = false; st.alarmT = 0; st.alarmDelay = -1; st.warned = 0; st.hadAlarm = false; st.stale = false; st.heard = false; st.rang = 0; st.tooLate = false;
  st.falseT = 0; st.clearT = 0;
  st.out = 0; st.ignitions = 0; st.smoke = 0; st.evacuated = 0; st.gathered = 0; st.astir = 0; st.engine = "away"; st.engineX = -ENGINE_FAR;
  aboard(st.crew);
  st.epoch += 1;
}

/** 불을 붙인다 (새 화재 한 건). 이미 타고 있으면 아무것도 하지 않는다 */
export function ignite(st: FireState): boolean {
  if (st.burning || st.fire > 0) return false;
  st.burning = true; st.fire = 0.02; st.age = 0; st.exting = false; st.wet = 0;
  st.ignitions += 1; st.alarmDelay = -1; st.tooLate = false; st.heard = false; st.rang = 0; st.evacuated = 0;
  // 불이 붙기 전부터 켜져 있던 알림은 이 불을 「알아챈 것」 이 아니다
  st.warned = 0; st.hadAlarm = false; st.stale = st.alarm;
  return true;
}

/** 벽의 소화기를 뿌린다 */
export function putOut(st: FireState): boolean {
  if (!st.burning || st.exting) return false;
  st.puffAt[0] = EXTING[0] + 14; st.puffAt[1] = 62; st.puffAt[2] = EXTING[2] - 6;
  st.exting = true; st.puff += 1;
  return true;
}

function ended(st: FireState) {
  st.fire = 0; st.burning = false; st.exting = false; st.wet = 0; st.out += 1;
}

/**
 * 불이 번지고 꺼진다.
 * sees — 실제 보드 모드에서 실물 센서가 지금 불꽃을 보는지 (가상 모드는 null: 손으로 붙이고 소화기 · 스프링클러로 끈다)
 */
export function stepFire(st: FireState, dt: number, sees: boolean | null) {
  if (sees !== null) {
    // 실물 센서가 불꽃을 보는 동안만 탄다
    if (sees && !st.burning && ignite(st)) st.fire = 0.3;
    if (st.burning) {
      if (sees) st.fire = Math.min(1, st.fire + dt / GROW_SEC);
      else { st.fire -= dt * 1.6; if (st.fire <= 0) ended(st); }
    }
  } else if (st.burning) {
    st.wet = st.o.pump ? Math.min(6, st.wet + dt) : Math.max(0, st.wet - dt * 0.5);
    if (st.exting) st.fire -= dt / 1.3;
    else st.fire += dt / GROW_SEC - dt * 0.006 * st.wet * st.wet;
    st.fire = Math.min(1, st.fire);
    if (st.fire <= 0) ended(st);
  }
  if (st.burning) st.age += dt;
}

/** 알림(출력에서 읽은 것)에 따른 시간 · 판정 값. 반올림하지 않은 값을 그대로 둔다 (판정은 이 값으로, 화면에 적을 때만 다듬는다) */
export function stepAlarm(st: FireState, alarm: boolean, dt: number) {
  st.alarm = alarm;
  st.alarmT = alarm ? st.alarmT + dt : 0;
  if (!alarm) st.stale = false;
  if (st.burning && alarm) {
    // 불이 타는 동안 사람들이 알아챌 만큼은 울려야 「알림이 있었다」 다 (한 번 깜빡인 알림 · 불이 붙자 꺼진 알림은 아니다)
    st.warned += dt;
    if (st.warned > NOTICE) st.hadAlarm = true;
    if (!st.stale) {
      st.heard = true;
      st.rang += dt;
      if (st.alarmDelay < 0) st.alarmDelay = st.age;
    }
  }
  // 불도 알림도 끝나면 「이번 불의 알림」 도 끝난다 (그 뒤에 혼자 켜지는 알림은 거짓 경보다)
  if (!st.burning && !alarm) st.heard = false;
  if (st.burning && st.fire >= 1 && !st.hadAlarm && !alarm) st.tooLate = true;
  if (!st.burning && st.tooLate && st.gathered === 0 && st.clearT > 6) st.tooLate = false;
  st.falseT = alarm && !st.burning ? st.falseT + dt : 0;
  st.clearT = !alarm && !st.burning ? st.clearT + dt : 0;
}

/** 연기 · 소방차 */
export function stepScene(st: FireState, dt: number) {
  // 연기: 불이 클수록 차고, 불이 꺼지면 천천히(배기 팬이 돌면 빨리) 빠진다
  const goal = st.burning ? st.fire * (st.tooLate ? 1.3 : 0.7) : 0;
  st.smoke = ease(st.smoke, goal, dt, goal > st.smoke ? 0.7 : st.o.fan ? 1.6 : 0.3);
  if (st.o.fan && st.smoke > goal * 0.6) st.smoke = ease(st.smoke, goal * 0.6, dt, 1.2);
  // 소방차: 알림이 4초 이어지면 달려온다. 이번 불의 알림이 (삑삑 끊겨 울리더라도) 누군가 알아챌 만큼 울리고 처음 울린 지 4초가 지나도 타고 있을 때,
  // 알림이 없어도 불이 다 번져 연기가 밖에서 보일 때도 온다. 다 끝나고 소방관이 타면 돌아간다
  if (st.engine === "away" && (st.alarmT > 4 || (st.burning && (st.fire >= 1 || (st.rang > NOTICE && st.age - st.alarmDelay > 4))))) st.engine = "coming";
  if (st.engine === "here" && st.clearT > 4 && st.crew.mode === "ride") st.engine = "leaving";
  // 다른 건물 앞에 서 있는데 (경보기를 옮긴 뒤) 새 불이 났다: 소방관을 태우고 떠났다가 그 건물 앞으로 다시 온다
  if (st.engine === "here" && st.burning && st.crew.mode === "ride" && st.engineTo !== engineStop(st.site)) st.engine = "leaving";
  // 달린다: 불이 난 건물 앞에서 천천히 서고, 떠날 때는 천천히 빨라진다 (쉬는 곳은 화면 밖이다)
  if (st.engine === "away") st.engineX = -ENGINE_FAR;
  else if (st.engine === "coming") {
    if (st.engineX <= -ENGINE_FAR) st.engineTo = engineStop(st.site);
    const left = st.engineTo - st.engineX;
    st.engineX += Math.min(left, Math.min(950, Math.max(70, left * 1.5)) * dt);
    if (left < 2) st.engine = "here";
  } else if (st.engine === "leaving") {
    st.engineX += Math.min(900, 120 + Math.max(0, st.engineX - st.engineTo) * 1.6) * dt;
    if (st.engineX > ENGINE_FAR) st.engine = "away";
  }
}

/* ── 소방관 ── */

const CREW_GO = 185, CREW_BACK = 125;

function aboard(c: Crew) {
  c.mode = "ride"; c.speed = 0; c.k = 0; c.held = 0; c.shot = 0;
}

/** 길의 k 번째 점 쪽으로 한 걸음. 닿았으면 true */
function walk(c: Crew, goal: [number, number], d: number): boolean {
  const dx = goal[0] - c.x, dz = goal[1] - c.z, len = Math.hypot(dx, dz);
  if (len <= Math.max(d, 1)) { c.x = goal[0]; c.z = goal[1]; return true; }
  c.x += (dx / len) * d; c.z += (dz / len) * d;
  c.rot = turnTo(c.rot, Math.atan2(dx, dz), 0.25);
  return false;
}
function turnTo(cur: number, goal: number, k: number): number {
  let d = goal - cur;
  d = ((d + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return cur + d * Math.min(1, k);
}

/**
 * 소방차가 닿았는데 불이 아직 타고 있으면, 소방관이 내려 방 앞까지 가서 불을 끄고 돌아온다.
 * 가는 길에 불이 꺼지면(학생이 껐다 · 스프링클러가 껐다) 그대로 돌아오고, 돌아오는 길에 다시 붙으면 다시 간다.
 * 불 자체를 고칠 뿐이다 — 알림 · 펌프 · 문 같은 출력은 건드리지 않는다.
 * 실제 보드 모드(real)에서는 내리지 않는다: 그때 불은 실물 센서가 본 것이라 화면 속 소방관이 끌 수 없다.
 */
export function stepCrew(st: FireState, dt: number, real: boolean) {
  const c = st.crew;
  c.speed = 0;
  if (c.mode === "ride") {
    if (real || st.engine !== "here" || !st.burning || st.exting) return;
    const from = CREW_PATH[st.site][0];
    c.mode = "go"; c.site = st.site; c.k = 0; c.x = from[0]; c.z = from[1]; c.rot = Math.PI; c.held = 0; c.shot = 0;
    return;
  }
  const path = CREW_PATH[c.site], last = path.length - 1;
  // 내린 건물의 불만 끈다 (그사이 경보기를 옮겨 다른 건물에 불이 났으면 차로 돌아간다)
  const fire = st.burning && c.site === st.site;
  if (c.mode === "go") {
    if (!fire) { c.mode = "back"; return; }
    if (c.k >= last) { c.mode = "spray"; c.held = 0; c.shot = 0; return; }
    if (walk(c, path[c.k + 1], CREW_GO * dt)) c.k += 1; else c.speed = CREW_GO;
    return;
  }
  if (c.mode === "spray") {
    // 불 쪽을 바라보고, 꺼질 때까지 잇달아 뿌린다
    const fx = SITES[c.site].x + SPOT[0], fz = ROOM_Z + SPOT[2];
    c.rot = turnTo(c.rot, Math.atan2(fx - c.x, fz - c.z), dt * 8);
    if (fire) {
      c.held = 0;
      c.shot -= dt;
      if (c.shot <= 0) {
        c.shot = 0.28;
        st.puffAt[0] = c.x - SITES[c.site].x + Math.sin(c.rot) * 26; st.puffAt[1] = 104; st.puffAt[2] = c.z - ROOM_Z + Math.cos(c.rot) * 26;
        st.exting = true; st.puff += 1;
      }
    } else {
      // 다 꺼졌는지 잠깐 지켜본 뒤에 돌아간다
      c.held += dt;
      if (c.held > 1.2) c.mode = "back";
    }
    return;
  }
  // back
  if (fire && !st.exting) { c.mode = "go"; return; }
  if (c.k <= 0) { aboard(c); return; }
  if (walk(c, path[c.k - 1], CREW_BACK * dt)) c.k -= 1; else c.speed = CREW_BACK;
}

/* ── 저절로 나는 불 ── */

/**
 * 가상 모드(완성 예시 · 내 코드)에서는 학생이 붙이지 않아도 불이 난다 — 실제로 불은 예고 없이 나고, 센서가 그것을 잡아야 한다.
 * 불만 저절로 난다. 센서 값 · 알림 · 펌프 · 문은 코드가 낸 대로다: 코드가 알리지 못하면 늦게 알아챈 결과가 그대로 나온다.
 *   - 실행하고 AUTO_FIRST 초 뒤에 첫 불
 *   - 불이 꺼지고, 사람들이 제자리로 돌아오고, 소방차가 떠난 뒤 AUTO_NEXT 초가 지나면 다음 불
 *   - 학생이 불 · 소화기 · 경보기 자리를 만지면 AUTO_TOUCH 초 동안은 저절로 나지 않는다 (학생이 하려던 일을 가로채지 않는다)
 * 실제 보드 모드에서는 쓰지 않는다 (장면이 부르지 않는다): 그때 불은 실물 불꽃 센서가 본 것뿐이다.
 */
export type Auto = {
  /** 다음 불까지 남은 초 (평온한 동안에만 줄어든다) */
  wait: number;
  /** 평온해지기를 기다린 초 */
  stuck: number;
};
export const AUTO_FIRST = 3.2, AUTO_NEXT = 4, AUTO_TOUCH = 9;
/** 알림이 꺼지지 않는 코드라 사람들이 끝내 돌아오지 않아도, 이만큼 기다린 뒤에는 다음 불이 난다 */
export const AUTO_STUCK = 15;

export const newAuto = (): Auto => ({ wait: AUTO_FIRST, stuck: 0 });
/** 새 판: 처음부터 */
export function resetAuto(a: Auto) { a.wait = AUTO_FIRST; a.stuck = 0; }
/** 학생이 만졌다: 한동안 쉰다 */
export function touchAuto(a: Auto) { a.wait = Math.max(a.wait, AUTO_TOUCH); }

/** 한 화면만큼 기다린다. 지금 불이 나야 하면 true (장면이 ignite 를 부른다). 돌고 있는 동안에만 부른다 */
export function stepAuto(a: Auto, st: FireState, dt: number): boolean {
  // 불이 타는 동안에는 세지 않는다. 꺼진 뒤에 다시 처음부터 기다린다
  if (st.burning || st.fire > 0) { a.wait = Math.max(a.wait, AUTO_NEXT); a.stuck = 0; return false; }
  const calm = st.engine === "away" && st.crew.mode === "ride" && st.astir === 0;
  if (calm) a.stuck = 0;
  else {
    a.stuck += dt;
    if (a.stuck < AUTO_STUCK) return false;
  }
  a.wait -= dt;
  if (a.wait > 0) return false;
  a.wait = AUTO_NEXT;
  a.stuck = 0;
  return true;
}

/**
 * 미션이 보는 사실을 적는다. 반올림하지 않은 값 그대로다 (판정은 이 값으로, 화면에 적을 때만 다듬는다).
 * 멈춘 동안에는 멈춘 순간의 값을 그대로 쥐고 있다 — 다시 돌 때 「알림이 꺼졌다」 같은 틈이 보이지 않게.
 */
export function tellFacts(st: FireState, facts: Facts) {
  facts.fire = st.fire;
  facts.alarm = st.alarm;
  // 지금 타는 불이 붙기 전부터 알림이 켜져 있다 (그 알림은 이 불을 알아챈 것이 아니다)
  facts.staleAlarm = st.burning && st.stale;
  facts.alarmDelay = st.alarmDelay;
  facts.fireAge = st.age;
  facts.tooLate = st.tooLate;
  facts.falseAlarm = st.falseT;
  facts.out = st.out;
  facts.ignitions = st.ignitions;
  facts.smoke = st.smoke;
  facts.engine = st.engine;
  facts.site = st.site;
  facts.engineX = st.engineX;
  facts.crew = st.crew.mode;
  facts.evacuated = st.evacuated;
  facts.gathered = st.gathered;
  facts.people = st.people;
}

/* ── 불이 데우는 공기 (온습도 센서) ── */

export type Heat = {
  /** 불이 더한 온도 */
  add: number;
  /** 불이 붙기 전의 온도 (다른 곳이 정한 값) */
  base: number;
  /** 장면이 마지막으로 적은 온도. 지금 값이 이것과 다르면 다른 곳(가상 센서 칸 · 새 시뮬레이션)이 바꾼 것이다 */
  wrote: number;
  on: boolean;
};
export const newHeat = (): Heat => ({ add: 0, base: 0, wrote: 0, on: false });

/**
 * 불이 타는 동안 둘레 온도를 올린다. 온도는 「바탕 온도 + 불이 더한 온도」 로 적는다 —
 * 지난 값에서 빼고 더하지 않으므로, 다른 곳이 온도를 바꾸거나 모드를 바꿔도 지난 열이 새 값에 섞이지 않는다:
 * 그때는 그 값을 새 바탕 온도로 삼고 불의 열은 0 에서 다시 오른다.
 * live 가 false 면(멈춤) 열도 그 자리에 선다.
 */
export function warm(h: Heat, inputs: { temp: number }, goal: number, dt: number, live: boolean) {
  if (h.on && inputs.temp !== h.wrote) { h.add = 0; h.on = false; }
  if (live) {
    h.add = ease(h.add, goal, dt, 1.4);
    if (goal <= 0 && h.add < 0.02) h.add = 0;
  }
  if (!h.on && h.add <= 0) return;
  if (!h.on) { h.base = inputs.temp; h.on = true; }
  // 열이 다 빠지면 바탕 온도를 그대로 돌려놓는다
  h.wrote = h.add > 0 ? Math.round((h.base + h.add) * 100) / 100 : h.base;
  inputs.temp = h.wrote;
  if (h.add <= 0) h.on = false;
}

/** 새 판: 불이 더한 온도를 걷어 낸다 (다음 warm 이 바탕 온도로 되돌려 적는다) */
export function coolDown(h: Heat) { h.add = 0; }
