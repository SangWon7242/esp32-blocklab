import type { Part3D, Pt, Scene3D } from "../wiring3d";
import { is595, legsOf, pinKind, readCircuit, readDevices, SR595_PIN, type Device } from "./circuit";

/*
 * 신호 흐름: 배선 장면의 선마다 「무슨 전기가 · 어느 쪽으로」 흐르는지 읽는다 (3D 시뮬레이션이 화살표 · 차례로 보여 준다).
 *
 *   ① 전원   3V3 · 5V · V 핀 → 부품 VCC (또는 + 줄)          보드 쪽에서 나간다
 *   ② 입력   센서 · 버튼 · 가변저항 → ESP32 GPIO               부품 쪽에서 보드로
 *   ③ 출력   ESP32 GPIO → LED · 부저 · 서보 · 화면 …           보드 쪽에서 부품으로
 *   ④ GND    부품 → GND (또는 − 줄)                           부품 쪽에서 보드로 돌아온다
 *
 * 선 하나를 빼고 나머지(브레드보드 속 이음 · 다른 선)로 이은 그물을 보면, 선의 두 끝 중 어느 쪽이 보드 핀에 닿는지 안다.
 * 그 핀이 GND 면 돌아오는 길, 3V3 · 5V 면 전원, GPIO 면 그 핀을 쓰는 부품이 입력인지 출력인지로 정한다.
 * 보드에 닿지 않는 회로(건전지 → 릴레이 → 펌프)는 건전지에서 나가는 빨강 선을 전원, 건전지로 들어가는 선을 GND 로 본다.
 */

export type FlowRole = "power" | "in" | "out" | "ground";

export type WireFlow = {
  /** scene.wires 번호 */
  wire: number;
  role: FlowRole;
  /** true 면 from → to 로 흐른다 (false 면 to → from) */
  forward: boolean;
  /** 차례 (1부터, 장면에 있는 역할만 센다) */
  step: number;
  /** 흐르는 길 글: 「3V3 → 조도 센서 모듈 VCC」 */
  text: string;
};

export type FlowStep = { step: number; role: FlowRole; title: string; wires: number[]; lines: string[] };

export const ROLE_ORDER: FlowRole[] = ["power", "in", "out", "ground"];
export const ROLE_TITLE: Record<FlowRole, string> = {
  power: "전원이 들어가요",
  in: "부품이 ESP32 에 알려요",
  out: "ESP32 가 부품에 보내요",
  ground: "GND 로 돌아와요",
};

const key = (p: Pt) => `${Math.round(p.x)}:${Math.round(p.y)}`;
const near = (a: Pt, b: Pt) => Math.abs(a.x - b.x) < 1.5 && Math.abs(a.y - b.y) < 1.5;
const inBox = (p: Pt, r: { x: number; y: number; w: number; h: number }) => p.x >= r.x - 2 && p.x <= r.x + r.w + 2 && p.y >= r.y - 2 && p.y <= r.y + r.h + 2;
const isRed = (c: string) => /^#(e03131|f03e3e|fa5252|c92a2a|e8590c)$/i.test(c);

const PART_NAME: Record<string, string> = {
  led: "LED", resistor: "저항", button: "버튼", buzzer: "부저", pot: "가변저항", photo: "포토레지스터", tilt: "기울기 스위치",
  rgb: "RGB LED", irrx: "적외선 수신기", dip: "칩", servo: "서보 모터", touch: "터치 패드",
};
const PROP_NAME: Record<string, string> = { battery: "건전지", jack: "전원 플러그", pump: "펌프" };
const LED_COLOR: Record<string, string> = { "#e03131": "빨강", "#2f9e44": "초록", "#fab005": "노랑", "#f59f00": "노랑", "#1c7ed6": "파랑", "#1971c2": "파랑" };
const MODULE_NAME: Record<string, string> = {
  dht: "온습도 센서", fan: "팬 모듈", flame: "불꽃 센서", joystick: "조이스틱", keypad: "키패드", ldr: "조도 센서 모듈", oled: "OLED 화면", mpu6050: "자이로 센서 모듈", pir: "인체 감지 센서",
  relay: "릴레이 모듈", rfid: "RFID 모듈", rgb: "RGB LED", rgbmod: "RGB LED 모듈", soil: "토양 수분 센서", sound: "소리 센서", tm1637: "숫자 화면", ultrasonic: "초음파 센서", water: "수위 센서", ir: "적외선 수신 모듈",
  irobstacle: "장애물 감지 센서",
};

/** 핀 하나를 쓰는 부품 쪽에서 본 방향: 입력이면 "in" */
function modeOf(n: number, devices: Device[], farModulePins: string[]): "in" | "out" {
  for (const d of devices) {
    switch (d.kind) {
      case "led": case "buzzer": case "servo": case "relay":
        if (d.pin === n) return "out"; break;
      case "rgb": if ([d.r, d.g, d.b].includes(n)) return "out"; break;
      case "fan": if ([d.inP, d.inM].includes(n)) return "out"; break;
      case "ultrasonic": if (d.trig === n) return "out"; if (d.echo === n) return "in"; break;
      case "joystick": if ([d.x, d.y, d.b].includes(n)) return "in"; break;
      case "button": case "touch": case "tilt": case "pot": case "photo": case "irrx": case "dht": case "pir": case "sound": case "flame": case "soil": case "water": case "obstacle":
        if (d.pin === n) return "in"; break;
      case "shift595": if ([d.ds, d.shcp, d.stcp].includes(n)) return "out"; break;
      default: break;
    }
  }
  // 핀별 장치가 없는 모듈 (OLED · RFID · 키패드 · 숫자 화면): 핀 이름으로
  // 자이로 센서: SDA 로 잰 값이 보드로 온다
  if (farModulePins.includes("SDA") && devices.some((d) => d.kind === "gyro") && !devices.some((d) => d.kind === "oled")) return "in";
  if (farModulePins.some((p) => /^C\d$/.test(p) || p === "MISO" || p === "Echo")) return "in";
  return "out";
}

/** 이어지는 길을 하나로: 「LED 짧은 다리 → − 줄」 + 「− 줄 → GND」 = 「LED 짧은 다리 → − 줄 → GND」 */
/** 「버튼 · 버튼」 → 「버튼 2개」 */
function group(names: string[]): string {
  const n = new Map<string, number>();
  for (const x of names) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n].map(([x, c]) => (c > 1 ? `${x} ${c}개` : x)).join(" · ");
}

function joinPaths(paths: string[][], links: Set<string>): string[] {
  let left = paths.map((p) => [...p]);
  const ins = (j: string) => left.filter((p) => p[p.length - 1] === j).length;
  const outs = (j: string) => left.filter((p) => p[0] === j).length;
  // 1) 한 줄로 잇기: 같은 자리(들어오는 길 하나 · 나가는 길 하나)에서, 또는 저항으로 이어진 두 줄 번호에서
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < left.length && !merged; i++) {
      for (let j = 0; j < left.length && !merged; j++) {
        if (i === j) continue;
        const a = left[i], b = left[j];
        const end = a[a.length - 1], start = b[0];
        const same = end === start && ins(end) === 1 && outs(end) === 1;
        const viaR = links.has(`${end}|${start}`) && ins(end) === 1 && outs(start) === 1;
        if (same || viaR) {
          left[i] = same ? [...a, ...b.slice(1)] : [...a, "저항", ...b];
          left.splice(j, 1);
          merged = true;
        }
      }
    }
  }
  // 2) 모이는 길: 「가변저항 → − 줄」 · 「LED 짧은 다리 → − 줄」 · 「− 줄 → GND」 = 「가변저항 · LED 짧은 다리 → − 줄 → GND」
  //    갈라지는 길: 「3V3 → + 줄」 · 「+ 줄 → 가변저항」 · 「+ 줄 → 소리 센서 V」 = 「3V3 → + 줄 → 가변저항 · 소리 센서 V」
  for (const joint of new Set(left.flatMap((p) => [p[0], p[p.length - 1]]))) {
    const into = left.filter((p) => p.length === 2 && p[1] === joint);
    const outOf = left.filter((p) => p.length >= 2 && p[0] === joint);
    if (into.length >= 2 && outOf.length === 1) {
      const line = [group(into.map((p) => p[0])), ...outOf[0]];
      left = [...left.filter((p) => !into.includes(p) && p !== outOf[0]), line];
      continue;
    }
    const from = left.filter((p) => p.length >= 2 && p[p.length - 1] === joint);
    const away = left.filter((p) => p.length === 2 && p[0] === joint);
    if (from.length === 1 && away.length >= 2) {
      const line = [...from[0], group(away.map((p) => p[1]))];
      left = [...left.filter((p) => !away.includes(p) && p !== from[0]), line];
    }
  }
  const lines = [...new Set(left.map((p) => p.join(" → ")))];
  // 다른 길 안에 통째로 든 길은 뺀다
  return lines.filter((l) => !lines.some((m) => m !== l && ` → ${m} → `.includes(` → ${l} → `)));
}

/** 장면의 선마다 흐름. 역할을 정하지 못한 선은 빠진다 (장식 · 보드끼리) */
export function readFlow(scene: Scene3D): { wires: WireFlow[]; steps: FlowStep[] } {
  const circuit = readCircuit(scene);
  const devices = readDevices(scene, circuit);
  const pins = scene.boards.flatMap((b) => b.pins);
  const pinAt = (p: Pt) => pins.find((q) => near(p, q));

  // 브레드보드 속 이음 · 부품 속 이음 (선은 따로) — 선 하나를 뺀 그물을 빨리 만들려고 미리 짝을 모은다
  const fixed: [string, string][] = [];
  for (const bb of scene.breadboards) {
    const mid = (bb.gap[0] + bb.gap[1]) / 2;
    const split = bb.gap[1] > bb.gap[0];
    const first = new Map<string, string>();
    for (const [x, y] of bb.holes) {
      const s = `${Math.round(x)}|${split && y > mid ? "lo" : "hi"}|${bb.x}:${bb.y}`;
      const k = key({ x, y });
      const f = first.get(s);
      if (f) fixed.push([f, k]); else first.set(s, k);
    }
    for (const r of bb.rails) {
      const ks = r.xs.map((x) => key({ x, y: r.y }));
      for (const k of ks.slice(1)) fixed.push([ks[0], k]);
    }
  }
  for (const p of scene.parts) if (p.type === "button") { fixed.push([key(p.legs[0]), key(p.legs[2])], [key(p.legs[1]), key(p.legs[3])]); }

  /** 선 skip 을 뺀 구리 그물: 점 → 대표 */
  const netsWithout = (skip: number, crossResistors = false) => {
    const parent = new Map<string, string>();
    const find = (a: string): string => {
      const p = parent.get(a);
      if (p === undefined) { parent.set(a, a); return a; }
      if (p === a) return a;
      const r = find(p);
      parent.set(a, r);
      return r;
    };
    const join = (a: string, b: string) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
    for (const [a, b] of fixed) join(a, b);
    scene.wires.forEach((w, k) => { if (k !== skip) join(key(w.from), key(w.to)); });
    if (crossResistors) for (const p of scene.parts) if (p.type === "resistor") join(key(p.a), key(p.b));
    return find;
  };

  /** 그 그물에 닿은 보드 핀 · 부품 다리 · + − 줄 */
  const railAt = (p: Pt) => {
    for (const bb of scene.breadboards) for (const r of bb.rails) if (Math.abs(r.y - p.y) < 1.5 && r.xs.some((x) => Math.abs(x - p.x) < 1.5)) return r;
    return undefined;
  };
  /** + − 줄 이름: 같은 부호 줄이 위아래 둘이면 「위 − 줄」 · 「아래 − 줄」 */
  const railName = (r: { y: number; plus: boolean }) => {
    const bb = scene.breadboards.find((b) => b.rails.includes(r as (typeof b.rails)[number]));
    const sign = r.plus ? "+ 줄" : "− 줄";
    if (!bb || bb.rails.filter((x) => x.plus === r.plus).length < 2) return sign;
    return `${r.y < (bb.gap[0] + bb.gap[1]) / 2 ? "위" : "아래"} ${sign}`;
  };
  /** 브레드보드 구멍의 열 번호 (판에 새긴 번호 = 왼쪽부터 몇 번째 열) */
  const colOf = (p: Pt) => {
    const bb = scene.breadboards.find((b) => b.holes.some(([x, y]) => near(p, { x, y })));
    if (!bb) return undefined;
    const xs = [...new Set(bb.holes.map(([x]) => Math.round(x)))].sort((a, b) => a - b);
    return xs.indexOf(Math.round(p.x)) + 1 || undefined;
  };
  const partsIn = (find: (k: string) => string, root: string) =>
    scene.parts.flatMap((part, i) => legsOf(part).flatMap((leg, li) => (find(key(leg)) === root ? [{ part, i, leg, li }] : [])));
  const pinsIn = (find: (k: string) => string, root: string) => pins.filter((q) => find(key(q)) === root);

  const nameOfPart = (part: Part3D, li: number): string => {
    if (part.type === "module") return `${typeof part.title === "string" && part.title ? part.title : MODULE_NAME[part.kind] ?? "모듈"} ${(part.pins[li]?.name ?? "").replace(/^-$/, "−")}`.trim();
    if (part.type === "prop") return PROP_NAME[part.kind] ?? "";
    if (part.type === "led") {
      // 한 장면에 LED 가 여럿이면 색으로 나눈다 (「빨강 LED 긴 다리」)
      const many = scene.parts.filter((x) => x.type === "led").length > 1;
      const color = many ? LED_COLOR[part.color.toLowerCase()] : undefined;
      return `${color ? `${color} ` : ""}LED ${li === 0 ? "긴 다리" : "짧은 다리"}`;
    }
    if (is595(part)) {
      // 74HC595 다리 이름 (1번부터): Q1~Q7 · GND · Q7' · MR · SHCP · STCP · OE · DS · Q0 · VCC
      const names: Record<number, string> = { [SR595_PIN.GND]: "GND", 9: "Q7'", [SR595_PIN.MR]: "MR", [SR595_PIN.SHCP]: "SHCP", [SR595_PIN.STCP]: "STCP", [SR595_PIN.OE]: "OE", [SR595_PIN.DS]: "DS", [SR595_PIN.VCC]: "VCC" };
      SR595_PIN.Q.forEach((no, k) => (names[no] = `Q${k}`));
      return `74HC595 ${names[li + 1] ?? ""}`.trim();
    }
    return PART_NAME[part.type] ?? "부품";
  };
  const full = netsWithout(-1);
  const props = scene.parts.flatMap((p) => (p.type === "prop" ? [p] : []));
  const propAt = (p: Pt) => props.find((q) => inBox(p, q));
  /** 그 구멍과 같은 줄(브레드보드 세로 다섯 칸)인지 */
  const sameStrip = (a: Pt, b: Pt) => scene.breadboards.some((bb) => {
    if (Math.abs(a.x - b.x) >= 1.5) return false;
    const inside = (p: Pt) => p.x >= bb.x && p.x <= bb.x + bb.w && p.y >= bb.y && p.y <= bb.y + bb.h && bb.holes.some(([x, y]) => near(p, { x, y }));
    if (!inside(a) || !inside(b)) return false;
    const mid = (bb.gap[0] + bb.gap[1]) / 2;
    return bb.gap[1] <= bb.gap[0] || (a.y < mid) === (b.y < mid);
  });
  /** 저항이면 그 너머 부품까지: ["저항", "LED 긴 다리"] */
  const throughResistor = (h: { part: Part3D; li: number }): string[] => {
    if (h.part.type !== "resistor") return [nameOfPart(h.part, h.li)];
    const r = h.part;
    const other = h.li === 0 ? r.b : r.a;
    const beyond = partsIn(full, full(key(other))).find((x) => x.part !== r && x.part.type !== "resistor");
    return beyond ? ["저항", nameOfPart(beyond.part, beyond.li)] : ["저항"];
  };
  /** 선 끝이 꽂힌 자리의 이름: 모듈 핀 · 부품 다리 · 소품 · + − 줄 · 같은 줄의 부품, 없으면 그물에 닿은 부품 */
  const farName = (find: (k: string) => string, end: Pt): string[] => {
    const all = scene.parts.flatMap((part, i) => legsOf(part).map((leg, li) => ({ part, i, leg, li })));
    const at = all.find((h) => near(h.leg, end));
    if (at) return [nameOfPart(at.part, at.li)];
    const prop = props.find((q) => inBox(end, q));
    if (prop) return [PROP_NAME[prop.kind] ?? "부품"];
    const rail = railAt(end);
    if (rail) return [railName(rail)];
    const strip = all.filter((h) => sameStrip(h.leg, end));
    const local = strip.find((h) => h.part.type !== "resistor");
    if (local) return [nameOfPart(local.part, local.li)];
    // 저항 다리만 있는 줄: 저항 너머에 부품이 있으면 「저항 → 그 부품」, 없으면 그 줄 번호(저항 나눔 회로 · GND 줄)
    // 저항 다리가 둘 넘게 모인 줄은 갈림길(저항 나눔) — 줄 번호로 부른다
    if (strip[0] && strip.length < 2) {
      const via = throughResistor(strip[0]);
      if (via.length > 1) return via;
    }
    if (strip[0]) {
      const c = colOf(end);
      if (c) return [`${c}번 줄`];
    }
    const hit = partsIn(find, find(key(end)));
    const main = hit.find((h) => h.part.type !== "resistor") ?? hit[0];
    return main ? throughResistor(main) : ["브레드보드"];
  };

  const raw: (Omit<WireFlow, "step" | "text"> & { path: string[] })[] = [];
  scene.wires.forEach((w, k) => {
    const find = netsWithout(k);
    const ends = [w.from, w.to] as const;
    // 보드 쪽 끝: 보드 핀 위에 바로 꽂힌 끝, 아니면 (선을 뺀) 그물이 보드 핀에 닿는 끝
    const direct = ends.map((e) => pinAt(e));
    // 보드 핀은 GPIO → 전원 → GND 차례로 고른다 (저항 나눔 회로는 GPIO 와 GND 를 함께 만난다)
    const rank = (l: string) => ({ gpio: 0, v33: 1, v5: 1, gnd: 2, other: 3 })[pinKind(l).kind];
    const sorted = (ps: typeof pins) => [...ps].sort((a, b) => rank(a.label) - rank(b.label));
    let netPins = ends.map((e) => sorted(pinsIn(find, find(key(e)))));
    // 구리로는 보드에 닿지 않으면 저항을 건너서 (초음파 Echo → 1kΩ · 2kΩ 나눔 → GPIO)
    if (!direct[0] && !direct[1] && !netPins[0].length && !netPins[1].length) {
      const sig = netsWithout(k, true);
      netPins = ends.map((e) => sorted(pinsIn(sig, sig(key(e)))));
    }
    let board = direct[0] && !direct[1] ? 0 : direct[1] && !direct[0] ? 1 : -1;
    if (board < 0 && !direct[0] && !direct[1]) {
      const has = netPins.map((ps) => ps.length > 0);
      if (has[0] !== has[1]) board = has[0] ? 0 : 1;
    }
    if (board < 0) {
      // 74HC595 출력(Q0~Q7) → LED: 칩이 보드 핀처럼 내보내는 선 (ESP32 → 부품 차례에 넣는다)
      const qAt = ends.map((e) => partsIn(find, find(key(e))).find((h) => is595(h.part) && (SR595_PIN.Q as readonly number[]).includes(h.li + 1)));
      const q = qAt[0] ? 0 : qAt[1] ? 1 : -1;
      if (q >= 0 && !qAt[1 - q]) {
        raw.push({ wire: k, role: "out", forward: q === 0, path: [nameOfPart(qAt[q]!.part, qAt[q]!.li), ...farName(find, ends[1 - q])] });
        return;
      }
      // 보드에 닿지 않는 회로: 건전지 · 전원 플러그 · 펌프
      const pa = ends.map(propAt);
      const src = pa.findIndex((p) => p && p.kind !== "pump");
      if (src >= 0) {
        const outOfSource = isRed(w.color);
        const other = ends[1 - src];
        const far = farName(find, other), name = PROP_NAME[pa[src]!.kind];
        const path = outOfSource ? [`${name} +`, ...far] : [...far.reverse(), `${name} −`];
        raw.push({ wire: k, role: outOfSource ? "power" : "ground", forward: outOfSource === (src === 0), path });
        return;
      }
      const pump = pa.findIndex((p) => p?.kind === "pump");
      if (pump >= 0) {
        raw.push({ wire: k, role: "power", forward: pump === 1, path: [...farName(find, ends[1 - pump]).reverse(), "펌프"] });
      }
      return;
    }
    const part = 1 - board;
    const bEnd = ends[board], pEnd = ends[part];
    const pin = direct[board] ?? netPins[board][0];
    const kind = pinKind(pin.label);
    // 보드 쪽 끝이 핀이 아니면(+ − 줄 · 저항 줄) 그 자리 이름 — 이어지는 다른 선과 한 길로 합쳐진다
    const boardSide = direct[board] ? [pin.label] : farName(find, bEnd);
    const partName = farName(find, pEnd);
    const fromBoard = (role: FlowRole) => raw.push({ wire: k, role, forward: board === 0, path: [...[...boardSide].reverse(), ...partName] });
    const toBoard = (role: FlowRole) => raw.push({ wire: k, role, forward: board === 1, path: [...[...partName].reverse(), ...boardSide] });
    if (kind.kind === "gnd") return toBoard("ground");
    if (kind.kind === "v33" || kind.kind === "v5") return fromBoard("power");
    if (kind.kind === "gpio") {
      const far = partsIn(find, find(key(pEnd)));
      const modulePins = far.flatMap((h) => (h.part.type === "module" ? [h.part.pins[h.li]?.name ?? ""] : []));
      return modeOf(kind.n, devices, modulePins) === "in" ? toBoard("in") : fromBoard("out");
    }
  });

  // 저항 하나로 이어진 두 줄 (「1번 줄」 — 저항 — 「4번 줄」): 흐름 글에서 「1번 줄 → 저항 → 4번 줄」 로 잇는다
  const links = new Set<string>();
  for (const p of scene.parts) {
    if (p.type !== "resistor") continue;
    const a = colOf(p.a), b = colOf(p.b);
    if (a && b) { links.add(`${a}번 줄|${b}번 줄`); links.add(`${b}번 줄|${a}번 줄`); }
  }
  const present = ROLE_ORDER.filter((r) => raw.some((x) => x.role === r));
  const wires: WireFlow[] = raw.map(({ path, ...x }) => ({ ...x, text: path.join(" → "), step: present.indexOf(x.role) + 1 }));
  const steps = present.map((role, i) => {
    const ws = raw.filter((x) => x.role === role);
    return { step: i + 1, role, title: ROLE_TITLE[role], wires: ws.map((x) => x.wire), lines: joinPaths(ws.map((x) => x.path), links) };
  });
  return { wires, steps };
}
