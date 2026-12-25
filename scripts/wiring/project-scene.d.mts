import type { Scene3D } from "../../src/track/wiring3d";

/** 자율 프로젝트 장면: 3D 장면 + 부품 id → scene.parts 번호 + JUMP 점퍼 자리 */
export type ProjectScene3D = Scene3D & { index: Record<string, number>; jumper: "3V3" | "5V" };

export function projectScene(parts: readonly { id: string; pins: Readonly<Record<string, number>> }[]): ProjectScene3D;
