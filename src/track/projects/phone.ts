import { CARDS, type Inputs } from "../sim/engine";
import { parseProjectId, type Recipe } from "./recipe";

/*
 * 폰으로 조작하기: 화면의 QR 을 폰으로 찍으면, 폰이 이 프로젝트의 센서 역할을 한다
 * (거리를 줄이고 · 흙을 말리고 · 버튼을 누르고 · 카드를 대고 …). 폰이 보낸 값은 모형의 세상(Inputs)에만 들어간다.
 *
 * 안전 규칙 (폰에서 온 것은 믿지 않는다):
 *   - 폰이 보낼 수 있는 것은 { c: 조작 칸 id, v: 숫자, d: 폰 이름표 } 뿐이다. 그 밖의 모양은 버린다.
 *   - 조작 칸은 이 프로젝트에 들어 있는 부품의 것만 받는다. 숫자는 그 칸의 범위로 자른다.
 *   - 먼저 이어진 폰 한 대의 것만 받는다. 너무 잦은 것은 버린다 (1초에 RATE_MAX 개까지).
 *   - 폰에는 학생 이름 · 코드 · 기록이 가지 않는다. 폰이 받는 것은 「켜졌는지」 하나뿐이다 (PhoneState).
 */

export type PhoneControl = {
  /** 조작 칸 id (부품 id. 카드 리더기는 내 카드 · 모르는 카드 둘) */
  id: string;
  /** range: 밀어서 정하는 숫자 · hold: 누르고 있는 동안 · switch: 켜고 끄기 · tap: 한 번 */
  kind: "range" | "hold" | "switch" | "tap";
  label: string;
  /** 무엇을 흉내 내는지 한 줄 */
  hint: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  /** 처음 값 (모형의 처음 세상과 같게) */
  start: number;
};

type Spec = Omit<PhoneControl, "id" | "min" | "max" | "step" | "unit" | "start"> & Partial<Pick<PhoneControl, "min" | "max" | "step" | "unit" | "start">> & {
  id?: string;
  apply(i: Inputs, part: number, v: number): void;
};

const onOff = (kind: "hold" | "switch" | "tap", label: string, hint: string, apply: Spec["apply"]): Spec => ({ kind, label, hint, apply });

const SPECS: Record<string, Spec[]> = {
  ultrasonic: [{ kind: "range", label: "물체까지 거리", hint: "센서 앞에 손을 가까이 대거나 멀리 해요", min: 2, max: 100, step: 1, unit: "cm", start: 40, apply: (i, part, v) => { i.distance[part] = v; } }],
  light: [{ kind: "range", label: "주변 밝기", hint: "0 은 깜깜한 밤, 100 은 환한 낮이에요", min: 0, max: 100, step: 1, unit: "%", start: 75, apply: (i, part, v) => { i.covered[part] = false; i.light = v / 100; } }],
  soil: [{ kind: "range", label: "흙의 촉촉함", hint: "0 은 바싹 마른 흙, 100 은 물에 잠긴 흙이에요", min: 0, max: 100, step: 1, unit: "%", start: 30, apply: (i, _, v) => { i.soil = v / 100; } }],
  water: [{ kind: "range", label: "물통의 물", hint: "0 은 빈 통, 100 은 가득 찬 통이에요", min: 0, max: 100, step: 1, unit: "%", start: 80, apply: (i, _, v) => { i.water = v / 100; } }],
  dht: [{ kind: "range", label: "온도", hint: "방이 더워지거나 시원해져요", min: 10, max: 40, step: 1, unit: "도", start: 24, apply: (i, _, v) => { i.temp = v; } }],
  pir: [onOff("hold", "사람이 지나가요", "누르고 있는 동안 센서 앞에 사람이 있어요", (i, _, v) => { i.motion = v === 1; })],
  sound: [onOff("tap", "박수 치기", "누를 때마다 박수를 한 번 쳐요", (i, _, v) => { if (v === 1) i.sound = 1; })],
  flame: [onOff("switch", "불꽃이 가까이 있어요", "켜면 센서 앞에 불꽃이 있어요", (i, _, v) => { i.flame = v === 1; })],
  tilt: [onOff("switch", "기울이기", "켜면 스위치가 기울어져요", (i, part, v) => { i.tilted[part] = v === 1; })],
  obstacle: [onOff("hold", "센서 앞을 막기", "누르고 있는 동안 센서 앞에 물건이 있어요", (i, part, v) => { i.obstacle[part] = v === 1; })],
  button: [onOff("hold", "버튼 누르기", "누르고 있는 동안 버튼이 눌려요", (i, part, v) => { i.pressed[part] = v === 1; })],
  touch: [onOff("hold", "터치 핀 만지기", "누르고 있는 동안 핀을 만지고 있어요", (i, part, v) => { i.pressed[part] = v === 1; })],
  knob: [{ kind: "range", label: "손잡이 돌리기", hint: "0 은 끝까지 줄인 것, 100 은 끝까지 올린 것이에요", min: 0, max: 100, step: 1, unit: "%", start: 0, apply: (i, part, v) => { i.knob[part] = v / 100; } }],
  rfid: [
    { ...onOff("hold", "등록된 카드 대기", "누르고 있는 동안 내 카드를 리더기에 대요", (i, _, v) => { i.card = v === 1 ? CARDS.known : null; }), id: "rfid" },
    { ...onOff("hold", "모르는 카드 대기", "누르고 있는 동안 등록 안 된 카드를 대요", (i, _, v) => { i.card = v === 1 ? CARDS.unknown : null; }), id: "rfid-x" },
  ],
};

const specsOf = (r: Recipe) => r.inputs.flatMap((m) => (SPECS[m.id] ?? []).map((spec) => ({ module: m.id, id: spec.id ?? m.id, spec })));

/** 이 프로젝트에서 폰이 조작할 수 있는 칸 (알아채는 부품마다) */
export function phoneControls(r: Recipe): PhoneControl[] {
  return specsOf(r).map(({ id, spec }) => ({
    id, kind: spec.kind, label: spec.label, hint: spec.hint,
    min: spec.min ?? 0, max: spec.max ?? 1, step: spec.step ?? 1, unit: spec.unit ?? "", start: spec.start ?? 0,
  }));
}

export type PhoneMessage = { c: string; v: number; d: string };

/** 폰 이름표: 폰 화면이 열릴 때 스스로 지은 것 (영문 소문자 · 숫자 8~24자). 누구인지는 담기지 않는다 */
const DEVICE = /^[a-z0-9]{8,24}$/;
const CONTROL = /^[a-z-]{2,16}$/;

/** 폰에서 온 것을 모양부터 따진다. 조금이라도 다르면 null */
export function parsePhoneMessage(raw: unknown): PhoneMessage | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const keys = Object.keys(raw);
  if (keys.length !== 3) return null;
  const { c, v, d } = raw as Record<string, unknown>;
  if (typeof c !== "string" || !CONTROL.test(c)) return null;
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  if (typeof d !== "string" || !DEVICE.test(d)) return null;
  return { c, v, d };
}

/** 1초에 받는 개수 */
export const RATE_MAX = 30;

/**
 * 폰에서 온 것을 이 프로젝트에 맞게 다듬는다: 모양이 다르거나 이 프로젝트의 칸이 아니면 null, 숫자는 그 칸의 범위로 자른다.
 * 호스트의 서버도 폰이 보낸 것을 넘겨주기 전에 이것으로 한 번 거른다.
 */
export function cleanPhoneMessage(r: Recipe, raw: unknown): PhoneMessage | null {
  const msg = parsePhoneMessage(raw);
  if (!msg) return null;
  const found = specsOf(r).find((x) => x.id === msg.c);
  if (!found) return null;
  const { spec } = found;
  const v = spec.kind === "range"
    ? Math.max(spec.min ?? 0, Math.min(spec.max ?? 1, Math.round(msg.v)))
    : msg.v === 1 ? 1 : 0;
  return { c: msg.c, v, d: msg.d };
}

/** 프로젝트 id 로 거른다 (호스트 서버용). 프로젝트 id 가 아니면 null */
export function checkPhoneMessage(chapterId: string, raw: unknown): PhoneMessage | null {
  const r = parseProjectId(chapterId);
  return r ? cleanPhoneMessage(r, raw) : null;
}

export type PhoneGate = {
  /**
   * 폰에서 온 것 하나를 따진다. 받아들이면 모형의 세상에 옮기는 함수를, 아니면 null 을 돌려준다
   * (모양이 다르거나 · 이 프로젝트의 칸이 아니거나 · 다른 폰이거나 · 너무 잦으면).
   */
  accept(raw: unknown, now: number): ((inputs: Inputs) => void) | null;
  /** 이어진 폰이 있는지 */
  readonly connected: boolean;
};

/** part: 부품 id → 시뮬레이션 장치의 부품 번호 (장면의 index) */
export function phoneGate(r: Recipe, part: Readonly<Record<string, number>>): PhoneGate {
  const specs = new Map(specsOf(r).map((x) => [x.id, x]));
  let device: string | null = null;
  let windowStart = 0, count = 0;
  return {
    get connected() { return device !== null; },
    accept(raw, now) {
      const msg = cleanPhoneMessage(r, raw);
      if (!msg) return null;
      if (device !== null && msg.d !== device) return null;
      if (now - windowStart >= 1000) { windowStart = now; count = 0; }
      if (++count > RATE_MAX) return null;
      device = msg.d;
      const { spec, module } = specs.get(msg.c)!;
      return (inputs) => spec.apply(inputs, part[module] ?? 0, msg.v);
    },
  };
}

/** 화면이 폰에 알려 주는 것: 움직이는 부품이 켜졌는지 하나뿐 */
export type PhoneState = { o: 0 | 1 };

export const phoneState = (on: boolean): PhoneState => ({ o: on ? 1 : 0 });

export function parsePhoneState(raw: unknown): PhoneState | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const { o } = raw as Record<string, unknown>;
  return Object.keys(raw).length === 1 && (o === 0 || o === 1) ? { o } : null;
}

/** 폰 이름표를 새로 짓는다 */
export function newPhoneDevice(): string {
  // 36으로 나눈 나머지가 고르게 나오도록 252(36×7) 이상은 버린다
  let out = "";
  while (out.length < 12) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    for (const b of bytes) if (b < 252 && out.length < 12) out += (b % 36).toString(36);
  }
  return out;
}

/** 주소가 살아 있는 시간 (분). 호스트는 이보다 길게 주지 않는다 */
export const PHONE_MINUTES = 10;
