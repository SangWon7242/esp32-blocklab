import { BUILTIN_LED, INPUTS, OUTPUTS, type InputModule, type OutputModule, type ProjectModule } from "./modules";
import { allocatePins, type PinPlan } from "./pins";
import { josa } from "./words";

/*
 * 조합(recipe): 입력 1~2개 + 출력 0~2개, 고른 부품은 모두 합쳐 2~3개.
 *   - 입력이 둘이면 「그리고(and)」 · 「또는(or)」 가운데 하나로 잇는다
 *   - 출력을 고르지 않으면 보드의 파란 LED 가 출력이 된다
 * id 는 `mix-<입력…>-<출력…>[-and|-or]` — 부품은 목록(modules.ts) 순서. id 만 있으면 같은 조합을 다시 만든다.
 */

export const PROJECT_PREFIX = "mix-";
export type Op = "and" | "or";

export type Recipe = {
  id: string;
  inputs: readonly InputModule[];
  /** 학생이 고른 출력 (없으면 빈 배열) */
  picked: readonly OutputModule[];
  /** 실제로 쓰는 출력: 고른 것, 없으면 보드 LED */
  outputs: readonly OutputModule[];
  op: Op | null;
  /** 한 번 알아채면 잠깐 켰다 끄는 꼴인가 (카드 · 박수 · 사람 감지가 들어 있으면) */
  pulse: boolean;
  pins: PinPlan;
  title: string;
};

const order = <M extends ProjectModule>(list: readonly M[], ids: readonly string[]): M[] => list.filter((m) => ids.includes(m.id));

/** 같이 쓰기 어려운 두 입력: 둘 다 잠깐뿐인 신호를 「그리고」 로 묶거나, 박수(아주 자주 봐야 한다)와 온습도(2초에 한 번만 잰다) */
function clash(a: InputModule, b: InputModule, op: Op): boolean {
  if (op === "and" && a.style === "pulse" && b.style === "pulse") return true;
  const ids = [a.id, b.id];
  return ids.includes("sound") && ids.includes("dht");
}

function titleOf(inputs: readonly InputModule[], outputs: readonly OutputModule[], op: Op | null): string {
  const when = inputs.length === 1 ? inputs[0].phrase.when : `${op === "and" ? inputs[0].phrase.and : inputs[0].phrase.or} ${inputs[1].phrase.when}`;
  const things = outputs.map((o) => o.phrase.thing);
  return `${when} ${things.length === 1 ? things[0] : `${josa(things[0], "과/와")} ${things[1]}`}`;
}

function make(inputs: InputModule[], picked: OutputModule[], op: Op | null): Recipe | null {
  const total = inputs.length + picked.length;
  if (inputs.length < 1 || inputs.length > 2 || picked.length > 2 || total < 2 || total > 3) return null;
  if ((inputs.length === 2) !== (op !== null)) return null;
  if (op && clash(inputs[0], inputs[1], op)) return null;
  const outputs = picked.length ? picked : [BUILTIN_LED];
  const id = `${PROJECT_PREFIX}${[...inputs, ...picked].map((m) => m.id).join("-")}${op ? `-${op}` : ""}`;
  return { id, inputs, picked, outputs, op, pulse: inputs.some((i) => i.style === "pulse"), pins: allocatePins([...inputs, ...outputs]), title: titleOf(inputs, outputs, op) };
}

export const isProjectId = (id: string | null | undefined): id is string => typeof id === "string" && id.startsWith(PROJECT_PREFIX) && parseProjectId(id) !== null;

/** 맞는 id 만 기억한다 (조합 수만큼만 찬다). 틀린 id 까지 기억하면 서버에서 아무 글자나 넘겨 메모리를 채울 수 있다 */
const cache = new Map<string, Recipe>();

/** id → 조합 (같은 id 면 같은 객체). 모르는 부품 · 순서가 다른 id · 만들 수 없는 조합은 null */
export function parseProjectId(id: string): Recipe | null {
  const hit = cache.get(id);
  if (hit) return hit;
  let recipe: Recipe | null = null;
  if (id.startsWith(PROJECT_PREFIX) && id.length <= 80) {
    const tokens = id.slice(PROJECT_PREFIX.length).split("-");
    const last = tokens[tokens.length - 1];
    const op = last === "and" || last === "or" ? last : null;
    const ids = op ? tokens.slice(0, -1) : tokens;
    const made = new Set(ids).size === ids.length ? make(order(INPUTS, ids), order(OUTPUTS, ids), op) : null;
    recipe = made && made.id === id ? made : null;
  }
  if (recipe) cache.set(id, recipe);
  return recipe;
}

const both = (inputs: InputModule[], outputs: OutputModule[]): Recipe[] =>
  (inputs.length === 2 ? (["and", "or"] as const).map((op) => make(inputs, outputs, op)) : [make(inputs, outputs, null)]).filter((r): r is Recipe => r !== null);

const pairs = <T>(list: readonly T[]): [T, T][] => list.flatMap((a, i) => list.slice(i + 1).map((b): [T, T] => [a, b]));

export type ProjectChoices = {
  /** 고른 부품을 모두 쓰는 프로젝트 */
  exact: Recipe[];
  /** 고른 부품 가운데 둘만 쓰는 프로젝트 (셋을 골랐을 때) */
  partial: Recipe[];
  /** 입력 부품이 없을 때: 입력을 하나 더하면 할 수 있는 프로젝트 */
  withInput: Recipe[];
};

/** 고른 부품(2~3개)으로 만들 수 있는 프로젝트 */
export function projectsFor(selected: readonly string[]): ProjectChoices {
  const ids = [...new Set(selected)];
  const inputs = order(INPUTS, ids), outputs = order(OUTPUTS, ids);
  const none: ProjectChoices = { exact: [], partial: [], withInput: [] };
  if (inputs.length + outputs.length !== ids.length || ids.length < 2 || ids.length > 3) return none;
  if (!inputs.length) {
    return { ...none, withInput: outputs.length <= 2 ? INPUTS.flatMap((i) => both([i], outputs)) : [] };
  }
  const exact = both(inputs, outputs);
  const partial: Recipe[] = [];
  if (ids.length === 3) {
    for (const [a, b] of pairs(inputs)) partial.push(...both([a, b], []));
    for (const i of inputs) for (const o of outputs) partial.push(...both([i], [o]));
  }
  const seen = new Set(exact.map((r) => r.id));
  return { exact, partial: partial.filter((r) => !seen.has(r.id) && !!seen.add(r.id)), withInput: [] };
}

/** 모든 프로젝트 (시험 · 검색용). 2부품 조합만 또는 3부품까지 */
export function allRecipes(size: 2 | 3 = 3): Recipe[] {
  const out: Recipe[] = [];
  for (const i of INPUTS) for (const o of OUTPUTS) out.push(...both([i], [o]));
  for (const [a, b] of pairs(INPUTS)) out.push(...both([a, b], []));
  if (size === 3) {
    for (const i of INPUTS) for (const [o1, o2] of pairs(OUTPUTS)) out.push(...both([i], [o1, o2]));
    for (const [a, b] of pairs(INPUTS)) for (const o of OUTPUTS) out.push(...both([a, b], [o]));
  }
  return out;
}

/** 조합에 든 부품 (입력 → 실제 출력 순서) */
export const recipeModules = (r: Recipe): ProjectModule[] => [...r.inputs, ...r.outputs];
