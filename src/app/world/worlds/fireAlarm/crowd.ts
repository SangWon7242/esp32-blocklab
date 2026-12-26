import { SITES, SLOTS, type FireState, type SiteId } from "./layout";

/*
 * 집과 학교에 있는 사람들의 움직임 (화면을 모르는 셈 — 그리기는 people.tsx).
 * 평소에는 제자리 둘레를 천천히 오간다. 경보가 켜진 것을 알아채면(FireState.alarm) 차분히 걸어 모이는 곳으로 가고,
 * 불도 경보도 없어지면 돌아온다. 경보가 없으면 모른다 — 불이 다 번져 연기가 찬 뒤에야(tooLate) 늦게 나온다.
 *
 * 대피한 사람 수는 화재 한 건마다 따로 센다: 그 불을 알리는 경보(불이 붙은 뒤에 켜진 경보)를 듣고 모이는 곳에 있는 사람만이다.
 * 지난 불이나 처음부터 켜져 있던 경보로 이미 나와 있던 사람은 새 불의 대피로 세지 않는다.
 */

export type P2 = [number, number];
export type Route = {
  site: SiteId;
  /** 평소 오가는 두 자리와 그 자리에서 바라보는 쪽 */
  a: P2; b: P2; fa: number; fb: number;
  /** 밖으로 나가는 길 (앞이 트인 쪽) */
  out: P2[];
  /** 불이 나는 방 사람: 비상문이 있으면 그 문으로 나간다. gate 는 문을 지나는 점의 차례 */
  door?: P2[]; gate?: number;
  /** 문이 안 열려 돌아 나가는 길 */
  around?: P2[];
  /** 경보를 듣고 움직이기까지 (초) */
  react: number;
  wave?: boolean;
};

const HX = SITES.house.x, SX = SITES.school.x;
export const ROUTES: Route[] = [
  { site: "house", a: [HX + 20, -232], b: [HX + 125, -226], fa: Math.PI, fb: 0.5, out: [[HX + 150, -226], [HX + 150, 30]], door: [[HX + 150, -226], [HX + 150, -36], [HX + 150, 36]], gate: 2, around: [[HX + 150, -226], [HX - 70, -226], [HX - 70, 30]], react: 0.6 },
  { site: "house", a: [-690, -110], b: [-645, -232], fa: 0.2, fb: 2.7, out: [[-640, 30]], react: 1.1 },
  { site: "house", a: [-850, -70], b: [-836, -190], fa: 0.7, fb: 1.3, out: [[-700, -40], [-690, 30]], react: 1.5 },
  { site: "school", a: [SX + 15, -40], b: [SX + 15, -150], fa: -1.4, fb: 2.5, out: [[SX + 15, 30]], door: [[SX + 15, -14], [SX + 150, -14], [SX + 150, 36]], gate: 2, around: [[SX + 15, -14], [SX + 15, 30]], react: 0.6 },
  { site: "school", a: [660, -286], b: [812, -286], fa: 0.25, fb: -0.25, out: [[705, -250], [705, 30]], react: 0.9, wave: true },
  { site: "school", a: [705, -148], b: [705, -62], fa: Math.PI, fb: Math.PI, out: [[705, 30]], react: 1.2 },
  { site: "school", a: [835, -140], b: [835, -66], fa: Math.PI, fb: 2.6, out: [[835, 30]], react: 1.6 },
];

export type Body = {
  x: number; z: number; rot: number;
  mode: "idle" | "out" | "wait" | "back";
  path: P2[]; gate: number; held: number; rest: number; at: "a" | "b"; walking: boolean; wave: number; slot: P2;
  /** 지금 걷는 빠르기 (걸음 그리기) */
  speed: number;
  /** 어느 불의 경보를 듣고 나왔는지 (FireState.ignitions). 0 이면 불과 상관없이 나왔다 (거짓 경보 · 미리 켜져 있던 경보) */
  incident: number;
};

const OUT_SPEED = 128, BACK_SPEED = 92, IDLE_SPEED = 40;
/** 모이는 곳에서 돌아갈 때 한 사람씩 두는 사이 (초) */
const BACK_GAP = 0.7;

function place(p: Body, w: Route, i: number) {
  p.x = w.a[0]; p.z = w.a[1]; p.rot = w.fa; p.mode = "idle"; p.path = []; p.gate = -1; p.held = 0; p.rest = 1.5 + i * 0.9;
  p.at = "a"; p.walking = false; p.wave = 0; p.slot = SLOTS[0]; p.speed = 0; p.incident = 0;
}

export function newBodies(): Body[] {
  return ROUTES.map((w, i) => {
    const p = {} as Body;
    place(p, w, i);
    return p;
  });
}

/** 새 판: 모두 처음 자리로 */
export function resetBodies(bodies: Body[]) {
  ROUTES.forEach((w, i) => place(bodies[i], w, i));
}

/**
 * 한 화면만큼 움직인다. st.gathered · st.evacuated · st.people · st.astir 를 고쳐 적는다.
 * st.live 가 false 면(멈춤 · 실제 보드의 값이 끊김) 대피는 그 자리에 선다 — 평소처럼 오가는 사람만 계속 오간다.
 */
export function stepCrowd(bodies: Body[], st: FireState, dt: number, hasDoor: boolean) {
  const live = st.live;
  // 불도 경보도 없어졌다: 돌아가도 된다
  const clear = !st.alarm && !st.burning && st.fire <= 0 && st.clearT > 2.5;
  // 지금 들리는 경보가 알리는 불의 번호 (그 불과 상관없는 경보면 0)
  const incident = st.tooLate || st.heard ? st.ignitions : 0;
  let slotN = 0, gathered = 0, evacuated = 0, people = 0, walkers = 0, astir = 0;
  for (let i = 0; i < ROUTES.length; i++) if (ROUTES[i].site === st.site && bodies[i].mode === "out") walkers += 1;
  for (let i = 0; i < ROUTES.length; i++) {
    const w = ROUTES[i], p = bodies[i];
    const mine = w.site === st.site;
    if (mine) people += 1;
    const order = slotN;
    const slot = mine ? SLOTS[slotN++ % SLOTS.length] : p.slot;
    // 알아챈다: 경보가 한동안 켜져 있거나, 이번 불의 경보가 끊겨 울리더라도 모두 더해 그만큼 울렸거나, 연기가 가득 찼다 (늦었다)
    const call = live && mine && (st.tooLate || (st.alarm && st.alarmT > w.react) || (st.burning && st.rang > w.react));
    let speed = 0, face: number | null = null;

    if (p.mode === "idle") {
      if (call) {
        const viaDoor = hasDoor && w.door;
        p.path = [...(viaDoor ? w.door! : w.out), slot];
        p.gate = viaDoor ? w.gate ?? -1 : -1;
        p.held = 0; p.slot = slot; p.mode = "out"; p.walking = false; p.incident = incident;
      } else if (p.walking) {
        const goal = p.at === "a" ? w.b : w.a;
        if (step(p, goal, IDLE_SPEED * dt)) { p.walking = false; p.at = p.at === "a" ? "b" : "a"; p.rest = 2.5 + ((i * 37 + Math.floor(p.x)) % 30) / 10; p.wave = w.wave && p.at === "b" ? 1.6 : 0; }
        else speed = IDLE_SPEED;
      } else {
        p.rest -= dt;
        p.wave = Math.max(0, p.wave - dt);
        face = p.at === "a" ? w.fa : w.fb;
        if (p.rest <= 0) p.walking = true;
      }
    } else if (!live) {
      // 멈춘 동안: 가던 사람도 기다리던 사람도 그 자리에 선다
    } else if (p.mode === "out") {
      // 나가는 길에 이번 불의 경보가 들리면 그 불로 대피하는 것이다
      if (call && incident) p.incident = incident;
      const next = p.path[0];
      // 비상문 앞: 문이 열려야 지나간다. 한동안 안 열리면 돌아서 나간다
      const blocked = p.gate >= 0 && p.path.length === (w.door!.length + 1 - p.gate) && st.o.door < 0.55;
      if (blocked) {
        p.held += dt;
        face = 0;
        if (p.held > 2) { p.path = [...(w.around ?? w.out), p.slot]; p.gate = -1; }
      } else if (step(p, next, OUT_SPEED * dt)) {
        p.path.shift();
        if (!p.path.length) { p.mode = "wait"; p.held = 0; }
      } else speed = OUT_SPEED;
    } else if (p.mode === "wait") {
      // 건물 쪽을 바라보며 기다린다. 나와 있는 동안 새 불의 경보가 들리면 그 불로도 대피해 있는 것이다
      if (call && incident) p.incident = incident;
      face = Math.atan2(SITES[w.site].x - p.x, -170 - p.z);
      p.held += dt;
      // 다 모이고 잠깐 기다린 뒤에 돌아간다. 한꺼번에 줄 맞춰 떠나지 않고 한 사람씩 조금 사이를 두고 걸어간다
      if (!mine || (clear && p.held > 2.5 && walkers === 0 && st.clearT > 2.5 + order * BACK_GAP)) { p.path = [...[...w.out].reverse(), w.a]; p.mode = "back"; }
    } else if (call) {
      // 돌아가는 길에 다시 울리면: 온 길을 되짚어 나간다
      const full = [...[...w.out].reverse(), w.a];
      p.path = [...full.slice(0, full.length - p.path.length).reverse(), slot];
      p.gate = -1; p.held = 0; p.slot = slot; p.mode = "out"; p.incident = incident;
    } else if (step(p, p.path[0], BACK_SPEED * dt)) {
      p.path.shift();
      if (!p.path.length) { p.mode = "idle"; p.at = "a"; p.walking = false; p.rest = 2 + i * 0.4; }
    } else speed = BACK_SPEED;

    if (mine && p.mode === "wait") {
      gathered += 1;
      if (st.ignitions > 0 && p.incident === st.ignitions) evacuated += 1;
    }
    if (p.mode !== "idle") astir += 1;
    if (face !== null) p.rot = turn(p.rot, face, dt * 5);
    p.speed = speed;
  }
  st.astir = astir;
  st.gathered = gathered;
  st.evacuated = evacuated;
  st.people = people;
}

/** 목표 쪽으로 한 걸음. 닿았으면 true. 걷는 쪽을 바라본다 */
function step(p: Body, goal: P2, d: number): boolean {
  const dx = goal[0] - p.x, dz = goal[1] - p.z, len = Math.hypot(dx, dz);
  if (len <= Math.max(d, 2)) { p.x = goal[0]; p.z = goal[1]; return true; }
  p.x += (dx / len) * d; p.z += (dz / len) * d;
  p.rot = turn(p.rot, Math.atan2(dx, dz), 0.22);
  return false;
}

/** 가까운 쪽으로 돈다 */
function turn(cur: number, goal: number, k: number): number {
  let d = goal - cur;
  d = ((d + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return cur + d * Math.min(1, k);
}
