import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/*
 * 여러 조각을 한 덩어리로 굽는다 (조각마다 색은 꼭짓점 색으로). 교실 가구처럼 움직이지 않는 것은
 * 조각 수가 많아도 한 번에 그려진다 — 책상 열두 개가 draw call 하나다.
 */

type V3 = [number, number, number];
type Place = { rot?: V3; scale?: V3 };

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();

export class Mesher {
  private parts: THREE.BufferGeometry[] = [];

  /** 아무 모양이나 더한다 (모양은 여기서 치운다) */
  add(src: THREE.BufferGeometry, color: string, at: V3, o: Place & { flat?: boolean } = {}): this {
    const g = src.index ? src.toNonIndexed() : src;
    if (g !== src) src.dispose();
    M.compose(P.set(...at), Q.setFromEuler(E.set(...(o.rot ?? [0, 0, 0]))), S.set(...(o.scale ?? [1, 1, 1])));
    g.applyMatrix4(M);
    if (o.flat) g.computeVertexNormals();
    for (const name of Object.keys(g.attributes)) if (name !== "position" && name !== "normal") g.deleteAttribute(name);
    const n = g.attributes.position.count, c = new THREE.Color(color), buf = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { buf[i * 3] = c.r; buf[i * 3 + 1] = c.g; buf[i * 3 + 2] = c.b; }
    g.setAttribute("color", new THREE.BufferAttribute(buf, 3));
    this.parts.push(g);
    return this;
  }

  /** 상자. sharp 면 모서리를 굴리지 않는다 (벽처럼 큰 것) */
  box(size: V3, at: V3, color: string, o: Place & { sharp?: boolean } = {}): this {
    const m = Math.min(...size);
    const g = o.sharp || m < 1.5 ? new THREE.BoxGeometry(...size) : new RoundedBoxGeometry(size[0], size[1], size[2], 1, Math.min(1.4, m * 0.22));
    return this.add(g, color, at, o);
  }

  cyl(r: number, h: number, at: V3, color: string, o: Place & { r2?: number; seg?: number } = {}): this {
    return this.add(new THREE.CylinderGeometry(o.r2 ?? r, r, h, o.seg ?? 12), color, at, o);
  }

  ball(r: number, at: V3, color: string, o: Place & { seg?: number } = {}): this {
    return this.add(new THREE.SphereGeometry(r, o.seg ?? 16, Math.max(8, Math.round((o.seg ?? 16) * 0.7))), color, at, o);
  }

  /** 각진 덩어리 (나뭇잎 · 덤불 · 구름) */
  rock(r: number, at: V3, color: string, o: Place & { detail?: number } = {}): this {
    return this.add(new THREE.IcosahedronGeometry(r, o.detail ?? 0), color, at, { ...o, flat: true });
  }

  cone(r: number, h: number, at: V3, color: string, o: Place & { seg?: number } = {}): this {
    return this.add(new THREE.ConeGeometry(r, h, o.seg ?? 7), color, at, { ...o, flat: true });
  }

  build(): THREE.BufferGeometry {
    const out = mergeGeometries(this.parts, false) ?? new THREE.BufferGeometry();
    for (const p of this.parts) p.dispose();
    this.parts = [];
    return out;
  }
}

/** 꼭짓점 색을 그대로 칠하는 재질 (한 장면에서 나눠 쓴다) */
export function paint(o: { rough?: number; flat?: boolean; side?: THREE.Side } = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.rough ?? 0.85, flatShading: o.flat ?? false, side: o.side ?? THREE.FrontSide });
  m.userData.outlineParameters = { visible: false };
  return m;
}

/** 자리 · 방향 · 크기를 인스턴스에 적는다 (처음 한 번 놓을 때 — 매 화면 부르면 배열이 새로 생긴다) */
export function place(mesh: THREE.InstancedMesh, i: number, at: V3, rot: V3 = [0, 0, 0], scale: V3 | number = 1) {
  const s = typeof scale === "number" ? S.set(scale, scale, scale) : S.set(...scale);
  mesh.setMatrixAt(i, M.compose(P.set(...at), Q.setFromEuler(E.set(...rot)), s));
}

/** 매 화면 움직이는 인스턴스용: 숫자만 받아 적는다 (배열을 새로 만들지 않는다) */
export function placeAt(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  mesh.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz)));
}

/** 씨앗이 같으면 늘 같은 수열 (나무 · 책 색이 화면마다 달라지지 않게) */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
