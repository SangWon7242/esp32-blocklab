import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { glowTexture } from "../../../track/wiring3d/materials";
import { place, seeded } from "./geo";
import { RAY, ROOM, SLATS, WIN, inBeam, type Live } from "./live";
import { DESK_COUNT, deskAt } from "./room";

/*
 * 교실로 들어오는 빛. 교실 안은 (보이지 않는) 지붕 그늘 속이고, 창으로 들어온 만큼만 밝아진다:
 *   햇빛 무늬 — 창 모양이 바닥에 눕는다. 살이 열린 만큼 줄무늬가 넓어진다 (glare)
 *   빛줄기 · 먼지 — 창에서 바닥까지 비스듬히
 *   교실 등 — 들어온 빛의 양(room)만큼 교실 전체가 밝아진다
 * 모두 live 의 값(해 × 살이 연 정도)만 본다.
 */

const { x0, z0, z1 } = ROOM;
const WARM = new THREE.Color("#ffe6ac");

/** 창의 네 귀(아래 왼 · 아래 오른 · 위 오른 · 위 왼)와 그 빛이 바닥에 닿는 자리 */
function corners(c: number): { win: THREE.Vector3[]; floor: THREE.Vector3[] } {
  const pts: [number, number][] = [[c - WIN.w / 2, WIN.y0], [c + WIN.w / 2, WIN.y0], [c + WIN.w / 2, WIN.y1], [c - WIN.w / 2, WIN.y1]];
  return {
    win: pts.map(([x, y]) => new THREE.Vector3(x, y, z0 + 2)),
    floor: pts.map(([x, y]) => new THREE.Vector3(x + RAY.dx * y, 0.5, z0 + RAY.dz * y)),
  };
}

const VERT = "attribute float fade; varying vec2 vUv; varying vec3 vPos; varying float vFade; void main(){ vUv = uv; vPos = position; vFade = fade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const CLIP = `if (vPos.x < ${(x0 + 1).toFixed(1)} || vPos.z > ${(z1 - 1).toFixed(1)}) discard;`;
/** 바닥 무늬: 살 줄무늬 + 창살 그림자 + 부드러운 가장자리 */
const PATCH_FRAG = `uniform vec3 tint; uniform float power; uniform float open; varying vec2 vUv; varying vec3 vPos; varying float vFade;
void main(){ ${CLIP}
  float v = vUv.y * ${SLATS}.0, f = fract(v), e = 0.06, px = fwidth(v);
  float stripe = smoothstep(0.0, e, f) * (1.0 - smoothstep(max(open - e, 0.0), open + e * 0.5, f));
  // 멀어서 줄이 한 점보다 가늘어지면 평균 밝기로 (자글거리지 않게) · 다 열리면 줄이 없다
  stripe = mix(stripe, open, smoothstep(0.3, 0.9, px));
  stripe = mix(stripe, 1.0, smoothstep(0.86, 0.97, open));
  float bar = smoothstep(0.012, 0.03, abs(vUv.x - 0.5)) * smoothstep(0.008, 0.022, abs(vUv.y - 0.72));
  float edge = smoothstep(0.0, 0.03, vUv.x) * smoothstep(0.0, 0.03, 1.0 - vUv.x) * smoothstep(0.0, 0.02, vUv.y) * smoothstep(0.0, 0.02, 1.0 - vUv.y);
  gl_FragColor = vec4(tint, power * stripe * bar * edge);
  #include <colorspace_fragment>
}`;
const SHAFT_FRAG = `uniform vec3 tint; uniform float power; varying vec3 vPos; varying float vFade;
void main(){ ${CLIP}
  gl_FragColor = vec4(tint, power * mix(0.18, 1.0, vFade * vFade));
  #include <colorspace_fragment>
}`;

function beamMaterial(frag: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: frag, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { tint: { value: WARM.clone() }, power: { value: 0 }, open: { value: 0 } },
  });
}

function quads(build: (c: number) => { pos: THREE.Vector3[]; uv: [number, number][]; fade: number[] }[]): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], fade: number[] = [], idx: number[] = [];
  for (const c of WIN.xs) for (const q of build(c)) {
    const base = pos.length / 3;
    q.pos.forEach((p, k) => { pos.push(p.x, p.y, p.z); uv.push(...q.uv[k]); fade.push(q.fade[k]); });
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("fade", new THREE.Float32BufferAttribute(fade, 1));
  g.setIndex(idx);
  return g;
}

const UV: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];
const DUST = 90;

export function SunBeams({ live }: { live: Live }) {
  const patchGeo = useMemo(() => quads((c) => [{ pos: corners(c).floor, uv: UV, fade: [0, 0, 0, 0] }]), []);
  const shaftGeo = useMemo(() => quads((c) => {
    const { win, floor } = corners(c);
    // 옆면 넷: 창의 한 변과 그 변이 바닥에 닿는 변
    return [0, 1, 2, 3].map((k) => { const n = (k + 1) % 4; return { pos: [win[k], win[n], floor[n], floor[k]], uv: UV, fade: [1, 1, 0, 0] }; });
  }), []);
  const patch = useMemo(() => beamMaterial(PATCH_FRAG), []), shaft = useMemo(() => beamMaterial(SHAFT_FRAG), []);
  const deskMat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#000000", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), []);
  const dustMat = useMemo(() => new THREE.PointsMaterial({ color: "#fff2c4", map: glowTexture(), size: 6, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), []);
  // 먼지: 빛줄기 안의 점들. 창의 한 점에서 바닥까지 가는 길 위를 아주 천천히 떠다닌다
  const dust = useMemo(() => {
    const rnd = seeded(11), seeds: { x: number; y: number; t: number; v: number }[] = [];
    while (seeds.length < DUST) {
      const c = WIN.xs[Math.floor(rnd() * WIN.xs.length)], s = { x: c + (rnd() - 0.5) * (WIN.w - 12), y: WIN.y0 + 8 + rnd() * (WIN.y1 - WIN.y0 - 16), t: rnd(), v: 0.4 + rnd() };
      if (s.x + RAY.dx * s.y > x0 + 12) seeds.push(s);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(DUST * 3), 3));
    return { g, seeds };
  }, []);
  useEffect(() => () => { for (const x of [patchGeo, shaftGeo, patch, shaft, deskMat, dustMat, dust.g]) x.dispose(); }, [patchGeo, shaftGeo, patch, shaft, deskMat, dustMat, dust]);

  // 책상 위 햇빛: 빛줄기가 닿는 책상만 (닿는 만큼) 환해진다
  const tops = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = tops.current;
    if (!mesh) return;
    const col = new THREE.Color();
    for (let i = 0; i < DESK_COUNT; i++) {
      const d = deskAt(i);
      let hit = 0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) hit += inBeam(d.at[0] + a * 20, 71.5, d.at[1] + b * 20);
      place(mesh, i, [d.at[0], 71.6, d.at[1]], [-Math.PI / 2, 0, d.yaw]);
      mesh.setColorAt(i, col.setScalar(hit / 9));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, []);

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05), g = live.glare;
    patch.uniforms.power.value = Math.min(1, g * 1.15);
    patch.uniforms.open.value = live.open;
    shaft.uniforms.power.value = g * 0.085;
    deskMat.color.copy(WARM).multiplyScalar(g * 0.62);
    dustMat.opacity = Math.min(0.9, g * 1.1);
    if (g < 0.02) return;
    const p = dust.g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < dust.seeds.length; i++) {
      const s = dust.seeds[i];
      s.t = (s.t + dt * 0.012 * s.v) % 1;
      const down = s.y * (0.08 + 0.86 * s.t), sway = Math.sin(live.t * 0.5 * s.v + i) * 4;
      p.setXYZ(i, s.x + RAY.dx * down + sway, s.y - down, z0 + RAY.dz * down + 3);
    }
    p.needsUpdate = true;
  });

  return (
    <>
      <mesh geometry={patchGeo} material={patch} renderOrder={1} raycast={() => null} frustumCulled={false} />
      <mesh geometry={shaftGeo} material={shaft} renderOrder={4} raycast={() => null} frustumCulled={false} />
      <instancedMesh ref={tops} args={[undefined, deskMat, DESK_COUNT]} renderOrder={3} raycast={() => null}><planeGeometry args={[58, 43]} /></instancedMesh>
      <points geometry={dust.g} material={dustMat} renderOrder={5} raycast={() => null} frustumCulled={false} />
    </>
  );
}

/** 교실 안의 빛: 들어온 빛만큼 밝아지는 등 둘 (교실 전체 · 창가의 햇빛) */
export function RoomLights({ live }: { live: Live }) {
  const fill = useRef<THREE.PointLight>(null), win = useRef<THREE.PointLight>(null);
  useFrame(() => {
    if (fill.current) fill.current.intensity = FILL * live.room;
    if (win.current) win.current.intensity = WINDOW * live.glare;
  });
  return (
    <>
      <pointLight ref={fill} position={[30, 262, 70]} color="#fff3df" intensity={0} distance={1700} decay={2} />
      <pointLight ref={win} position={[0, 205, z0 + 70]} color="#ffd99a" intensity={0} distance={1300} decay={2} />
    </>
  );
}
const FILL = 270000, WINDOW = 110000;

/**
 * 보이지 않는 지붕과 벽: 해 그림자만 드리운다. 잘라 낸 교실이라 지붕이 없지만, 햇빛은 창으로만 들어와야 하므로
 * 교실 안을 그늘에 둔다 (창으로 들어오는 빛은 위의 햇빛 무늬가 그린다).
 */
export function Shade() {
  const m = useMemo(() => new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), []);
  useEffect(() => () => m.dispose(), [m]);
  const { x1, h, wall } = ROOM, w = x1 - x0 + wall, d = z1 - z0 + wall;
  return (
    <group>
      <mesh castShadow material={m} position={[(x0 - wall + x1) / 2, h + 4, (z0 - wall + z1) / 2]} raycast={() => null}><boxGeometry args={[w, 3, d]} /></mesh>
      <mesh castShadow material={m} position={[(x0 - wall + x1) / 2, h / 2, z0 - wall * 0.75]} raycast={() => null}><boxGeometry args={[w, h, 3]} /></mesh>
      <mesh castShadow material={m} position={[x1 + 1.5, h / 2, 0]} raycast={() => null}><boxGeometry args={[3, h, z1 - z0]} /></mesh>
    </group>
  );
}
