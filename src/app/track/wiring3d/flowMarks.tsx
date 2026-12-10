import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Scene3D } from "@/track/wiring3d";
import type { FlowRole, WireFlow } from "@/track/sim/flow";
import type { Layout } from "./layout";
import { canvasTexture, noOutline } from "./materials";
import { useViewerApi } from "./store";
import { wirePoints } from "./wires";

/*
 * 신호 흐름 표시: 선마다 흐르는 쪽을 가리키는 화살표 둘 · 가운데 차례 번호 · 차례대로(① 전원 → ② 입력 → ③ 출력 → ④ GND) 달리는 빛 알갱이.
 * 역할은 src/track/sim/flow.ts 가 장면에서 읽는다. 흐름 카드(Wiring3DView)와 같은 색 · 같은 번호.
 */

export const ROLE_COLOR: Record<FlowRole, string> = { power: "#e03131", in: "#0ca678", out: "#1c7ed6", ground: "#495057" };

/** 한 차례 알갱이가 선을 지나는 시간(초) */
const PHASE = 1.5;
const DOTS = 3;

type Mark = { f: WireFlow; curve: THREE.CatmullRomCurve3; len: number };

function badgeTexture(n: number, color: string) {
  return canvasTexture(64, 64, (g, w, h) => {
    g.beginPath();
    g.arc(w / 2, h / 2, w / 2 - 3, 0, Math.PI * 2);
    g.fillStyle = "#ffffff";
    g.fill();
    g.beginPath();
    g.arc(w / 2, h / 2, w / 2 - 8, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
    g.fillStyle = "#ffffff";
    g.font = "bold 34px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(String(n), w / 2, h / 2 + 2);
  });
}

export function FlowMarks({ scene, L, flows }: { scene: Scene3D; L: Layout; flows: WireFlow[] }) {
  const api = useViewerApi();
  const marks = useMemo<Mark[]>(() => flows.map((f) => {
    const pts = wirePoints(scene.wires[f.wire], f.wire, L);
    const curve = new THREE.CatmullRomCurve3(f.forward ? pts : [...pts].reverse(), false, "catmullrom", 0.5);
    return { f, curve, len: curve.getLength() };
  }), [flows, scene, L]);
  const steps = useMemo(() => [...new Set(flows.map((f) => f.step))].sort((a, b) => a - b), [flows]);

  // 역할마다 재료 하나 (화살표 · 테두리 · 알갱이), 차례마다 번호표 하나
  const mats = useMemo(() => {
    const m = {} as Record<FlowRole, { arrow: THREE.MeshBasicMaterial; dot: THREE.MeshBasicMaterial }>;
    for (const r of Object.keys(ROLE_COLOR) as FlowRole[]) {
      m[r] = {
        arrow: noOutline(new THREE.MeshBasicMaterial({ color: ROLE_COLOR[r], transparent: true })),
        dot: noOutline(new THREE.MeshBasicMaterial({ color: ROLE_COLOR[r], transparent: true, depthTest: false })),
      };
    }
    return m;
  }, []);
  const rim = useMemo(() => noOutline(new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.BackSide, transparent: true })), []);
  const badges = useMemo(() => {
    const out = new Map<number, THREE.SpriteMaterial>();
    for (const f of flows) {
      if (out.has(f.step)) continue;
      out.set(f.step, new THREE.SpriteMaterial({ map: badgeTexture(f.step, ROLE_COLOR[f.role]), depthTest: false, transparent: true }));
    }
    return out;
  }, [flows]);
  useEffect(() => () => {
    for (const m of Object.values(mats)) { m.arrow.dispose(); m.dot.dispose(); }
    rim.dispose();
    for (const b of badges.values()) { b.map?.dispose(); b.dispose(); }
  }, [mats, rim, badges]);

  const cone = useMemo(() => new THREE.ConeGeometry(7.5, 17, 20), []);
  const ball = useMemo(() => new THREE.SphereGeometry(4.2, 12, 8), []);
  useEffect(() => () => { cone.dispose(); ball.dispose(); }, [cone, ball]);

  /** 화살표: 선의 1/3 · 2/3 자리, 흐르는 쪽을 본다 */
  const arrows = useMemo(() => marks.flatMap((m, mi) => (m.len < 110 ? [0.7] : [0.28, 0.74]).map((t) => {
    const at = m.curve.getPointAt(t);
    const dir = m.curve.getTangentAt(t).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    return { mi, at, q, role: m.f.role, step: m.f.step };
  })), [marks]);
  const badgeAt = useMemo(() => marks.map((m) => m.curve.getPointAt(0.5).add(new THREE.Vector3(0, 18, 0))), [marks]);

  const group = useRef<THREE.Group>(null);
  const dots = useRef<THREE.Group>(null);
  const clock = useRef(0);
  // 알갱이는 초당 30장쯤이면 충분하다 — 매 프레임 다시 그리지 않아 느린 기기(교실 크롬북)에서도 가볍게
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current !== null) window.clearTimeout(timer.current); }, []);
  useFrame((_, dt) => {
    const s = api.getState();
    const g = group.current, d = dots.current;
    if (!g || !d) return;
    const show = s.flow && s.step === null;
    g.visible = show;
    if (!show) {
      if (s.flowStep !== null) s.set({ flowStep: null });
      return;
    }
    // 차례대로: 한 차례에 PHASE 초씩, 마지막 차례 뒤 잠깐 쉬고 처음부터
    clock.current = (clock.current + Math.min(dt, 0.1)) % ((steps.length + 0.6) * PHASE);
    const phase = Math.floor(clock.current / PHASE);
    const now = phase < steps.length ? steps[phase] : null;
    const p = (clock.current % PHASE) / PHASE;
    if (s.flowStep !== now) s.set({ flowStep: now });
    const focus = s.flowFocus;
    // 화살표 · 번호표: 마우스를 올린 차례만
    for (const c of g.children) c.visible = focus === null || focus === c.userData.step;
    // 알갱이: 지금 차례의 선마다 DOTS 개가 흐르는 쪽으로
    let k = 0;
    marks.forEach((m) => {
      const active = now !== null && m.f.step === now && (focus === null || focus === now);
      for (let i = 0; i < DOTS; i++) {
        const dot = d.children[k++] as THREE.Mesh | undefined;
        if (!dot) continue;
        const t = p - i * 0.14;
        dot.visible = active && t >= 0 && t <= 1;
        if (dot.visible) m.curve.getPointAt(t, dot.position);
      }
    });
    if (timer.current === null) timer.current = window.setTimeout(() => { timer.current = null; api.getState().invalidate(); }, 33);
  });

  return (
    <>
      <group ref={group}>
        {arrows.map((a, i) => (
          <group key={`a${i}`} position={a.at} quaternion={a.q} userData={{ step: a.step }} renderOrder={4}>
            <mesh geometry={cone} material={mats[a.role].arrow} raycast={() => null} />
            <mesh geometry={cone} material={rim} scale={1.22} raycast={() => null} />
          </group>
        ))}
        {marks.map((m, i) => (
          <group key={`b${i}`} userData={{ step: m.f.step }}>
            <sprite position={badgeAt[i]} scale={[23, 23, 1]} material={badges.get(m.f.step)} renderOrder={7} raycast={() => null} />
          </group>
        ))}
      </group>
      <group ref={dots}>
        {marks.flatMap((m, mi) => Array.from({ length: DOTS }, (_, i) => (
          <mesh key={`${mi}-${i}`} geometry={ball} material={mats[m.f.role].dot} visible={false} renderOrder={6} raycast={() => null} />
        )))}
      </group>
    </>
  );
}
