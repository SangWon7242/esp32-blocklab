import { projectScene as build, type ProjectScene3D } from "../../../scripts/wiring/project-scene.mjs";
import type { Recipe } from "./recipe";

/*
 * 자율 프로젝트의 3D 배선 장면: 38핀 확장 보드 + 고른 부품 + 점퍼선.
 * 수업의 배선 그림과 같은 부품 함수(scripts/wiring)로 자리를 규칙으로 정해 그 자리에서 만든다 (조합마다 파일을 두지 않는다).
 * 장면의 선을 따라가면 부품이 어느 핀에 꽂혔는지 나오므로(readDevices), 시뮬레이션 장치도 이 장면에서 읽는다.
 */

const made = new Map<string, ProjectScene3D>();

/** 같은 조합이면 같은 객체 (장면 객체가 같아야 3D 가 다시 짓지 않는다) */
export function projectScene(r: Recipe): ProjectScene3D {
  const hit = made.get(r.id);
  if (hit) return hit;
  const scene = build([...r.inputs, ...r.outputs].filter((m) => m.id !== "boardled").map((m) => ({ id: m.id, pins: r.pins.get(m.id) ?? {} })));
  made.set(r.id, scene);
  return scene;
}

export type { ProjectScene3D };
