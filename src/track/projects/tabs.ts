import { projectsFor, type Recipe } from "./recipe";

/*
 * 부품 고르기 화면의 탭: 프로젝트를 「쓰는 부품 수」 로 나눈다.
 *   2개 탭 — 부품 둘로 만드는 프로젝트 (셋을 골랐으면 그 가운데 둘만 쓰는 것)
 *   3개 탭 — 부품 셋으로 만드는 프로젝트 (움직이는 부품만 둘 골랐으면 알아채는 부품을 하나 더한 것)
 */

export type TabSize = 2 | 3;

export type ProjectTabs = {
  two: Recipe[];
  three: Recipe[];
  /** 3개 탭의 프로젝트가 「알아채는 부품을 하나 더하면」 되는 것인가 (움직이는 부품만 골랐을 때) */
  needsInput: boolean;
  /** 처음 열어 둘 탭: 고른 수와 같은 탭, 그 탭이 비었으면 다른 탭 */
  initial: TabSize;
};

const sizeOf = (r: Recipe) => r.inputs.length + r.picked.length;

export function projectTabs(selected: readonly string[]): ProjectTabs {
  const c = projectsFor(selected);
  const all = [...c.exact, ...c.partial, ...c.withInput];
  const two = all.filter((r) => sizeOf(r) === 2), three = all.filter((r) => sizeOf(r) === 3);
  const want: TabSize = new Set(selected).size >= 3 ? 3 : 2;
  const has = (size: TabSize) => (size === 2 ? two : three).length > 0;
  const other: TabSize = want === 2 ? 3 : 2;
  return { two, three, needsInput: c.withInput.length > 0, initial: has(want) || !has(other) ? want : other };
}
