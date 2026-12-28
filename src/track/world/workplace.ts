/*
 * 코드의 출력을 따라 움직이는 물건의 셈 (화면을 모른다).
 *   오븐(06강): 숫자판의 남은 시간이 줄어드는 동안 굽고, 줄어든 만큼 빵이 익는다
 *   수하물 벨트(04강): 켜진 안내등 앞으로 벨트가 가방을 나른다
 */

export type Baking = { peak: number; left: number; brown: number; baking: boolean };
export const newBaking = (): Baking => ({ peak: 0, left: 0, brown: 0, baking: false });

/** 숫자판의 글("01:20")을 초로. 읽을 수 없으면 undefined */
export function clockSeconds(text?: string | null): number | undefined {
  const m = text?.trim().match(/^(\d{1,2}):?\s*(\d{1,2})$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : undefined;
}

/** 숫자판에 적힌 글 하나를 받아 오븐을 한 걸음 나아가게 한다 */
export function bake(b: Baking, text?: string | null): Baking {
  const left = clockSeconds(text);
  if (left === undefined || left === b.left) return b;
  // 시간이 늘면 새 반죽을 넣은 것이다
  if (left > b.left) return { peak: left, left, brown: 0, baking: false };
  return { peak: b.peak, left, brown: 1 - left / b.peak, baking: left > 0 };
}

/** 안내등 다섯 개 가운데 켜진 것의 자리. 모두 꺼진 짧은 틈에는 앞의 자리를 지킨다 */
export function bagTarget(leds: readonly (number | undefined)[], before: number | undefined, gap: number): number | undefined {
  const i = leds.findIndex((v) => !!v);
  return i < 0 ? before : (i - (leds.length - 1) / 2) * gap;
}
