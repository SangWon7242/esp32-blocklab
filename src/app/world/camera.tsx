import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useViewerApi } from "../track/wiring3d/store";
import type { CameraShot, WorldDef } from "./api";

/*
 * 월드 카메라 (원근). 바라보는 점 둘레를 돈다 — 게임의 3인칭 카메라처럼.
 *   끌기 = 둘레 돌기 · 휠 / 두 손가락 = 가까이 · 멀리 · WASD / 방향키 = 바라보는 점 옮기기 (걷기)
 *   R = 처음 시점 · V = 다음 시점 (월드마다 고정 시점 몇 개)
 * 물건을 끄는 동안(store.dragging)에는 돌지 않는다. 입력 칸에 글을 쓰는 동안에는 단축키를 받지 않는다.
 * 단축키는 window 의 capture 에서 받아, 밑에 깔린 화면(3D 배선 보기)이 같은 키에 반응하지 않게 막는다.
 * 시점은 가로로 넓은 화면에 맞춰 잡혀 있다. 화면이 좁으면(폰 세로) 조금 물러서고 화각도 넓혀서 장면의 가로가 들어오게 한다.
 * (물러서기만 하면 건물 뒤로 들어가 버리는 장면이 있어, 물러서는 것은 장면이 정한 만큼(WorldDef.pullBack, 보통 1.5배)만 하고 나머지는 화각으로 채운다.)
 */

/** 시점을 잡은 화면 비율(가로 ÷ 세로)의 아래쪽 끝. 이보다 좁으면 물러선다 */
const FIT_ASPECT = 1.3;
/** 좁은 화면에서 물러서는 배수(1~pull)와 화각을 넓히는 배수(tan 기준 1~1.8 — 화각 36도가 60도쯤까지) */
function fitOf(aspect: number, pull: number): { dist: number; wide: number } {
  const need = Math.max(1, FIT_ASPECT / Math.max(0.2, aspect));
  const dist = Math.min(need, Math.max(1, pull));
  return { dist, wide: THREE.MathUtils.clamp(need / dist, 1, 1.8) };
}

const EL_MIN = 0.07, EL_MAX = 1.42;
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

type Pose = { target: THREE.Vector3; az: number; el: number; dist: number };
function poseOf(shot: CameraShot): Pose {
  const target = new THREE.Vector3(...shot.look), d = new THREE.Vector3(...shot.pos).sub(target);
  const dist = d.length();
  return { target, dist, az: Math.atan2(d.x, d.z), el: Math.asin(THREE.MathUtils.clamp(d.y / dist, -1, 1)) };
}

export function CameraController({ def, active }: { def: WorldDef; active: boolean }) {
  const api = useViewerApi();
  const { gl, camera } = useThree();
  const st = useRef({ ...poseOf(def.shots[0]), goal: poseOf(def.shots[0]), shot: 0, keys: new Set<string>(), base: poseOf(def.shots[0]).dist, fit: 1, wide: 1, fov: 0, begun: false, view: "" });
  const size = useThree((t) => t.size);
  const activeRef = useRef(active);
  activeRef.current = active;
  const tmp = useMemo(() => ({ fwd: new THREE.Vector3(), right: new THREE.Vector3() }), []);

  useEffect(() => {
    const s = st.current, el = gl.domElement;
    const key="aiot.shot."+def.id;
    const remember=def.shots.some(shot=>shot.id==="product");
    const go = (i: number) => { s.shot = (i + def.shots.length) % def.shots.length; s.goal = poseOf(def.shots[s.shot]); s.goal.dist *= s.fit; s.base = s.goal.dist;
      if(remember)try{sessionStorage.setItem(key,def.shots[s.shot].id);}catch{/* private browser */}
    };
    if(remember)try{
      const saved=sessionStorage.getItem(key);
      const index=def.shots.findIndex(shot=>shot.id===saved);
      if(index>0){go(index);Object.assign(s,poseOf(def.shots[index]));}
    }catch{/* private browser */}
    const w = api.getState().world;
    if (w) w.cam = { reset: () => go(0), next: () => go(s.shot + 1), shot: () => def.shots[s.shot].name };

    const down = (e: KeyboardEvent) => {
      if (!activeRef.current || typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (def.game && k.startsWith("Arrow")) return;
      if (["w", "a", "s", "d", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(k)) s.keys.add(k);
      else if (k === "r" && !e.repeat) go(0);
      else if (k === "v" && !e.repeat) go(s.shot + 1);
      else if (k === "e" && !e.repeat) api.getState().world?.use?.();
      else if (k === "+" || k === "=") s.goal.dist = Math.max(s.base * 0.22, s.goal.dist / 1.2);
      else if (k === "-") s.goal.dist = Math.min(s.base * 2.2, s.goal.dist * 1.2);
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const up = (e: KeyboardEvent) => { s.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key); };
    const blur = () => s.keys.clear();
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    window.addEventListener("blur", blur);

    const wheel = (e: WheelEvent) => { e.preventDefault(); s.goal.dist = THREE.MathUtils.clamp(s.goal.dist * Math.exp(e.deltaY * 0.0012), s.base * 0.22, s.base * 2.2); };
    const ptrs = new Map<number, { x: number; y: number }>();
    let pinch = 0, orbiting = false;
    const pdown = (e: PointerEvent) => {
      if (api.getState().dragging) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      orbiting = true;
      pinch = 0;
    };
    const pmove = (e: PointerEvent) => {
      const p = ptrs.get(e.pointerId);
      if (!p || !orbiting) return;
      if (api.getState().dragging) { ptrs.clear(); orbiting = false; return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (ptrs.size >= 2) {
        const [a, b] = [...ptrs.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) s.goal.dist = THREE.MathUtils.clamp(s.goal.dist * (pinch / d), s.base * 0.22, s.base * 2.2);
        pinch = d;
        return;
      }
      if (e.pointerType === "mouse" && !(e.buttons & 3)) return;
      if (e.buttons & 2) {
        // 오른쪽 버튼: 바라보는 점을 옮긴다
        camera.getWorldDirection(tmp.fwd).setY(0).normalize();
        tmp.right.crossVectors(tmp.fwd, camera.up).normalize();
        const k = s.goal.dist * 0.0012;
        s.goal.target.addScaledVector(tmp.right, -dx * k).addScaledVector(tmp.fwd, dy * k);
        return;
      }
      s.goal.az -= dx * 0.0052;
      s.goal.el = THREE.MathUtils.clamp(s.goal.el + dy * 0.0042, EL_MIN, EL_MAX);
    };
    const pup = (e: PointerEvent) => { ptrs.delete(e.pointerId); pinch = 0; if (!ptrs.size) orbiting = false; };
    const menu = (e: MouseEvent) => e.preventDefault();
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("pointerdown", pdown);
    el.addEventListener("contextmenu", menu);
    window.addEventListener("pointermove", pmove);
    window.addEventListener("pointerup", pup);
    window.addEventListener("pointercancel", pup);
    return () => {
      const cur = api.getState().world;
      if (cur) cur.cam = null;
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
      window.removeEventListener("blur", blur);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("pointerdown", pdown);
      el.removeEventListener("contextmenu", menu);
      window.removeEventListener("pointermove", pmove);
      window.removeEventListener("pointerup", pup);
      window.removeEventListener("pointercancel", pup);
    };
  }, [api, camera, def, gl, tmp]);

  useFrame((_, raw) => {
    const s = st.current, dt = Math.min(raw, 0.05), g = s.goal;
    // 화면 비율이 바뀌면 (처음 · 창 크기 · 폰을 돌림) 물러서는 만큼을 다시 맞춘다. 처음에는 미끄러지지 않고 바로 그 자리에서 시작한다
    // 게임 월드: 왼쪽 위의 칸이 덮는 폭을 뺀 자리의 한가운데에 경기장이 오게 화면을 옆으로 민다 (누르는 자리도 함께 옮겨진다)
    const inset = (def.game || def.sidePanel) && size.width >= 1024 ? 372 : 0;
    const view = `${size.width}x${size.height}`;
    if (inset && s.view !== view && camera instanceof THREE.PerspectiveCamera) { s.view = view; camera.setViewOffset(size.width, size.height, -inset / 2, 0, size.width, size.height); }
    else if (!inset && s.view && camera instanceof THREE.PerspectiveCamera) { s.view = ""; camera.clearViewOffset(); }
    const fit = fitOf((size.width - inset) / Math.max(1, size.height), def.pullBack ?? 1.5);
    if (fit.dist !== s.fit) {
      const k = fit.dist / s.fit;
      g.dist *= k; s.base *= k;
      if (!s.begun) s.dist *= k;
      s.fit = fit.dist;
    }
    if (fit.wide !== s.wide && camera instanceof THREE.PerspectiveCamera) {
      // 처음 화각을 기억해 두고 거기서부터 넓힌다
      if (!s.fov) s.fov = camera.fov;
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(s.fov / 2)) * fit.wide));
      camera.updateProjectionMatrix();
      s.wide = fit.wide;
    }
    s.begun = true;
    // 걷기: 카메라가 보는 방향 기준으로 바라보는 점을 옮긴다
    const kx = (s.keys.has("d") || s.keys.has("ArrowRight") ? 1 : 0) - (s.keys.has("a") || s.keys.has("ArrowLeft") ? 1 : 0);
    const kz = (s.keys.has("w") || s.keys.has("ArrowUp") ? 1 : 0) - (s.keys.has("s") || s.keys.has("ArrowDown") ? 1 : 0);
    if (kx || kz) {
      tmp.fwd.set(-Math.sin(s.az), 0, -Math.cos(s.az));
      tmp.right.set(Math.cos(s.az), 0, -Math.sin(s.az));
      const v = Math.max(180, g.dist * 0.55) * dt;
      g.target.addScaledVector(tmp.right, kx * v).addScaledVector(tmp.fwd, kz * v);
    }
    if(def.id==="28-two-buzzers" && s.shot===0) g.target.x=Number(api.getState().world?.facts.rescueX??0);
    g.target.x = THREE.MathUtils.clamp(g.target.x, def.bounds.min[0], def.bounds.max[0]);
    g.target.z = THREE.MathUtils.clamp(g.target.z, def.bounds.min[1], def.bounds.max[1]);
    const k = 1 - Math.exp(-dt * 7);
    s.target.lerp(g.target, k);
    // 가까운 쪽으로 돈다
    let da = g.az - s.az;
    da = ((da + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    s.az += da * k;
    g.az = s.az + da * (1 - k);
    s.el += (g.el - s.el) * k;
    s.dist += (g.dist - s.dist) * k;
    const ce = Math.cos(s.el);
    camera.position.set(s.target.x + s.dist * ce * Math.sin(s.az), s.target.y + s.dist * Math.sin(s.el), s.target.z + s.dist * ce * Math.cos(s.az));
    camera.lookAt(s.target);
  });
  return null;
}
