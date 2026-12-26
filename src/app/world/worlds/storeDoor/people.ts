import { BODY_R, CLEAR_R, LANE_X, LEAF, MAX_CM, OPEN_OK, PASS_X, SENSOR, STOP_Z, Z_FAR, Z_MIN, laneZFor, seen } from "./sense";

/*
 * 자동문 앞의 사람들과 그 판의 기록. three · React 없이 셈만 한다 (people.test.ts 가 그대로 돌린다).
 *   방문객: 끌어서 옮긴다 (실제 보드면 실물 센서가 잰 거리에 선다) · 손님: 스스로 와서 기다린다 · 행인: 문 앞을 가로질러 지나간다.
 * 문은 서보 각도만 따라 움직인다. 「몇 cm 면 연다」 는 여기서도 모른다 — 사람들은 열린 문을 보고 들어갈 뿐이다.
 * 실행 중이면(가상 센서) 손님이 스스로 걸어온다 — 열어 놓기만 해도 문 앞에서 일이 벌어진다. 사람의 자리만 저절로 움직이고,
 * 센서 값은 그 자리에서 나오며 문은 코드가 낸 각도만 따른다. 학생이 방문객을 만지면 그동안은 방문객 차례다: 새 손님이 잠깐 쉬었다 온다.
 * 멈춘 동안(run 이 false)에는 걷기 · 부딪힘 · 지나감 · 기다린 시간이 나아가지 않는다. 먼 길의 행인만 배경으로 계속 걷는다.
 */

/** 방문객이 처음 서 있는 자리 · 스스로 들어갈 만큼 가까운 거리(cm) · 손님이 기다려 주는 시간(초) */
export const HOME_Z = 292, NEAR_CM = 60, PATIENCE = 8;
/** 실제 보드에서 「지나가는 사람」 으로 보는 거리(cm): 이만큼 멀찍이 들어왔다가 · 이 밖으로 다시 비면 한 명이 지나간 것 */
export const PASS_NEAR = 100, PASS_FAR = 250;
/** 손님이 들어간 뒤 문을 열어 둬도 되는 시간(초) · 문이 「열려 있다」 고 보는 정도 */
export const OPEN_GRACE = 6, HALF = 0.5;
/** 실행을 시작하고 첫 손님이 걷기 시작할 때까지(초) · 학생이 방문객을 만진 뒤 새 손님이 쉬는 시간(초) */
export const FIRST_GAP = 0.5, REST = 9;
/** 손님 · 새 방문객이 걸어 들어오고 돌아가는 보도 끝 (처음 시점의 화면 밖) */
const FROM_X = -640;
/** 손님이 보도를 따라 걸어오는 줄 (z). 서 있는 방문객 앞으로 한 사람 자리(58)를 두고 끼어든다 — 방문객이 밀려나지 않게 */
const ROW = HOME_Z - 58 - 14;
/** 문이 가장 빨리 움직일 때의 빠르기 (1초에 열림 정도가 바뀌는 양) */
const DOOR_SPEED = 2.4;
/** 길에 서 있는 방문객을 비켜 갈 때 옆으로 벌리는 거리 */
const SIDE = 46;
/** 가게 안에서 걷는 길: 문 안쪽 → 가운데 통로 → 진열대 사이 */
const INSIDE_X = PASS_X, INSIDE_Z = -58, AISLE_X = -18, AISLE_Z = -218;
const SHELF_X = [-150, -205, -252];

export type Mover = { x: number; z: number; rot: number; v: number; k: number };
export type Guest = Mover & {
  st: "off" | "idle" | "arrive" | "come" | "lane" | "enter" | "aisle" | "shelf" | "shop" | "fade" | "leave";
  t: number; waited: number; hit: boolean; counted: boolean; row: number; shelf: number;
  /** 말풍선: 0 없음 · 1 부딪힘 · 2 문이 안 열림 */
  say: 0 | 1 | 2; sayT: number;
};
export type Passer = Mover & { on: boolean; out: boolean; near: boolean; path: [number, number][]; i: number; row: number; speed: number; wait: number };
/** visitorIn — 끌어 온(실제 보드면 센서 앞에 다가온) 방문객 · customerIn — 스스로 온 손님 · entered — 둘을 더한 수. passed — 문이 닫힌 채 센서 앞을 지나간 행인 · falseOpen — 행인을 보고 새로 열렸다 · heldOpen — 행인만 있는데 열려 있었다 */
export type Counts = { entered: number; visitorIn: number; customerIn: number; bumped: number; gaveUp: number; falseOpen: number; heldOpen: number; passed: number };

export type DoorWorld = {
  /** 문이 열린 정도 0~1 (서보 각도를 따라간다) · 몸에 걸린 문짝의 자리 · 닫히는 중 · 여는 명령이 내려와 있다 */
  open: number; shownL: number; closing: boolean; cmd: boolean;
  /** 화면과 사실에 적는 거리 (실제 보드면 실물이 잰 값) · 가상 센서에 알릴 거리 (사람들의 자리로 셈한 값) */
  cm: number; sees: number;
  /** 방문객이 가려는 자리 · 지난 화면의 자리 · 지금까지 온 방문객 수 (옷을 바꾼다) */
  want: number; lastZ: number; look: number;
  /** 실제 보드: 센서 앞이 비었다가 다시 가까워져야 또 들어간다 · 문 앞에서 기다리다 지쳤다 */
  armed: boolean; tired: boolean; wasReal: boolean;
  /** 실제 보드에서 잰 거리의 흐름: 0 비었다 · 1 멀찍이 지나가는 중 · 2 문 쪽으로 다가왔다. bandOpen — 지나가는 동안 문이 열려 있었다 */
  band: 0 | 1 | 2; bandOpen: boolean;
  /** 손님 · 문 앞 행인이 스스로 오고 있다 (실행 중 · 가상 센서) · 다음 손님까지 남은 초 · 학생이 방문객을 만져 새 손님이 쉬는 남은 초 */
  flowing: boolean; gap: number; rest: number;
  /** 지금 센서가 행인만 보고 있다 · 방금까지 그랬다 (남은 초) · 문을 열어 둬도 되는 남은 초 · 이 행인이 지나가는 동안 열려 있었다고 이미 적었다 */
  passing: boolean; passSeen: number; grace: number; held: boolean;
  n: Counts;
  vis: Guest; cust: Guest[]; guests: Guest[]; pass: Passer[];
  rnd: () => number;
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** kit 의 ease 와 같다 (여기는 three 를 들이지 않는다) */
const ease = (cur: number, goal: number, dt: number, rate: number) => cur + (goal - cur) * Math.min(1, dt * rate);
const turn = (cur: number, goal: number, dt: number, rate = 10) => {
  const d = ((((goal - cur + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
  return cur + d * Math.min(1, dt * rate);
};
/** 그 자리로 걸어간다. 다 왔으면 true */
function walk(m: Mover, tx: number, tz: number, speed: number, dt: number): boolean {
  const dx = tx - m.x, dz = tz - m.z, d = Math.hypot(dx, dz);
  if (d < 0.6) { m.v = 0; return true; }
  const go = Math.min(d, speed * dt);
  m.x += (dx / d) * go; m.z += (dz / d) * go;
  m.rot = turn(m.rot, Math.atan2(dx, dz), dt);
  m.v = speed;
  return go >= d - 0.01;
}
const guest = (st: Guest["st"], x: number, z: number, shelf: number): Guest => ({ st, x, z, rot: Math.PI, v: 0, k: st === "off" ? 0 : 1, t: 0, waited: 0, hit: false, counted: false, row: ROW, shelf, say: 0, sayT: 0 });
const outside = (g: Guest) => g.st === "idle" || g.st === "arrive" || g.st === "come" || g.st === "lane" || g.st === "leave" || (g.st === "enter" && g.z > 0);

export function makeWorld(rnd: () => number): DoorWorld {
  const vis = guest("idle", LANE_X, HOME_Z, 0), cust = [guest("off", 0, 0, 1), guest("off", 0, 0, 2)];
  return {
    open: 0, shownL: 0, closing: false, cmd: false, cm: MAX_CM, sees: MAX_CM, want: HOME_Z, lastZ: HOME_Z, look: 0,
    armed: true, tired: false, wasReal: false, band: 0, bandOpen: false, flowing: false, gap: FIRST_GAP, rest: 0, passing: false, passSeen: 0, grace: 0, held: false,
    n: { entered: 0, visitorIn: 0, customerIn: 0, bumped: 0, gaveUp: 0, falseOpen: 0, heldOpen: 0, passed: 0 },
    vis, cust, guests: [vis, ...cust],
    pass: [0, 1].map((k): Passer => ({ x: 425, z: k ? 0 : -140, rot: 0, v: 0, k: 0, on: !k, out: false, near: false, path: [[425, -620], [425, 790], [-520, 790]], i: 1, row: 0, speed: 96, wait: k ? 5 : 0 })),
    rnd,
  };
}

/**
 * 새 판 (실행을 새로 시작 · 다시 도전 · 모드 바꿈): 지난 판의 기록 · 손님 · 문 앞을 지나던 행인을 처음으로 돌린다.
 * 서 있던 방문객의 자리는 그대로 둔다 (끌어다 놓은 자리다). 들어가던 방문객은 처음 자리로 돌아온다.
 */
export function beginRun(w: DoorWorld) {
  const n = w.n, vis = w.vis;
  n.entered = n.visitorIn = n.customerIn = n.bumped = n.gaveUp = n.falseOpen = n.heldOpen = n.passed = 0;
  w.cmd = false; w.flowing = false; w.gap = FIRST_GAP; w.rest = 0; w.passing = false; w.passSeen = 0; w.grace = 0; w.held = false;
  w.band = 0; w.bandOpen = false; w.armed = true; w.tired = false;
  if (vis.st !== "idle") { Object.assign(vis, guest("idle", LANE_X, HOME_Z, 0)); w.want = w.lastZ = HOME_Z; }
  vis.waited = 0; vis.say = 0; vis.sayT = 0;
  for (const c of w.cust) Object.assign(c, guest("off", 0, 0, c.shelf));
  w.pass.forEach((p, slot) => { if (p.near) Object.assign(p, { on: false, out: false, near: false, k: 0, v: 0, wait: 0.6 + slot * 2.4 }); });
}

/** 센서 앞(0)을 가로질렀는지. 0 은 한쪽(지나간 쪽)에 넣는다 — 딱 0 에 선 화면도 놓치지 않고 한 번만 센다 */
export const crossed = (before: number, after: number) => (before < 0) !== (after < 0);

/** 열린 문으로 들어간다. 0 걷는 중 · 1 문이 먼저 닫혀 물러난다 · 2 방금 가게 안으로 들어섰다 */
function enter(g: Guest, w: DoorWorld, dt: number): 0 | 1 | 2 {
  const open = w.open;
  if (g.z > 16 && open < OPEN_OK) return 1;
  // 문 사이에 있는데 문이 닫히면 부딪힌다 (한 사람에 한 번만 센다)
  if (g.z <= 16 && g.z > -24 && w.closing && open < OPEN_OK - 0.03 && !g.hit) { g.hit = true; w.n.bumped += 1; g.say = 1; g.sayT = 1.8; }
  // 문틀 기둥에 걸리지 않게 문 가운데 쪽으로 한 발 옮긴 뒤 똑바로 들어간다
  const speed = g.hit && g.z > -24 ? 34 : 88;
  if (g.z > 6) walk(g, PASS_X, 4, speed, dt);
  else if (walk(g, INSIDE_X, INSIDE_Z, speed, dt)) g.st = "aisle";
  if (!g.counted && g.z < -24) { g.counted = true; w.n.entered += 1; return 2; }
  return 0;
}
/** 가게 안: 통로 → 진열대 앞에서 잠깐 고르기 → 사라진다 (fade). 다 사라졌으면 true */
function shop(g: Guest, sec: number, dt: number): boolean {
  if (g.st === "aisle") { if (walk(g, AISLE_X, AISLE_Z, 96, dt)) g.st = "shelf"; }
  else if (g.st === "shelf") { if (walk(g, SHELF_X[g.shelf], AISLE_Z, 96, dt)) { g.st = "shop"; g.t = 0; } }
  else if (g.st === "shop") { g.v = 0; g.rot = turn(g.rot, Math.PI, dt, 6); g.t += dt; if (g.t > sec) g.st = "fade"; }
  else if (g.st === "fade") { g.v = 0; g.k = Math.max(0, g.k - dt * 5); return g.k <= 0; }
  return false;
}

/**
 * 한 화면만큼 나아간다.
 *   run — 코드가 돌고 값이 오고 있다 · real — 실제 보드 · deg — 서보에 내린 각도 (멈췄으면 0) · measured — 실물 센서가 잰 거리 (가상이면 쓰지 않는다)
 */
export function step(w: DoorWorld, dt: number, run: boolean, real: boolean, deg: number, measured: number) {
  const n = w.n, vis = w.vis, cust = w.cust, guests = w.guests, pass = w.pass;

  /* ── 문: 서보 각도만 따라 움직인다 ── */
  // 첫 걸음이 툭 튀지 않게 빠르기에 한도를 둔다 (끝은 부드럽게 멎는다)
  w.open += clamp(ease(w.open, clamp(deg / 180, 0, 1), dt, 4.5) - w.open, -DOOR_SPEED * dt, DOOR_SPEED * dt);
  const open = w.open;
  w.closing = deg / 180 < open - 0.02;

  /* ── 방문객 (끌어서 옮기는 사람) ── */
  if (real !== w.wasReal) { w.armed = true; w.want = vis.z; }
  w.wasReal = real;
  // 실제 보드: 한 번 들어간 뒤에는 센서 앞이 비었다가 다시 가까워져야 다음 사람이다 (방문객이 가게 안에 있는 동안 물러나도 된다)
  if (real && run && measured > NEAR_CM) { w.armed = true; w.tired = false; vis.waited = 0; }
  if (vis.st === "idle") {
    vis.k = ease(vis.k, 1, dt, 10);
    let lo = Z_MIN, hi = Z_FAR;
    if (!real) {
      // 줄에 선 손님을 뚫고 지나가지 않는다
      for (let k = 0; k < cust.length; k++) {
        const c = cust[k];
        if ((c.st === "lane" || c.st === "enter") && c.z > -24 && Math.abs(c.x - LANE_X) < 24) { if (c.z < vis.z) lo = Math.max(lo, c.z + 58); else hi = Math.min(hi, c.z - 58); }
      }
    } else if (run) w.want = laneZFor(measured); // 실물 센서가 잰 거리에 선다 (값이 오는 동안에만)
    vis.x = ease(vis.x, LANE_X, dt, 10);
    vis.z = ease(vis.z, clamp(w.want, lo, Math.max(lo, hi)), dt, real ? 9 : 16);
    const speed = (vis.z - w.lastZ) / Math.max(dt, 0.001);
    vis.v = ease(vis.v, Math.min(Math.abs(speed), 140), dt, 10);
    vis.rot = turn(vis.rot, speed > 25 ? 0 : Math.PI, dt, 8);
    // 실제 보드: 몸이 아직 문 앞에 그려져 있어도 실물이 물러났으면(잰 거리가 멀면) 들어가지 않는다
    if (run && open >= OPEN_OK && seen(vis.x, vis.z) < NEAR_CM && (!real || (w.armed && measured < NEAR_CM))) { vis.st = "enter"; vis.hit = false; vis.counted = false; vis.waited = 0; w.armed = false; }
    else if (run && real && w.armed && !w.tired && open < OPEN_OK && vis.z <= STOP_Z + 2) {
      // 실제 보드: 손님이 기다리는 자리(문 바로 앞)에 서 있는데 문이 열리지 않으면 손님처럼 기다리다 지친다 (다가올 때마다 한 번만 센다)
      vis.waited += dt;
      if (vis.waited >= PATIENCE) { w.tired = true; n.gaveUp += 1; vis.say = 2; vis.sayT = 2.6; }
    }
  } else if (vis.st === "arrive") {
    // 새 방문객이 처음 자리로 걸어온다 (판정에 들지 않는 걸음이라 멈춘 동안에도 온다 — 와야 끌 수 있다)
    vis.k = ease(vis.k, 1, dt, 10);
    if (walk(vis, LANE_X, HOME_Z, 128, dt)) { vis.st = "idle"; w.want = HOME_Z; }
  } else if (!run) vis.v = 0;
  else if (vis.st === "enter") {
    const r = enter(vis, w, dt);
    if (r === 1) { vis.st = "idle"; w.want = vis.z; w.armed = true; }
    else if (r === 2) n.visitorIn += 1;
    // 방문객은 한 명뿐이다: 실제 보드에서는 들어서자마자 사라져, 다음에 다가오는 사람을 바로 세울 수 있게 한다
    if (real && (vis.st as Guest["st"]) === "aisle") vis.st = "fade";
  } else if (shop(vis, 1.3, dt)) {
    // 새 방문객: 보도 끝(화면 밖)에서 처음 자리로 걸어온다 — 길 한가운데에 갑자기 나타나지 않게. 실제 보드면 실물이 잰 자리에 선다
    w.look += 1;
    if (real) { vis.st = "idle"; vis.x = LANE_X; vis.z = laneZFor(measured); }
    else { vis.st = "arrive"; vis.x = FROM_X; vis.z = HOME_Z; }
    vis.rot = real ? Math.PI : Math.PI / 2; vis.say = 0; vis.waited = 0;
  }
  w.lastZ = vis.z;

  /* ── 손님 (스스로 와서 문 앞에서 기다린다) — 실행 중 · 가상 센서일 때만. 한 번에 한 명씩 온다 ── */
  const flowing = w.flowing = run && !real;
  if (run) w.rest = Math.max(0, w.rest - dt);
  let busy = false;
  for (let k = 0; k < cust.length; k++) { const st = cust[k].st; if (st === "come" || st === "lane" || st === "enter" || st === "leave") busy = true; }
  if (flowing && !busy && w.rest <= 0) {
    w.gap -= dt;
    if (w.gap <= 0) for (let k = 0; k < cust.length; k++) {
      const c = cust[k];
      if (c.st !== "off") continue;
      Object.assign(c, guest("come", FROM_X, 0, c.shelf));
      c.k = 0; c.rot = Math.PI / 2; c.row = ROW + Math.floor(w.rnd() * 3) * 6; c.z = c.row;
      w.gap = 1.5 + w.rnd() * 1.5;
      break;
    }
  }
  for (let k = 0; k < cust.length; k++) {
    const c = cust[k];
    if (c.st === "off") continue;
    if (real && outside(c)) { c.k = Math.max(0, c.k - dt * 4); c.v = 0; if (c.k <= 0) c.st = "off"; continue; }
    if (!run) { c.v = 0; continue; }
    if (c.st !== "fade") c.k = ease(c.k, 1, dt, 8);
    // 줄로 들어서는 자리에 방문객이 서 있으면 그 옆에서 멈춰 줄에 든다 (몸이 겹치지 않게)
    if (c.st === "come") { if (walk(c, vis.st === "idle" && Math.abs(vis.z - c.row) < 50 ? LANE_X - SIDE : LANE_X, c.row, 112, dt)) c.st = "lane"; }
    else if (c.st === "lane") {
      // 문 앞에 서서 들어가려는 방문객(센서 가까이) 뒤에는 줄을 서고, 길에 서 있기만 하는 방문객은 옆으로 비켜 지나간다
      const idle = vis.st === "idle", dz = c.z - vis.z;
      const queue = (vis.st === "enter" || (idle && seen(vis.x, vis.z) < NEAR_CM)) && vis.z > -24 && dz > 0;
      const stop = queue ? Math.max(STOP_Z, vis.z + 58) : STOP_Z;
      let tx = LANE_X, tz = stop;
      if (!queue && idle && dz > -46 && dz < 100) { tx = c.x < LANE_X - 10 ? LANE_X - SIDE : LANE_X + SIDE; tz = dz > 36 ? vis.z + 34 : vis.z - 50; }
      if (c.z > tz + 0.6 || Math.abs(c.x - tx) > 0.6) walk(c, tx, tz, 104, dt);
      else {
        c.v = 0; c.rot = turn(c.rot, Math.PI, dt);
        // 문 앞 자리에 섰을 때만 문을 기다린다 (방문객 뒤에 줄을 선 동안은 참을성을 세지 않는다)
        if (tz === STOP_Z) {
          if (open >= OPEN_OK) { c.st = "enter"; c.hit = false; }
          else { c.waited += dt; if (c.waited >= PATIENCE) { c.st = "leave"; c.t = 0; n.gaveUp += 1; c.say = 2; c.sayT = 2.6; } }
        }
      }
    }
    else if (c.st === "enter") { const r = enter(c, w, dt); if (r === 1) c.st = "lane"; else if (r === 2) n.customerIn += 1; }
    else if (c.st === "leave") {
      // 포기하고 왔던 길로 돌아간다. 보도 끝에 닿으면 사라진다 — 크기는 fade 에서만 줄인다 (여기서 줄이면 위에서 다시 키우는 것과 맞서 끝내 0 이 되지 않는다)
      if (c.t === 0) { if (walk(c, LANE_X, c.row, 96, dt)) c.t = 1; }
      else if (walk(c, FROM_X, c.row, 104, dt)) c.st = "fade";
    }
    else if (shop(c, 2.4, dt)) c.st = "off";
  }

  /* ── 행인 (문 앞을 가로질러 지나간다). 실제 보드 모드 · 손님이 오기 전에는 길 건너 먼 길로만 다닌다 ── */
  for (let slot = 0; slot < pass.length; slot++) {
    const p = pass[slot];
    if (!p.on) {
      p.wait -= dt;
      if (p.wait > 0) continue;
      p.near = flowing;
      p.row = (slot ? 184 : 156) + w.rnd() * 8;
      p.path = p.near
        ? (slot ? [[425, -620], [425, p.row], [-790, p.row]] : [[-790, p.row], [405, p.row], [425, -620]])
        : (slot ? [[-520, 790], [425, 790], [425, -620]] : [[425, -620], [425, 790], [-520, 790]]);
      p.on = true; p.out = false; p.x = p.path[0][0]; p.z = p.path[0][1]; p.i = 1; p.k = 0; p.speed = 90 + w.rnd() * 16;
      p.rot = Math.atan2(p.path[1][0] - p.x, p.path[1][1] - p.z);
    }
    // 센서 앞을 지나는 길은 가상 센서일 때만. 길이 바뀌면 사라졌다가 새 길에 나타난다
    if (!p.out && (p.near ? real : flowing && (p.z > 420 || p.z < -80))) p.out = true;
    if (p.out) { p.k = Math.max(0, p.k - dt * 4); p.v = 0; if (p.k <= 0) { p.on = false; p.wait = p.near === flowing ? 2.5 + w.rnd() * 3.5 : 0.6 + slot * 2.4; } continue; }
    // 문 앞을 지나는 행인은 멈춘 동안 서 있는다 (먼 길의 행인은 배경이라 계속 걷는다)
    if (p.near && !run) { p.v = 0; continue; }
    p.k = ease(p.k, 1, dt, 8);
    const to = p.path[p.i], tx = to[0], tz = to[1];
    if (p.near && Math.abs(tz - p.path[p.i - 1][1]) < 1) {
      // 줄에 선 사람이 길을 막고 있으면 그 뒤로 돌아간다
      let zt = p.row;
      for (let k = 0; k < guests.length; k++) { const g = guests[k]; if (g.st !== "off" && outside(g) && Math.abs(g.x - p.x) < 100 && Math.abs(g.z - p.row) < 60) zt = Math.min(318, g.z + 62); }
      const before = p.x - SENSOR[0], dir = Math.sign(tx - p.x) || 1;
      const vz = clamp((zt - p.z) * 2.4, -p.speed * 0.8, p.speed * 0.8), vx = dir * Math.sqrt(Math.max(p.speed * p.speed - vz * vz, 1));
      p.x += vx * dt; p.z += vz * dt; p.v = p.speed;
      p.rot = turn(p.rot, Math.atan2(vx, vz), dt, 6);
      // 문이 닫힌 채 센서 앞을 가로지른 것만 센다 (열어 둔 문 앞을 지나간 것은 「열리지 않게 했다」 가 아니다)
      if (crossed(before, p.x - SENSOR[0]) && open < HALF) n.passed += 1;
      if ((tx - p.x) * dir <= 2) p.i += 1;
    } else if (walk(p, tx, tz, p.speed, dt)) p.i += 1;
    if (p.i >= p.path.length) p.out = true;
  }

  /* ── 센서 값: 부채꼴 안에서 가장 가까운 몸 ── */
  let cm = MAX_CM, passerOnly = false;
  for (let k = 0; k < guests.length; k++) { const g = guests[k]; if (g.st !== "off" && g.k > 0.5) cm = Math.min(cm, seen(g.x, g.z, BODY_R)); }
  for (let k = 0; k < pass.length; k++) { const p = pass[k]; if (p.on && p.k > 0.5) { const d = seen(p.x, p.z, BODY_R); if (d < cm) { cm = d; passerOnly = true; } } }
  w.sees = cm;
  w.cm = real ? measured : cm;

  /* ── 행인만 있는데 문이 열렸는지 ── */
  if (run) {
    let wanting = vis.st === "enter" || (real ? measured < NEAR_CM : vis.st === "idle" && seen(vis.x, vis.z) < NEAR_CM);
    for (let k = 0; k < cust.length; k++) { const c = cust[k]; if (c.st === "enter" || (c.st === "lane" && c.z < 110)) wanting = true; }
    if (real) {
      // 실제 보드: 잰 거리가 멀찍이 들어왔다가, 문 쪽으로 다가오지 않고 다시 비면 한 명이 지나간 것이다 (그동안 문이 닫혀 있었을 때만 센다)
      if (measured > PASS_FAR) { if (w.band === 1 && !w.bandOpen) n.passed += 1; w.band = 0; w.bandOpen = false; }
      else if (measured < PASS_NEAR) w.band = 2;
      else if (w.band === 0) w.band = 1;
      if (w.band === 1 && open >= HALF) w.bandOpen = true;
      passerOnly = w.band === 1;
    }
    w.passing = passerOnly;
    w.passSeen = passerOnly ? 0.7 : real && w.band === 2 ? 0 : Math.max(0, w.passSeen - dt);
    w.grace = wanting ? OPEN_GRACE : Math.max(0, w.grace - dt);
    const cmd = deg > 45;
    // ① 방금 센서가 본 것이 행인뿐인데 문을 여는 명령이 내려왔다
    if (cmd && !w.cmd && w.passSeen > 0 && !wanting) n.falseOpen += 1;
    // ② 행인만 있는데 문이 열려 있다 (계속 열어 둔 문). 손님이 들어간 뒤 잠깐 열려 있는 것은 봐준다. 행인 한 명에 한 번만 센다
    if (!passerOnly) w.held = false;
    else if (!w.held && !wanting && w.grace <= 0 && open >= HALF) { w.held = true; n.heldOpen += 1; }
    // 멈춘 동안에는 명령을 적어 두지 않는다 (쉬는 각도는 명령이 아니다 — 값이 다시 오기 시작한 순간을 「새로 열렸다」 로 세지 않게)
    w.cmd = cmd;
  }

  /* ── 문짝: 사이에 사람이 있으면 그 몸에 걸려 더 닫히지 못한다 · 말풍선 시간 ── */
  let block = 0;
  for (let k = 0; k < guests.length; k++) {
    const g = guests[k];
    if (g.st === "enter" && g.z < 18 && g.z > -26) block = Math.max(block, (Math.abs(g.x) + CLEAR_R - 1) / LEAF);
    g.sayT = Math.max(0, g.sayT - dt);
  }
  w.shownL = Math.max(open, ease(w.shownL, Math.max(open, block), dt, 14));
}

/** 학생이 방문객을 만졌다 (끌기 · 누르기): 방문객 차례다 — 새 손님은 잠깐 쉬었다 온다. 이미 걸어오던 손님은 그대로 와서 뒤에 줄을 선다 */
export function touch(w: DoorWorld) { w.rest = REST; }

/** 문 앞 손님 자리에서 기다리는 손님이 있는지 */
export function waiting(w: DoorWorld): boolean {
  for (let k = 0; k < w.cust.length; k++) { const c = w.cust[k]; if (c.st === "lane" && c.z < STOP_Z + 1) return true; }
  return false;
}
