/*
 * 부품 그림 (부품 고르기 카드 · 조합 칸). 원문은 scripts/wiring/project-art.mjs 가 배선 그림과 같은 부품 그림으로 만든다.
 * 그림은 작아서(모두 합쳐 약 30KB) 한꺼번에 묶는다.
 */
const files = import.meta.glob<string>("./art/*.svg", { query: "?raw", import: "default", eager: true });

/** 부품 id → 인라인 SVG 원문 (없으면 undefined) */
export const partArt = (id: string): string | undefined => files[`./art/${id}.svg`];
