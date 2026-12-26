import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { carGeometry, carHeight, type CarKind } from "./carModel";

/* 창문 · 등은 차체 면에 붙어 있어야 한다 (상자를 얹으면 튀어나와 보인다) */
const kinds: CarKind[] = ["car", "van", "truck"];

describe.each(kinds)("자동차 모형: %s", (kind) => {
  const g = carGeometry(kind);
  const box = (x: THREE.BufferGeometry) => new THREE.Box3().setFromBufferAttribute(x.getAttribute("position") as THREE.BufferAttribute);

  it("겉 크기가 약속한 크기와 같다", () => {
    const b = box(g.body);
    expect(b.max.x - b.min.x).toBeCloseTo(380, 0);
    expect(b.max.y).toBeCloseTo(carHeight(kind), 0);
  });

  it("창문은 차체 면에서 1 넘게 뜨지 않는다", () => {
    const body = new THREE.Mesh(g.body, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    const p = g.glass.getAttribute("position"), n = g.glass.getAttribute("normal");
    const ray = new THREE.Raycaster();
    for (let i = 0; i < p.count; i += 3) {
      // 세모 가운데에서 안쪽으로 쏘면 곧바로 차체에 닿아야 한다
      const at = new THREE.Vector3(), v = new THREE.Vector3(), dir = new THREE.Vector3().fromBufferAttribute(n, i).negate();
      for (let k = 0; k < 3; k++) at.add(v.fromBufferAttribute(p, i + k));
      ray.set(at.divideScalar(3), dir);
      const hit = ray.intersectObject(body)[0];
      expect(hit, `세모 ${i / 3}`).toBeDefined();
      expect(hit.distance).toBeLessThan(1);
    }
  });
});
