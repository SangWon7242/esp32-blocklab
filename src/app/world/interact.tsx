import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { useWorldApi } from "./api";

/*
 * 만질 수 있는 물건. 모든 월드가 이것 하나를 쓴다 — 포인터 처리 · 안내 글 · E 키 · 실제 보드 잠금은 여기에만 있다.
 *   올리면   아래 가운데에 안내 글(world.hint)이 적히고, 고리(ring)가 뜬다
 *   누르기   onUse — 눌렀다 떼거나 E 키 (world.use)
 *   쥐기     onHold(true) … onHold(false) — 누르고 있는 동안 (버튼)
 *   끌기     onDrag — 누르는 순간 한 번, 그 뒤 움직일 때마다. 끄는 면은 바닥(y = 0)이고 plane 으로 바꿀 수 있다
 *   virtual  가상 센서를 바꾸는 물건. 실제 보드가 값을 정하는 동안에는 잠긴다 (안내 글만 realHint 로 바뀐다)
 *   beacon   만질 수 있다고 알려 주는 표지가 위에 떠서 돈다
 *
 * 쥐거나 끄는 물건(onHold · onDrag)을 누르고 있는 동안에는 store.dragging 을 켜서 카메라가 같이 돌지 않는다.
 * 쥐기는 반드시 끝난다: 손을 뗐다 · 브라우저가 터치를 거뒀다(pointercancel) · 창이 뒤로 갔다(blur) · 잡은 것을 놓쳤다
 *   (lostpointercapture) · 쥔 채로 잠겼다 / 만질 수 없게 됐다 — 어느 쪽이든 onHold(false) 를 부르고 카메라를 풀어 준다.
 *   (R3F 는 pointercancel 을 물건에 알려 주지 않아서 창과 캔버스에서 직접 듣는다.) 한 물건은 한 번에 한 손가락만 받는다.
 * 누르기만 하는 물건은 카메라를 막지 않는다 — 그 위에서 끌어 카메라를 돌렸다면 누른 것으로 치지 않는다.
 * 고리 · 표지 말고 그 장면만의 표시가 필요하면 자식으로 넣고 useTouch() 로 지금 상태를 읽는다.
 */

type V3 = [number, number, number];

/** 끄는 동안 알려 주는 것 */
export type DragInfo = {
  /** 손가락이 가리키는 끄는 면 위의 점 (월드 좌표) */
  hit: THREE.Vector3;
  /** 물건이 가야 할 자리: hit 에서 「잡은 자리와 물건 자리의 차이」를 뺀 점 — 이것을 쓰면 잡는 순간 물건이 튀지 않는다 */
  to: THREE.Vector3;
  /** 손가락이 가리키는 빛줄 (잠깐 빌려 주는 값 — 쥐고 있지 않는다) */
  ray: THREE.Ray;
  /** 지난번 알린 뒤로 화면에서 움직인 만큼 (픽셀) */
  dx: number;
  dy: number;
};

/** 지금 상태 (매 화면 고친다). 그 장면만의 표시가 읽는다 */
export type TouchState = {
  /** 올려 두었다 · 누르고 있다 (쥐거나 끄는 물건만) · 끌었다 */
  over: boolean;
  down: boolean;
  moved: boolean;
  /** 한 번이라도 만졌다 */
  touched: boolean;
  /** 실제 보드가 값을 정하는 중이라 잠겼다 · 지금 만질 수 있다 (active) */
  locked: boolean;
  usable: boolean;
  /** 올렸거나 쥐고 있으면 1 로, 아니면 0 으로 부드럽게 */
  glow: number;
  /** 흐른 초 */
  t: number;
};

type Props = {
  /** 안내 글 (상태에 따라 달라지면 함수로 — 올려 둔 동안 매 화면 묻는다) */
  hint: string | (() => string);
  /** 실제 보드 모드에서 대신 적을 안내 (virtual 일 때) */
  realHint?: string;
  virtual?: boolean;
  /** 지금 만질 수 있는지 (false 면 고리도 안내도 없다) */
  active?: () => boolean;
  onUse?: () => void;
  /** 누르고 있는 동안 true, 떼면 false */
  onHold?: (down: boolean) => void;
  onDrag?: (d: DragInfo) => void;
  /** 끄는 면 (월드 좌표). 없으면 바닥 */
  plane?: THREE.Plane;
  /** 쓰고 나면 안내를 거둔다 (다시 올려야 또 쓸 수 있다) — 누르면 자리를 뜨는 물건 */
  leaveOnUse?: boolean;
  /** 올렸을 때 뜨는 바닥 고리의 반지름 (없으면 고리 없음) · 자리 · 색 */
  ring?: number;
  ringAt?: V3;
  ringColor?: string;
  /** 표지를 띄울지 (함수면 매 화면 묻는다). 잠겼거나 · 만질 수 없거나 · 쥐고 있는 동안에는 숨는다 */
  beacon?: boolean | ((t: TouchState) => boolean);
  /** 표지 높이 (고리 자리에서) · 위아래로 흔들리는 폭 */
  beaconY?: number;
  beaconBob?: number;
  /** 표지 모양 (없으면 노란 뿔) */
  mark?: ReactNode;
  children: ReactNode;
};

const LOCKED = "지금은 실제 보드가 값을 정해요. 진짜 부품으로 직접 해 봐요.";
const FLOOR = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const RING_AT: V3 = [0, 2.4, 0];
/** 이만큼(픽셀)도 안 움직였으면 끌기가 아니라 누르기다 */
const SLOP = 6;
/** 올리지 않고 적은 안내 글이 남아 있는 초 */
const HINT_SEC = 2.5;
const MARK = new THREE.MeshBasicMaterial({ color: "#ffcf4a", toneMapped: false });
const noRay = () => null;

const TouchContext = createContext<RefObject<TouchState> | null>(null);

/** Interactable 안에 넣은 표시가 지금 상태를 읽는다 (useFrame 안에서 .current 를 본다) */
export function useTouch(): RefObject<TouchState> {
  const t = useContext(TouchContext);
  if (!t) throw new Error("useTouch 는 Interactable 안에서만 쓴다");
  return t;
}

export function Interactable(props: Props) {
  const { ring, ringAt = RING_AT, ringColor = "#ffffff", beacon = false, beaconY = 190, beaconBob = 6, mark, children } = props;
  const api = useWorldApi();
  const gl = useThree((t) => t.gl);
  const root = useRef<THREE.Group>(null);
  // 최신 손잡이를 쥐고 있는다 (다시 그려도 이벤트가 옛 함수를 부르지 않게)
  const live = useRef(props);
  live.current = props;
  const touch = useRef<TouchState>({ over: false, down: false, moved: false, touched: false, locked: false, usable: true, glow: 0, t: 0 });
  const st = useRef({
    shown: null as string | null, until: 0, x: 0, y: 0, x0: 0, y0: 0, hit: new THREE.Vector3(), grab: new THREE.Vector3(), tmp: new THREE.Vector3(),
    /** 쥐고 있는 손가락 · 그것을 잡아 둔 것 */
    pid: -1, target: null as { releasePointerCapture?: (id: number) => void } | null,
  });

  const h = useMemo(() => {
    const t = touch.current, s = st.current;
    /** 실제 보드가 값을 정하는 중이라 손으로 바꿀 수 없다 */
    const locked = () => live.current.virtual === true && api.getState().world?.real === true;
    const usable = () => live.current.active?.() !== false;
    const text = () => { const p = live.current; return locked() ? p.realHint ?? LOCKED : typeof p.hint === "function" ? p.hint() : p.hint; };
    const cursor = () => {
      const p = live.current;
      gl.domElement.style.cursor = !t.over && !t.down ? "" : locked() ? "not-allowed" : p.onDrag ? (t.down ? "grabbing" : "grab") : p.onUse || p.onHold ? "pointer" : "";
    };
    /** 안내 글을 지운다 (내가 적은 글일 때만) */
    const hush = () => {
      const w = api.getState().world;
      if (w && s.shown !== null && w.hint === s.shown) { w.hint = null; w.use = null; }
      s.shown = null;
    };
    const use = () => {
      const p = live.current;
      if (locked()) return;
      t.touched = true;
      if (p.leaveOnUse) { t.over = false; hush(); cursor(); }
      p.onUse?.();
    };
    /** 안내 글과 E 키가 할 일을 적는다 */
    const say = () => {
      const w = api.getState().world;
      if (!w) return;
      const now = text();
      if (w.hint !== now) w.hint = now;
      s.shown = now;
      w.use = !locked() && live.current.onUse ? use : null;
    };
    const drag = (e: ThreeEvent<PointerEvent>, dx: number, dy: number) => {
      s.x = e.clientX; s.y = e.clientY;
      if (e.ray.intersectPlane(live.current.plane ?? FLOOR, s.tmp)) s.hit.copy(s.tmp);
      live.current.onDrag?.({ hit: s.hit.clone(), to: s.hit.clone().sub(s.grab), ray: e.ray, dx, dy });
    };
    /** 쥐기를 끝낸다 (여러 길로 불려도 한 번만 한다). cancelled 면 누른 것으로 치지 않는다 */
    const release = (cancelled: boolean) => {
      if (!t.down) return;
      t.down = false;
      listen(false);
      const { target, pid } = s;
      s.target = null; s.pid = -1;
      try { target?.releasePointerCapture?.(pid); } catch { /* 이미 놓인 손가락이다 */ }
      api.getState().set({ dragging: false });
      live.current.onHold?.(false);
      if (!t.moved && !cancelled) use();
      if (!t.over) hush();
      cursor();
    };
    const mine = (e: PointerEvent) => e.pointerId === s.pid;
    const onUp = (e: PointerEvent) => { if (mine(e)) release(false); };
    const onCancel = (e: PointerEvent) => { if (mine(e)) release(true); };
    const onBlur = () => release(true);
    // 물건 밖에서 떼거나 브라우저가 터치를 거둬도 끝을 안다 (R3F 의 onPointerUp 이 먼저 오면 여기는 할 일이 없다)
    const listen = (on: boolean) => {
      const f = on ? "addEventListener" : "removeEventListener";
      window[f]("pointerup", onUp as EventListener);
      window[f]("pointercancel", onCancel as EventListener);
      window[f]("blur", onBlur);
      gl.domElement[f]("lostpointercapture", onCancel as EventListener);
    };
    return {
      locked, usable, say, hush, cursor, release,
      events: {
        onPointerOver: (e: ThreeEvent<PointerEvent>) => {
          if (!usable() || api.getState().dragging) return;
          e.stopPropagation();
          t.over = true;
          say();
          cursor();
        },
        onPointerOut: () => {
          t.over = false;
          if (t.down) return;
          hush();
          cursor();
        },
        onPointerDown: (e: ThreeEvent<PointerEvent>) => {
          if (e.button !== 0 || !usable()) return;
          e.stopPropagation();
          // 이미 다른 손가락이 쥐고 있다
          if (t.down) return;
          const p = live.current;
          // 잠겼으면 왜 안 움직이는지만 알린다 (터치 화면에서는 올리지 않고 바로 누르므로 잠깐 적었다 지운다)
          if (locked()) { say(); s.until = t.t + HINT_SEC; return; }
          // 누르기만 하는 물건은 onClick 에서 가린다 (카메라는 그대로 돌 수 있다)
          if (!p.onDrag && !p.onHold) return;
          say();
          t.down = true; t.moved = false; t.touched = true;
          s.x = s.x0 = e.clientX; s.y = s.y0 = e.clientY;
          // 잡은 자리와 물건 자리의 차이 (끄는 면을 따라서만)
          const plane = p.plane ?? FLOOR, origin = root.current ? root.current.getWorldPosition(s.tmp).clone() : new THREE.Vector3();
          if (e.ray.intersectPlane(plane, s.hit)) { s.grab.copy(s.hit).sub(origin); s.grab.addScaledVector(plane.normal, -s.grab.dot(plane.normal)); }
          else { s.hit.copy(origin); s.grab.set(0, 0, 0); }
          s.pid = e.pointerId;
          s.target = e.target as { setPointerCapture?: (id: number) => void; releasePointerCapture?: (id: number) => void };
          (e.target as Element).setPointerCapture?.(e.pointerId);
          listen(true);
          api.getState().set({ dragging: true });
          cursor();
          p.onHold?.(true);
          // 누르기도 받는 물건은 움직이기 전까지 끌기인지 알 수 없다
          if (p.onDrag && !p.onUse) drag(e, 0, 0);
        },
        onPointerMove: (e: ThreeEvent<PointerEvent>) => {
          if (!t.down || e.pointerId !== s.pid) return;
          e.stopPropagation();
          // 창 밖에서 단추를 뗐다 (뗀 것을 듣지 못했다) · 쥔 채로 잠겼다: 여기서 끝낸다
          if (!(e.buttons & 1) || locked() || !usable()) { release(true); return; }
          const p = live.current;
          if (!p.onDrag) return;
          // 살짝 떨린 것은 누르기로 본다
          if (p.onUse && !t.moved && Math.hypot(e.clientX - s.x0, e.clientY - s.y0) < SLOP) return;
          t.moved = true;
          drag(e, e.clientX - s.x, e.clientY - s.y);
        },
        onPointerUp: (e: ThreeEvent<PointerEvent>) => { if (e.pointerId === s.pid) release(false); },
        onClick: (e: ThreeEvent<MouseEvent>) => {
          if (!usable()) return;
          e.stopPropagation();
          const p = live.current;
          // 쥐거나 끄는 물건은 뗄 때 이미 가렸다. 카메라를 돌리느라 끈 것은 누르기가 아니다
          if (!p.onDrag && !p.onHold && e.delta < SLOP) use();
        },
      },
    };
  }, [api, gl]);

  // 화면에서 내릴 때 안내 · 끌기 상태를 남기지 않는다 (끄는 도중에 장면이 내려가도 카메라가 묶이지 않게)
  useEffect(() => () => {
    const t = touch.current;
    const held = t.over || t.down;
    t.over = false;
    h.release(true);
    if (held) gl.domElement.style.cursor = "";
    h.hush();
  }, [api, gl, h]);

  useFrame((_, raw) => {
    const t = touch.current, dt = Math.min(raw, 0.05);
    t.t += dt;
    t.usable = h.usable();
    t.locked = h.locked();
    // 쥔 채로 잠겼다 (실제 보드 모드로 바꿨다) · 만질 수 없게 됐다: 놓는다
    if (t.down && (t.locked || !t.usable)) h.release(true);
    // 올려 둔 채로 만질 수 없게 되었다 (물건이 떠났다)
    if (!t.usable && t.over && !t.down) { t.over = false; h.hush(); h.cursor(); }
    // 안내 글은 상태를 따라 바뀐다 (불이 붙으면 「끄기」 로, 실제 보드 모드로 바꾸면 잠김 안내로)
    if (t.over || t.down) h.say();
    else if (st.current.shown !== null && t.t > st.current.until) h.hush();
    t.glow += ((t.usable && (t.over || t.down) ? 1 : 0) - t.glow) * Math.min(1, dt * 12);
  });

  return (
    <group ref={root}>
      <TouchContext.Provider value={touch}>
        <group {...h.events}>{children}</group>
      </TouchContext.Provider>
      {ring !== undefined && <HoverRing touch={touch} r={ring} at={ringAt} color={ringColor} />}
      {beacon !== false && <Beacon touch={touch} on={beacon} at={[ringAt[0], ringAt[1] + beaconY, ringAt[2]]} bob={beaconBob}>{mark}</Beacon>}
    </group>
  );
}

/** 올렸을 때 바닥에 뜨는 고리 */
function HoverRing({ touch, r, at, color }: { touch: RefObject<TouchState>; r: number; at: V3; color: string }) {
  const ref = useRef<THREE.Mesh>(null);
  const m = useMemo(() => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }), [color]);
  useEffect(() => () => m.dispose(), [m]);
  useFrame(() => {
    const t = touch.current, o = ref.current;
    if (!o) return;
    o.visible = t.glow > 0.02;
    m.opacity = t.glow * 0.9;
    const k = 1 + (1 - t.glow) * 0.2 + Math.sin(t.t * 4) * 0.02;
    o.scale.set(k, k, 1);
  });
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} position={at} material={m} visible={false} raycast={noRay} renderOrder={4}>
      <ringGeometry args={[r * 0.86, r, 40]} />
    </mesh>
  );
}

/** 만질 수 있다고 알려 주는 표지: 위에 떠서 천천히 돈다 */
function Beacon({ touch, on, at, bob, children }: { touch: RefObject<TouchState>; on: boolean | ((t: TouchState) => boolean); at: V3; bob: number; children?: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, raw) => {
    const t = touch.current, o = ref.current;
    if (!o) return;
    const dt = Math.min(raw, 0.05);
    const want = t.usable && !t.locked && !t.down && (typeof on === "function" ? on(t) : on);
    const k = o.scale.x + ((want ? 1 : 0) - o.scale.x) * Math.min(1, dt * 8);
    o.scale.setScalar(k);
    o.visible = k > 0.03;
    o.position.y = at[1] + Math.sin(t.t * 2.6) * bob;
    o.rotation.y += dt * 1.6;
  });
  return (
    <group ref={ref} position={at} scale={0} visible={false}>
      {children ?? <mesh rotation={[Math.PI, 0, 0]} material={MARK} raycast={noRay}><coneGeometry args={[10, 20, 4]} /></mesh>}
    </group>
  );
}
