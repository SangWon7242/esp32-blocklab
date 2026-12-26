import * as THREE from "three";

/*
 * 움직이지 않는 것들(집 · 담 · 나무 · 길 표시)을 한 덩어리로 굽는다.
 * 조각마다 색을 꼭짓점에 적어 두고 재질 하나로 그리므로, 수백 조각이 draw call 하나가 된다.
 */

type V3 = [number, number, number];

export class Builder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly c = new THREE.Color();
  private readonly v = new THREE.Vector3();
  private readonly n = new THREE.Matrix3();

  /** 도형 하나를 자리 · 방향 · 크기에 맞춰 더한다 (도형은 여기서 치운다) */
  add(g: THREE.BufferGeometry, color: string, at: V3, rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]): this {
    const flat = g.index ? g.toNonIndexed() : g;
    this.m.compose(new THREE.Vector3(...at), this.q.setFromEuler(this.e.set(rot[0], rot[1], rot[2])), new THREE.Vector3(...scale));
    this.n.getNormalMatrix(this.m);
    this.c.set(color);
    const p = flat.getAttribute("position"), nn = flat.getAttribute("normal");
    for (let k = 0; k < p.count; k++) {
      this.v.fromBufferAttribute(p, k).applyMatrix4(this.m);
      this.pos.push(this.v.x, this.v.y, this.v.z);
      this.v.fromBufferAttribute(nn, k).applyMatrix3(this.n).normalize();
      this.nor.push(this.v.x, this.v.y, this.v.z);
      this.col.push(this.c.r, this.c.g, this.c.b);
    }
    if (flat !== g) flat.dispose();
    g.dispose();
    return this;
  }

  box(size: V3, at: V3, color: string, rotY = 0): this {
    return this.add(new THREE.BoxGeometry(size[0], size[1], size[2]), color, at, [0, rotY, 0]);
  }
  /** 바닥에 깐 얇은 판 (길 · 선). at 의 y 는 윗면 높이 */
  flat(size: [number, number], at: V3, color: string, rotY = 0): this {
    return this.add(new THREE.PlaneGeometry(size[0], size[1]), color, at, [-Math.PI / 2, 0, rotY]);
  }
  cyl(r: number, h: number, at: V3, color: string, seg = 8, r2 = r, rot: V3 = [0, 0, 0]): this {
    return this.add(new THREE.CylinderGeometry(r2, r, h, seg), color, at, rot);
  }
  cone(r: number, h: number, at: V3, color: string, seg = 7): this {
    return this.add(new THREE.ConeGeometry(r, h, seg), color, at);
  }
  blob(r: number, at: V3, color: string, scale: V3 = [1, 1, 1], detail = 0): this {
    return this.add(new THREE.IcosahedronGeometry(r, detail), color, at, [0, at[0] * 0.013 + at[2] * 0.007, 0], scale);
  }
  /** 박공지붕 (용마루가 x 방향): 너비 w · 높이 h · 깊이 d. at 은 밑면 가운데 */
  gable(w: number, h: number, d: number, at: V3, color: string, rotY = 0): this {
    const sh = new THREE.Shape();
    sh.moveTo(-d / 2, 0); sh.lineTo(d / 2, 0); sh.lineTo(0, h); sh.lineTo(-d / 2, 0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false });
    g.translate(0, 0, -w / 2);
    g.rotateY(Math.PI / 2);
    g.deleteAttribute("uv");
    return this.add(g, color, at, [0, rotY, 0]);
  }
  /** 바닥의 세모 (화살표 머리). 뾰족한 쪽이 -z */
  tri(w: number, d: number, at: V3, color: string, rotY = 0): this {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-w / 2, 0, d / 2, w / 2, 0, d / 2, 0, 0, -d / 2], 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    return this.add(g, color, at, [0, rotY, 0]);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    this.pos = []; this.nor = []; this.col = [];
    return g;
  }
}

/** 꼭짓점 색으로 그리는 재질 (구운 덩어리 하나에 하나) */
export function bakedMaterial(o: { rough?: number; flat?: boolean } = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.rough ?? 0.88, metalness: 0, flatShading: o.flat ?? true });
  m.userData.outlineParameters = { visible: false };
  return m;
}
