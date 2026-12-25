import type { PinKind, Pins, ProjectModule } from "./modules";

/*
 * 핀 배정. 부품은 그 부품을 배운 수업의 핀을 먼저 쓴다(배선 그림과 같게). 두 부품이 같은 핀을 원하면
 * 먼저 온 부품이 갖고, 나중 부품은 같은 종류의 다른 핀으로 간다. 같은 조합이면 늘 같은 결과.
 *   - 아날로그(ADC)는 34 · 35 · 36 · 39 · 32 · 33 번만 (WiFi 와 함께 써도 되는 ADC1)
 *   - 화면(OLED)은 SCL 22 · SDA 21. 카드 리더기는 평소 22 · 21, 화면과 함께면 SCL 18 · SDA 19
 *     (같은 두 선을 나눠 쓰면 화면이 안 켜진다 — 실물 확인 2026-10-31)
 *   - 2번은 보드의 파란 LED, 기본 보드에 없는 15번은 쓰지 않는다
 */

const POOL: Record<PinKind, readonly number[]> = {
  adc: [34, 35, 36, 39, 32, 33],
  digital: [26, 25, 27, 14, 13, 12, 23, 17, 4, 5, 18, 19, 33, 32],
  touch: [4, 32, 33, 27, 14, 13, 12],
};

/** 부품 id → 그 부품의 핀 (역할 이름 → 번호) */
export type PinPlan = ReadonlyMap<string, Pins>;

export function allocatePins(modules: readonly ProjectModule[]): PinPlan {
  const plan = new Map<string, Record<string, number>>(modules.map((m) => [m.id, {}]));
  const taken = new Set<number>([2, 21, 22]);
  const hasOled = modules.some((m) => m.id === "oled");
  for (const m of modules) {
    if (m.id === "oled") Object.assign(plan.get(m.id)!, { scl: 22, sda: 21 });
    if (m.id === "rfid") {
      const pins = hasOled ? { scl: 18, sda: 19 } : { scl: 22, sda: 21 };
      Object.assign(plan.get(m.id)!, pins);
      taken.add(pins.scl).add(pins.sda);
    }
  }
  const take = (id: string, role: string, pin: number) => { plan.get(id)![role] = pin; taken.add(pin); };
  // ① 수업에서 쓰던 핀(첫째 선호)이 비어 있으면 그 핀
  for (const m of modules) for (const n of m.needs) if (!taken.has(n.prefer[0])) take(m.id, n.role, n.prefer[0]);
  // ② 못 받은 핀은 다음 선호 → 같은 종류의 빈 핀
  for (const m of modules) {
    for (const n of m.needs) {
      if (plan.get(m.id)![n.role] !== undefined) continue;
      const pin = [...n.prefer, ...POOL[n.kind]].find((p) => !taken.has(p));
      if (pin === undefined) throw new Error(`핀이 모자라요: ${m.id}.${n.role}`);
      take(m.id, n.role, pin);
    }
  }
  return plan;
}

/** 수업에서 쓰던 핀과 달라진 부품 핀 (연결표가 「수업 그림과 달라요」 라고 알려 준다) */
export function movedPins(m: ProjectModule, pins: Pins): { role: string; from: number; to: number }[] {
  const moved = m.needs.filter((n) => pins[n.role] !== n.prefer[0]).map((n) => ({ role: n.part, from: n.prefer[0], to: pins[n.role] }));
  if (m.id === "rfid" && pins.scl !== 22) moved.push({ role: "SCL", from: 22, to: pins.scl }, { role: "SDA", from: 21, to: pins.sda });
  return moved;
}
