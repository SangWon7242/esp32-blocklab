import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/*
 * 움직이지 않는 것(건물 · 가구 · 길 · 나무)을 한 덩어리로 굽는다.
 * 조각마다 꼭짓점에 색을 칠해 하나의 모양으로 합치므로, 상자가 수백 개여도 한 번에 그린다 (draw call 1).
 */

export type V3 = [number, number, number];

const color = new THREE.Color();
const mx = new THREE.Matrix4(), quat = new THREE.Quaternion(), euler = new THREE.Euler(), pos = new THREE.Vector3(), scl = new THREE.Vector3();

export class Builder {
  private parts: THREE.BufferGeometry[] = [];
  private off: V3 = [0, 0, 0];

  /** 이 안에서 놓는 조각은 모두 그만큼 옮겨진다 (방 하나를 방 기준 자리로 짓는다) */
  shift(x: number, y: number, z: number, fn: () => void) {
    const was = this.off;
    this.off = [was[0] + x, was[1] + y, was[2] + z];
    fn();
    this.off = was;
  }

  /** 모양 하나를 색칠해 더한다 (모양은 가져간다) */
  add(g: THREE.BufferGeometry, hex: string, at: V3, rot?: V3, scale?: V3) {
    const c = g.index ? g.toNonIndexed() : g;
    if (c !== g) g.dispose();
    c.deleteAttribute("uv");
    euler.set(rot?.[0] ?? 0, rot?.[1] ?? 0, rot?.[2] ?? 0);
    mx.compose(pos.set(at[0] + this.off[0], at[1] + this.off[1], at[2] + this.off[2]), quat.setFromEuler(euler), scl.set(scale?.[0] ?? 1, scale?.[1] ?? 1, scale?.[2] ?? 1));
    c.applyMatrix4(mx);
    color.set(hex);
    const n = c.getAttribute("position").count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b; }
    c.setAttribute("color", new THREE.BufferAttribute(col, 3));
    this.parts.push(c);
  }

  box(size: V3, at: V3, hex: string, rot?: V3) { this.add(new THREE.BoxGeometry(size[0], size[1], size[2]), hex, at, rot); }
  cyl(r: number, h: number, at: V3, hex: string, o: { seg?: number; r2?: number; rot?: V3 } = {}) {
    this.add(new THREE.CylinderGeometry(o.r2 ?? r, r, h, o.seg ?? 12), hex, at, o.rot);
  }
  cone(r: number, h: number, at: V3, hex: string, seg = 7, rot?: V3) { this.add(new THREE.ConeGeometry(r, h, seg), hex, at, rot); }
  /** 각진 덩어리 (나뭇잎 · 덤불 · 돌) */
  blob(r: number, at: V3, hex: string, scale?: V3) { this.add(new THREE.IcosahedronGeometry(r, 0), hex, at, undefined, scale); }
  ball(r: number, at: V3, hex: string, scale?: V3) { this.add(new THREE.SphereGeometry(r, 14, 10), hex, at, undefined, scale); }
  /** 바닥에 누운 고리 (운동장 선) */
  ring(r1: number, r2: number, at: V3, hex: string) { this.add(new THREE.RingGeometry(r1, r2, 40), hex, at, [-Math.PI / 2, 0, 0]); }

  /**
   * 옆에서 본 모양(z · y)을 x 쪽으로 두께만큼 밀어 낸 벽 (비스듬히 잘린 옆벽 · 박공).
   * x 는 벽 가운데.
   */
  wallX(points: [number, number][], x: number, thick: number, hex: string) {
    const sh = new THREE.Shape();
    points.forEach(([z, y], k) => (k ? sh.lineTo(z, y) : sh.moveTo(z, y)));
    const g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false });
    g.translate(0, 0, -thick / 2);
    g.rotateY(-Math.PI / 2);
    this.add(g, hex, [x, 0, 0]);
  }

  /** kit 의 Tree 와 같은 비율의 나무 */
  tree(at: V3, s = 1, kind: "round" | "pine" = "round") {
    const leaf = kind === "pine" ? "#3f8f5b" : "#5fae5a", leaf2 = kind === "pine" ? "#357a4e" : "#74bf63";
    const [x, y, z] = at;
    this.add(new THREE.CylinderGeometry(8 * s, 11 * s, 110 * s, 7), "#8f6238", [x, y + 55 * s, z]);
    if (kind === "pine") {
      [[120, 74, 120], [176, 58, 100], [226, 40, 84]].forEach(([py, r, h], k) => this.cone(r * s, h * s, [x, y + py * s, z], k % 2 ? leaf2 : leaf));
    } else {
      [[0, 168, 0, 70], [46, 150, 14, 46], [-44, 146, -10, 48], [8, 214, -8, 46]].forEach(([px, py, pz, r], k) => this.blob(r * s, [x + px * s, y + py * s, z + pz * s], k % 2 ? leaf2 : leaf));
    }
  }
  bush(at: V3, s = 1, hex = "#63ad5c") {
    [[0, 22, 0, 30], [26, 16, 6, 22], [-24, 15, -4, 21]].forEach(([px, py, pz, r]) => this.blob(r * s, [at[0] + px * s, at[1] + py * s, at[2] + pz * s], hex));
  }

  done(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts, false) ?? new THREE.BufferGeometry();
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    g.computeBoundingSphere();
    return g;
  }
}

/** 구운 덩어리에 쓰는 재질 (꼭짓점 색). 모두 하나를 나눠 쓴다 */
let baked: THREE.MeshStandardMaterial | null = null;
export function bakedMat(): THREE.MeshStandardMaterial {
  if (!baked) {
    baked = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 });
    baked.userData.outlineParameters = { visible: false };
  }
  return baked;
}
