import { M, surface } from "./realism/textures";
import { Blob } from "./realism/look";
import { servoTravel } from "./realism/mechanics";
import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { ArmsFigure } from "../figures";
import { Ball, Box, Cyl, Part, useDrag } from "../kit";
import { canvasTexture, glowTexture, noOutline, toon, toonOwn } from "../materials";
import { useViewerApi, type ViewerState } from "../store";
import { ease, rgbOf, servoAngle, simOut } from "./common";
import { Plant, Sign } from "./pieces";
import { AiLaptop, drawBar, type V3 } from "./ailab";

/*
 * 피지컬 AI 현장 모형 (54 · 55 · 56장). 노트북 웹캠(AI 눈)이 본 것을 보드에 보내고, 보드가 움직이는 것을 작게 보여 준다.
 *   54 손 들기 투표 교실: 사람의 팔을 누르면 든다 · 내린다(on_body) → 투표판이 숫자 화면(TM1637)과 같은 「찬성:반대」 를 보인다
 *   55 따라 하는 로봇 팔: 사람을 위아래로 끌면 손 높이가 바뀐다(on_hand) → 책상 위 로봇 팔이 서보(4번) 각도대로 움직인다
 *   56 쓰레기 분류기: 물건(캔 · 종이 · 플라스틱)을 누르면 웹캠 아래로(on_card) → 갈림길 판이 서보 각도로 돌고, 등이 RGB 색으로 빛난다
 * 입력은 sim.inputs.body · sim.inputs.aiCard (51~53장과 같은 약속).
 */

export const VOTE_ROOM = { w: 280, d: 230 };
export const MIRROR_ROOM = { w: 270, d: 230 };
export const SORTER_ROOM = { w: 280, d: 230 };

const bodyOf = (s: ViewerState) => s.sim?.inputs.body ?? { head: 70, left: 30, right: 30 };

/** 노트북을 올려 둔 작은 탁자 */
function Table({ at, top = 46, w = 86, d = 56 }: { at: V3; top?: number; w?: number; d?: number }) {
  return (
    <group position={at}>
      <Box size={[w, 4, d]} at={[0, top - 2, 0]} mat={surface("desk",{bump:.2})} />
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => <Box key={`${a}${b}`} size={[4, top - 4, 4]} at={[a * (w / 2 - 5), (top - 4) / 2, b * (d / 2 - 5)]} mat={toon("#b48a5f")} />)}
    </group>
  );
}

/** 시뮬레이션 출력으로 다시 그리는 세운 화면 (앞이 +z). signature 가 바뀔 때만 다시 그린다 */
function LiveScreen({ w, h, at, rotY = 0, signature, paint }: { w: number; h: number; at: V3; rotY?: number; signature: (st: ViewerState) => string; paint: (g: CanvasRenderingContext2D, cw: number, ch: number, st: ViewerState) => void }) {
  const api = useViewerApi();
  const tex = useMemo(() => canvasTexture(320, (320 * h) / w, () => undefined), [w, h]);
  const mat = useMemo(() => noOutline(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })), [tex]);
  useEffect(() => () => { tex.dispose(); mat.dispose(); }, [tex, mat]);
  const shown = useRef<string | null>(null);
  useFrame(() => {
    const st = api.getState();
    const sig = signature(st);
    if (sig === shown.current) return;
    shown.current = sig;
    const cv = tex.image as HTMLCanvasElement;
    const g = cv.getContext("2d");
    if (!g) return;
    paint(g, cv.width, cv.height, st);
    tex.needsUpdate = true;
    st.invalidate();
  });
  return <mesh position={at} rotation={[0, rotY, 0]} material={mat} raycast={() => null}><planeGeometry args={[w, h]} /></mesh>;
}

/* ───────────── 54장 손 들기 투표 교실 ───────────── */

/** 숫자 화면(TM1637)에 보이는 네 칸 → 찬성 · 반대 */
const tmOf = (st: ViewerState) => simOut(st)?.tm ?? null;

function VoteBoard({ at }: { at: V3 }) {
  return (
    <group position={at}>
      <Box size={[6, 70, 6]} at={[0, 35, -2]} mat={toon("#495057")} />
      <Box size={[96, 60, 6]} at={[0, 92, 0]} mat={toon("#1c5fc9")} />
      <LiveScreen
        w={84}
        h={48}
        at={[0, 92, 3.2]}
        signature={(st) => tmOf(st) ?? "-"}
        paint={(g, cw, ch, st) => {
          const tm = tmOf(st);
          g.fillStyle = "#15181c";
          g.fillRect(0, 0, cw, ch);
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillStyle = tm ? "#ff6b6b" : "#3a3f46";
          g.font = "bold 92px monospace";
          g.fillText(tm ?? "88:88", cw / 2, ch * 0.44);
          g.fillStyle = "#adb5bd";
          g.font = "bold 26px sans-serif";
          g.fillText("찬성", cw * 0.28, ch * 0.86);
          g.fillText("반대", cw * 0.72, ch * 0.86);
        }}
      />
    </group>
  );
}

export function VoteRoom() {
  const api = useViewerApi();
  const toggle = (side: "left" | "right") => {
    const st = api.getState();
    if (!st.sim) return;
    const b = st.sim.inputs.body;
    st.sim.inputs.body = { ...b, [side]: b[side] > b.head ? 30 : 90 };
    st.invalidate();
  };
  return (
    <group>
      <Box size={[VOTE_ROOM.w, 4, VOTE_ROOM.d]} at={[0, 2, 0]} mat={toon("#d9cbb3")} />
      <Box size={[VOTE_ROOM.w, 90, 4]} at={[0, 49, -VOTE_ROOM.d / 2 + 2]} mat={toon("#eef1f4")} />
      <Part id="site-board" label="투표판 (숫자 화면)" text="보드의 숫자 화면(TM1637)과 같은 「찬성:반대」 를 보여요. 실행을 누르고 사람의 팔을 눌러 손을 들었다 내려 보세요." card={false} lift={false}>
        <VoteBoard at={[90, 4, -60]} />
      </Part>
      <Table at={[-70, 4, -10]} />
      <Part id="site-laptop" label="노트북 · AI 눈" text="웹캠으로 사람의 머리와 두 손을 찾아, 높이 세 숫자를 보드에 on_body 로 보내요." card={false} lift={false}>
        <AiLaptop
          at={[-70, 50, -16]}
          s={0.27}
          signature={(st) => `${JSON.stringify(bodyOf(st))}|${tmOf(st)}`}
          paint={(g, _w, _h, st) => {
            const b = bodyOf(st);
            drawBar(g, 20, 66, "머리", b.head, "#9775fa");
            drawBar(g, 20, 104, "왼손", b.left, "#4dabf7");
            drawBar(g, 20, 142, "오른손", b.right, "#ff922b");
            g.fillStyle = "#ffffff";
            g.font = "bold 22px sans-serif";
            g.textAlign = "left";
            g.fillText(simOut(st) ? `on_body(${b.head}, ${b.left}, ${b.right})` : "실행을 누르면 표를 세요", 20, 214);
          }}
        />
      </Part>
      <Part id="site-person" label="투표하는 사람" text="팔을 누르면 들었다 내렸다 해요. 오른손은 찬성, 왼손은 반대. 든 채로는 한 표만 세요." card={false} lift={false}>
        <group position={[-30, 4, 80]} rotation={[0, Math.PI, 0]}>
          <ArmsFigure heights={() => bodyOf(api.getState())} onArm={toggle} shirt="#2f9e44" />
        </group>
      </Part>
      <Plant at={[118, 4, 92]} s={1.1} />
    </group>
  );
}

/* ───────────── 55장 따라 하는 로봇 팔 ───────────── */

/** 책상 위 작은 로봇 팔: 받침 위 서보(어깨)가 팔을 돌린다. 0도 = 팔 내림, 180도 = 머리 위로 */
function RobotArm({ at }: { at: V3 }) {
  const api = useViewerApi();
  const arm = useRef<THREE.Group>(null);
  const shown = useRef(0);
  useFrame((_, dt) => {
    const st = api.getState();
    const goal = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(servoAngle(st, 0), 0, 180));
    const next = servoTravel(shown.current,goal,dt);
    const moving = Math.abs(next - shown.current) > 1e-4;
    shown.current = next;
    arm.current?.rotation.set(0, 0, next);
    if (moving || st.running) st.invalidate();
  });
  const body = toon("#f08c00"), dark = toon("#343a40");
  return (
    <group position={at}>
      <Box size={[44, 8, 40]} at={[0, 4, 0]} mat={dark} />
      {[-1,1].flatMap(x=>[-1,1].map(z=><Cyl key={x+":"+z} r={2.2} h={1.5} at={[16*x,8.5,14*z]} mat={M.chrome()} seg={6}/>))}
      <Box size={[14, 54, 14]} at={[0, 35, 0]} mat={M.chrome()} />
      {/* 어깨 서보 (파란 SG90) */}
      <Box size={[22, 24, 14]} at={[0, 66, 4]} mat={toon("#1c7ed6")} />
      <Cyl r={4} h={6} at={[0, 70, 13]} rot={[Math.PI / 2, 0, 0]} mat={toon("#f8f9fa")} />
      <group position={[0, 70, 16]} ref={arm}>
        <Box size={[10, 44, 6]} at={[0, -20, 0]} mat={body} />
        <Cyl r={7} h={9} at={[0,0,0]} rot={[Math.PI/2,0,0]} mat={body}/>
        <Cyl r={3.5} h={3} at={[0,0,5]} rot={[Math.PI/2,0,0]} mat={M.chrome()} seg={6}/>
        {[11,19,27,35].map(y=><Cyl key={y} r={1.9} h={1} at={[0,-y,3.1]} rot={[Math.PI/2,0,0]} mat={M.iron()}/>)}
        {[-1,1].map(k=><Box key={k} size={[3,9,6]} at={[k*6,-51,0]} mat={M.chrome()}/>)}
        <Box size={[16, 8, 8]} at={[0, -44, 0]} mat={dark} />
      </group>
    </group>
  );
}

export function MirrorRoom() {
  const api = useViewerApi();
  const start = useRef<{ y: number; v: number } | null>(null);
  const drag = useDrag((e: ThreeEvent<PointerEvent>) => {
    const st = api.getState();
    if (!st.sim) return;
    const b = st.sim.inputs.body;
    if (!start.current) start.current = { y: e.nativeEvent.clientY, v: b.right };
    const v = Math.round(THREE.MathUtils.clamp(start.current.v + (start.current.y - e.nativeEvent.clientY) / 2, 0, 100));
    st.sim.inputs.body = { ...b, left: Math.min(b.left, 20), right: v };
  }, () => { start.current = null; });
  return (
    <group>
      <Box size={[MIRROR_ROOM.w, 4, MIRROR_ROOM.d]} at={[0, 2, 0]} mat={surface("floorboards",{repeat:[2,2]})} />
      <Table at={[70, 4, -40]} w={110} d={70} />
      <Part id="site-arm" label="로봇 팔 (서보)" text="보드의 서보(4번)와 같은 각도로 팔을 돌려요. 0도면 팔을 내리고, 180도면 위로 들어요." card={false} lift={false}>
        <RobotArm at={[86, 50, -44]} />
      </Part>
      <Table at={[-80, 4, -30]} />
      <Part id="site-laptop" label="노트북 · AI 눈" text="웹캠으로 손 높이를 재서 보드에 on_hand 로 보내요." card={false} lift={false}>
        <AiLaptop
          at={[-80, 50, -36]}
          s={0.27}
          signature={(st) => `${bodyOf(st).right}|${bodyOf(st).left}|${Math.round(servoAngle(st, -1))}`}
          paint={(g, _w, _h, st) => {
            const b = bodyOf(st);
            drawBar(g, 20, 70, "손 높이", Math.max(b.left, b.right), "#ff922b");
            g.fillStyle = "#adb5bd";
            g.font = "20px sans-serif";
            g.textAlign = "left";
            g.fillText("로봇 팔 각도", 20, 140);
            g.fillStyle = "#ffffff";
            g.font = "bold 40px sans-serif";
            const a = servoAngle(st, -1);
            g.fillText(simOut(st) && a >= 0 ? `${Math.round(a)}도` : "실행을 눌러요", 20, 192);
          }}
        />
      </Part>
      <Part id="site-person" label="따라 하게 할 사람" text="사람을 위아래로 끌면 손 높이가 바뀌어요. 위로 끌수록 로봇 팔도 위로 들려요." card={false} lift={false}>
        <group position={[-20, 4, 72]} rotation={[0, Math.PI, 0]} {...drag}>
          <ArmsFigure heights={() => bodyOf(api.getState())} shirt="#1c7ed6" />
          <mesh position={[0, 60, 0]} visible={false}><cylinderGeometry args={[28, 28, 130, 12]} /></mesh>
        </group>
      </Part>
      <Plant at={[120, 4, 90]} s={1.1} />
    </group>
  );
}

/* ───────────── 56장 쓰레기 분류기 ───────────── */

/** AI 에게 가르치는 물건 (on_card 로 넘어가는 이름) */
const OBJECTS = [
  { id: "can", name: "캔", color: "#e03131" },
  { id: "paper", name: "종이", color: "#1c7ed6" },
  { id: "plastic", name: "플라스틱", color: "#2f9e44" },
] as const;
const objectName = (id: string) => OBJECTS.find((o) => o.id === id)?.name ?? "물건 없음";

/** 웹캠 아래 자리 (장면 좌표) */
const HOLD: V3 = [-60, 64, 12];
const SHELF_X = [-110, -88, -66];
const SHELF: V3 = [0, 50, 52];

function TrashObject({ id }: { id: (typeof OBJECTS)[number]["id"] }) {
  if (id === "can") {
    return (
      <group>
        <Cyl r={6} h={20} at={[0, 10, 0]} mat={toon("#e03131")} />
        <Cyl r={5.4} h={1.5} at={[0, 20.6, 0]} mat={toon("#ced4da")} />
      </group>
    );
  }
  if (id === "paper") return <Ball r={8} at={[0, 8, 0]} mat={toon("#f1f3f5")} scale={[1, 0.85, 1.1]} />;
  return (
    <group>
      <Cyl r={6} h={22} at={[0, 11, 0]} mat={toonOwn({ color: "#74c0fc", transparent: true, opacity: 0.75 })} />
      <Cyl r={3.4} r2={2.6} h={4} at={[0, 24, 0]} mat={toon("#74c0fc")} />
      <Cyl r={2.8} h={3} at={[0, 27, 0]} mat={toon("#2f9e44")} />
    </group>
  );
}

function Objects() {
  const api = useViewerApi();
  const refs = useRef<(THREE.Group | null)[]>([]);
  const pick = (id: string) => (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const s = api.getState();
    if (!s.sim) return;
    s.sim.inputs.aiCard = s.sim.inputs.aiCard === id ? "none" : id;
    s.invalidate();
  };
  useFrame((_, dt) => {
    const s = api.getState();
    const held = s.sim?.inputs.aiCard ?? "none";
    let moving = false;
    OBJECTS.forEach((o, i) => {
      const g = refs.current[i];
      if (!g) return;
      const goal: V3 = o.id === held ? HOLD : [SHELF_X[i], SHELF[1], SHELF[2]];
      const p = g.position;
      const next = [ease(p.x, goal[0], dt), ease(p.y, goal[1], dt), ease(p.z, goal[2], dt)];
      if (Math.abs(next[0] - p.x) + Math.abs(next[1] - p.y) + Math.abs(next[2] - p.z) > 0.01) moving = true;
      p.set(next[0], next[1], next[2]);
    });
    if (moving) s.invalidate();
  });
  return (
    <group>
      {OBJECTS.map((o, i) => (
        <group key={o.id} ref={(g) => { refs.current[i] = g; }} position={[SHELF_X[i], SHELF[1], SHELF[2]]} onPointerDown={pick(o.id)}>
          <TrashObject id={o.id} />
          <mesh position={[0, 12, 0]} visible={false}><boxGeometry args={[20, 28, 20]} /></mesh>
        </group>
      ))}
    </group>
  );
}

/** 갈림길: 깔때기 아래 판이 서보 각도로 돈다. 0도 · 90도 · 180도 쪽에 통이 하나씩 */
const GATE: V3 = [70, 4, -10];
const BIN_R = 62;
const binAt = (deg: number): V3 => {
  const a = THREE.MathUtils.degToRad(deg);
  return [-Math.cos(a) * BIN_R, 0, Math.sin(a) * BIN_R];
};

// 조명이 켜지고 판이 통 쪽으로 돌아간 다음 한 개를 흘려보낸다.
// 실제 장치가 낙하를 측정한 값이 아니라 분류 결과를 보여 주는 모형이다.
function SortedSample() {
  const api = useViewerApi();
  const sample = useRef<THREE.Group>(null);
  const last = useRef({ index: -1, elapsed: 0 });
  useFrame((_, dt) => {
    const g = sample.current;
    if (!g) return;
    const s = api.getState();
    const a = servoAngle(s, -1);
    const [r, green, b] = rgbOf(s);
    const index = !s.world || !s.running ? -1 : a === 0 && r ? 0 : a === 90 && b ? 1 : a === 180 && green ? 2 : -1;
    if (index !== last.current.index) {
      last.current = { index, elapsed: 0 };
      g.children.forEach((child, k) => { child.visible = k === index; });
    }
    const t = last.current.elapsed += Math.min(dt, 0.05);
    g.visible = index >= 0 && t < 1.65;
    if (!g.visible) return;
    const slide = THREE.MathUtils.smoothstep(t, 0.66, 1.38);
    const [x, , z] = binAt(a);
    const y = 46 + 72 * (1 - Math.min(1, t / 0.66) ** 2) - 40 * THREE.MathUtils.smoothstep(t, 1.38, 1.65);
    g.position.set(x * slide, y, z * slide);
  });
  return <group ref={sample} visible={false}>{OBJECTS.map(o => <group key={o.id}><TrashObject id={o.id} /></group>)}</group>;
}

function Gate() {
  const api = useViewerApi();
  const paddle = useRef<THREE.Group>(null);
  const shown = useRef(Math.PI / 2);
  useFrame((_, dt) => {
    const st = api.getState();
    const goal = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(servoAngle(st, 90), 0, 180));
    const next = servoTravel(shown.current,goal,dt);
    const moving = Math.abs(next - shown.current) > 1e-4;
    shown.current = next;
    // 판은 모형 +x 로 뻗어 있다. y 로 π + 각도 돌리면 (−cos, 0, sin) 쪽 = 그 각도의 통
    paddle.current?.rotation.set(0, Math.PI + next, 0);
    if (moving || st.running) st.invalidate();
  });
  return (
    <group position={GATE}>
      <SortedSample />
      <Blob at={[0,0,0]} r={40} rz={35}/>
      <Cyl r={15} h={5} at={[0,2.5,-16]} mat={M.iron()}/>
      <mesh position={[0,87,0]} rotation={[Math.PI/2,0,0]} material={M.chrome()}><torusGeometry args={[30,1.4,8,48]}/></mesh>
      <mesh position={[0,74,0]} castShadow receiveShadow>
        <cylinderGeometry args={[30,10,26,36,1,true]} />
        <meshStandardMaterial color="#ccd3d9" roughness={.28} metalness={.65} side={THREE.DoubleSide} />
      </mesh>
      <Box size={[6, 60, 6]} at={[0, 30, -16]} mat={toon("#495057")} />
      <Box size={[22, 18, 14]} at={[0, 54, 0]} mat={toon("#1c7ed6")} />
      <group ref={paddle} position={[0, 44, 0]}>
        {[-1,1].map(side=><Box key={side} size={[52,5,1.4]} at={[26,4,side*9]} mat={M.chrome()}/>)}
        <Box size={[52, 4, 18]} at={[26, 0, 0]} mat={toon("#f08c00")} />
      </group>
      {([0, 90, 180] as const).map((deg, i) => {
        const [x, , z] = binAt(deg);
        const o = OBJECTS[i];
        return (
          <group key={deg} position={[x, 0, z]}>
            <Blob at={[0,0,0]} r={25}/>
            <Cyl r={14} r2={16} h={30} at={[0, 15, 0]} mat={M.plastic(o.color)} />
            <Cyl r={14.9} h={.6} at={[0,30.25,0]} mat={M.rubber("#182832")} />
            <mesh position={[0,30.5,0]} rotation={[Math.PI/2,0,0]} material={M.plastic(o.color)}><torusGeometry args={[16,1.5,8,32]}/></mesh>
            <Sign
              w={40}
              h={16}
              at={[0, 16, 16]}
              paint={(g, cw, ch) => {
                g.fillStyle = "#ffffff";
                g.fillRect(0, 0, cw, ch);
                g.fillStyle = "#212529";
                g.font = `bold ${Math.round(ch * 0.5)}px sans-serif`;
                g.textAlign = "center";
                g.textBaseline = "middle";
                g.fillText(`${o.name} · ${deg}도`, cw / 2, ch / 2, cw * .94);
              }}
            />
          </group>
        );
      })}
    </group>
  );
}

/** 분류 등: 보드 RGB(27 · 25 · 26)와 같은 색 */
function SortLight({ at }: { at: V3 }) {
  const api = useViewerApi();
  const shade = useMemo(() => toonOwn({ color: "#f8f9fa", transparent: true, opacity: 0.92, emissive: "#ffffff", emissiveIntensity: 0.05 }), []);
  const halo = useMemo(() => noOutline(new THREE.SpriteMaterial({ map: glowTexture(), color: "#ffffff", transparent: true, depthWrite: false, opacity: 0 })), []);
  useEffect(() => () => { shade.dispose(); halo.dispose(); }, [shade, halo]);
  useFrame(() => {
    const s = api.getState();
    const [r, g, b] = rgbOf(s);
    const lit = Math.max(r, g, b);
    const c = new THREE.Color(r, g, b);
    shade.emissive.copy(lit > 0.01 ? c : new THREE.Color("#ffffff"));
    shade.emissiveIntensity = lit > 0.01 ? 0.4 + 1.4 * lit : 0.05;
    halo.color.copy(c);
    halo.opacity = lit * 0.9;
    if (s.running) s.invalidate();
  });
  return (
    <group position={at}>
      <Box size={[4, 60, 4]} at={[0, 30, 0]} mat={toon("#495057")} />
      <Ball r={12} at={[0, 66, 0]} mat={shade} />
      <sprite material={halo} position={[0, 66, 0]} scale={[90, 90, 1]} raycast={() => null} />
    </group>
  );
}

export function SorterRoom() {
  return (
    <group>
      <Box size={[SORTER_ROOM.w, 4, SORTER_ROOM.d]} at={[0, 2, 0]} mat={surface("concrete",{repeat:[2,2],bump:.28})} />
      <Table at={[-80, 4, 20]} w={110} d={90} />
      <Part id="site-laptop" label="노트북 · AI 눈" text="웹캠 아래에 놓인 물건을 내가 가르친 사진들과 견주어, 가장 가까운 물건 이름을 보드에 on_card 로 보내요." card={false} lift={false}>
        <AiLaptop
          at={[-60, 50, -12]}
          s={0.28}
          signature={(st) => st.sim?.inputs.aiCard ?? "none"}
          paint={(g, _w, _h, st) => {
            const id = st.sim?.inputs.aiCard ?? "none";
            g.fillStyle = "#adb5bd";
            g.font = "20px sans-serif";
            g.textAlign = "left";
            g.fillText("AI 의 생각", 20, 86);
            g.fillStyle = "#ffffff";
            g.font = "bold 40px sans-serif";
            g.fillText(objectName(id), 20, 140);
            g.fillStyle = "#adb5bd";
            g.font = "20px sans-serif";
            g.fillText(`on_card("${id}")`, 20, 186);
            g.fillText("보드로 보냈어요", 20, 214);
          }}
        />
      </Part>
      <Part id="site-objects" label="분리수거할 물건" text="물건을 누르면 웹캠 아래로 옮겨요. 다시 누르면 내려놓아요 (물건 없음)." card={false} lift={false}>
        <Objects />
      </Part>
      <Part id="site-gate" label="갈림길 (서보)" text="보드의 서보(4번) 각도대로 판이 돌아 물건이 갈 통을 정해요. 캔 0도 · 종이 90도 · 플라스틱 180도." card={false} lift={false}>
        <Gate />
      </Part>
      <Part id="site-light" label="분류 등 (RGB)" text="보드의 RGB LED(27 · 25 · 26)와 같은 색으로 빛나요. 캔 빨강 · 종이 파랑 · 플라스틱 초록." card={false} lift={false}>
        <SortLight at={[124, 4, -80]} />
      </Part>
      <Plant at={[-120, 4, 96]} s={1.1} />
    </group>
  );
}
