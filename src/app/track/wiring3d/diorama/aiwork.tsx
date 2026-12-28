import { binAt, samplePath, SLOPE } from "./sortingMotion";
import { LabTable } from "./LabTable";
import { M, surface } from "./realism/textures";
import { Blob } from "./realism/look";
import { servoTravel } from "./realism/mechanics";
import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { ArmsFigure } from "../figures";
import { Box, Cyl, Part, useDrag } from "../kit";
import { canvasTexture, glowTexture, noOutline, toon, toonOwn } from "../materials";
import { useViewerApi, type ViewerState } from "../store";
import { rgbOf, servoAngle, simOut } from "./common";
import { HideFromBehind, Plant, Sign } from "./pieces";
import { AiLaptop, drawBar, type V3 } from "./ailab";

/*
 * 피지컬 AI 현장 모형 (54 · 55 · 56장). 노트북 웹캠(AI 눈)이 본 것을 보드에 보내고, 보드가 움직이는 것을 작게 보여 준다.
 *   54 손 들기 투표 교실: 사람의 팔을 누르면 든다 · 내린다(on_body) → 투표판이 숫자 화면(TM1637)과 같은 「찬성:반대」 를 보인다
 *   55 따라 하는 로봇 팔: 사람을 위아래로 끌면 손 높이가 바뀐다(on_hand) → 책상 위 로봇 팔이 서보(4번) 각도대로 움직인다
 *   56 쓰레기 분류기: 물건(캔 · 종이 · 플라스틱)을 누르면 시료 선택(on_card) → 갈림길 판이 서보 각도로 돌고, 등이 RGB 색으로 빛난다
 * 입력은 sim.inputs.body · sim.inputs.aiCard (51~53장과 같은 약속).
 */

export const VOTE_ROOM = { w: 280, d: 230 };
export const MIRROR_ROOM = { w: 270, d: 230 };
export const SORTER_ROOM = { w: 280, d: 230 };

const bodyOf = (s: ViewerState) => s.sim?.inputs.body ?? { head: 70, left: 30, right: 30 };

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
      <LabTable at={[-70, 4, -10]} />
      <Part id="site-laptop" label="노트북 · AI 눈" text="웹캠으로 사람의 머리와 두 손을 찾아, 높이 세 숫자를 보드에 on_body 로 보내요." card={false} lift={false}>
        <AiLaptop
          at={[-70, 50, -2]}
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
        <group position={[19, 4, 78]} rotation={[0, Math.PI + .68, 0]}>
          <ArmsFigure heights={() => bodyOf(api.getState())} onArm={toggle} shirt="#2f9e44" />
        </group>
      </Part>
      <Plant kind="monstera" at={[118, 4, 92]} s={1.1} />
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
      <LabTable at={[70, 4, -40]} w={110} d={70} />
      <Part id="site-arm" label="로봇 팔 (서보)" text="보드의 서보(4번)와 같은 각도로 팔을 돌려요. 0도면 팔을 내리고, 180도면 위로 들어요." card={false} lift={false}>
        <RobotArm at={[86, 50, -44]} />
      </Part>
      <LabTable at={[-80, 4, -30]} />
      <Part id="site-laptop" label="노트북 · AI 눈" text="웹캠으로 손 높이를 재서 보드에 on_hand 로 보내요." card={false} lift={false}>
        <AiLaptop
          at={[-80, 50, -22]}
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
        <group position={[12, 4, 69]} rotation={[0, Math.PI + .68, 0]} {...drag}>
          <ArmsFigure heights={() => bodyOf(api.getState())} shirt="#1c7ed6" />
          <mesh position={[0, 60, 0]} visible={false}><cylinderGeometry args={[28, 28, 130, 12]} /></mesh>
        </group>
      </Part>
      <Plant kind="fern" at={[120, 4, 90]} s={1.1} />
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
// 시료는 받침에 그대로 두고 선택된 자리만 밝힌다. 화면과 키보드를 가리지 않는다.
const SLOTS = [-112, -78, -44];

function TrashObject({ id }: { id: (typeof OBJECTS)[number]["id"] }) {
  if (id === "can") return (
    <group>
      <Cyl r={6} h={19} at={[0, 10, 0]} mat={M.plastic("#cc3736")} />
      {[1, 19.5].map(y => <Cyl key={y} r={6.1} h={1.3} at={[0, y, 0]} mat={M.chrome()} />)}
      <Cyl r={6.1} h={4} at={[0, 9, 0]} mat={M.plastic("#fff5dd")} />
      <Box size={[3, .6, 5]} at={[0, 20.3, 1]} mat={M.iron()} />
    </group>
  );
  if (id === "paper") return (
    <mesh position={[0, 7, 0]} scale={[1, .92, 1.1]} castShadow>
      <dodecahedronGeometry args={[8, 0]} />
      <meshStandardMaterial flatShading color="#fff9e9" />
    </mesh>
  );
  return (
    <group>
      <Cyl r={6} h={18} at={[0, 9, 0]} mat={M.plastic("#8fcfea")} />
      <Cyl r={6} r2={2.6} h={6} at={[0, 21, 0]} mat={M.plastic("#8fcfea")} />
      <Cyl r={6.15} h={7} at={[0, 11, 0]} mat={M.plastic("#167765")} />
      <Cyl r={2.9} h={3} at={[0, 25.5, 0]} mat={M.plastic("#176658")} />
    </group>
  );
}

function Objects() {
  const api = useViewerApi();
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  const pick = (id: string) => (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const s = api.getState();
    if (!s.sim) return;
    s.sim.inputs.aiCard = s.sim.inputs.aiCard === id ? "none" : id;
    s.invalidate();
  };
  useFrame(() => {
    const held = api.getState().sim?.inputs.aiCard;
    rings.current.forEach((ring, i) => {
      if (ring) ring.visible = OBJECTS[i].id === held;
    });
  });
  return (
    <group>
      <Box size={[108, 2, 31]} at={[-78, 51, 39]} mat={M.rubber("#1c3440")} />
      {OBJECTS.map((o, i) => (
        <group key={o.id} position={[SLOTS[i], 53, 39]} onPointerDown={pick(o.id)}>
          <Cyl r={12} h={1} at={[0, -.5, 0]} mat={M.plastic("#527177")} />
          <mesh ref={m => { rings.current[i] = m; }} rotation={[-Math.PI / 2, 0, 0]} position={[0, .15, 0]}>
            <ringGeometry args={[9, 12, 40]} />
            <meshBasicMaterial color="#77ffdb" toneMapped={false} />
          </mesh>
          <Blob at={[0, 0, 0]} r={10} />
          <TrashObject id={o.id} />
          <mesh position={[0, 12, 0]} visible={false}><boxGeometry args={[24, 28, 24]} /></mesh>
        </group>
      ))}
    </group>
  );
}

const GATE: V3 = [64, 4, 6];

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
    const path = samplePath(t, a);
    g.visible = index >= 0 && path.visible;
    if (g.visible) g.position.set(path.x, path.y, path.z);
  });
  return <group ref={sample} scale={.68} visible={false}>{OBJECTS.map(o => <group key={o.id}><TrashObject id={o.id} /></group>)}</group>;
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
      <Cyl r={19} h={5} at={[0, 2.5, 0]} mat={M.iron()} />
      <Cyl r={7} h={32} at={[0, 21, 0]} mat={M.chrome()} />
      <Cyl r={12} h={12} at={[0, 42, 0]} mat={M.plastic("#184f58")} />
      <Cyl r={9} h={3} at={[0, 49.5, 0]} mat={M.chrome()} />
      {/* 깔때기는 뒤쪽 지지대에 고정하고 서보는 판 아래로 내려 통로를 비운다. */}
      <Box size={[8, 80, 8]} at={[0, 40, -33]} mat={M.iron()} />
      <Box size={[27, 5, 20]} at={[0, 2.5, -33]} mat={M.iron()} />
      <Box size={[8, 4, 16]} at={[0, 78, -26]} mat={M.iron()} />
      <mesh position={[0, 92, 0]} rotation={[Math.PI / 2, 0, 0]} material={M.chrome()}>
        <torusGeometry args={[28, 1.5, 8, 48]} />
      </mesh>
      <mesh position={[0, 78, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[28, 9, 28, 40, 1, true]} />
        <meshStandardMaterial color="#c1d1d6" roughness={.31} metalness={.62} side={THREE.DoubleSide} />
      </mesh>
      <group ref={paddle} position={[0, 52, 0]}>
        <group rotation={[0, 0, -Math.atan(SLOPE)]}>
          {[-1, 1].map(side => <Box key={side} size={[47, 6, 1.5]} at={[23.5, 4, side * 9]} mat={M.chrome()} />)}
          <Box size={[47, 4, 18]} at={[23.5, 0, 0]} mat={M.plastic("#ee9b2a")} />
        </group>
      </group>
      {([0, 90, 180] as const).map((deg, i) => {
        const [x, , z] = binAt(deg);
        const o = OBJECTS[i];
        return (
          <group key={deg} position={[x, 0, z]}>
            <Blob at={[0,0,0]} r={25}/>
            <mesh position={[0, 16, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[19, 16, 32, 40, 1, true]} />
              <meshStandardMaterial color={o.color} side={THREE.DoubleSide} roughness={.42} />
            </mesh>
            <Cyl r={16} h={2} at={[0, 1, 0]} mat={M.rubber("#1b3037")} />
            <mesh position={[0, 32, 0]} rotation={[Math.PI / 2, 0, 0]} material={M.plastic(o.color)}>
              <torusGeometry args={[19, 1.6, 8, 40]} />
            </mesh>
            <Box size={[35, 15, 4]} at={[0, 17, 17]} mat={M.plastic("#f7faf8")} />
            <Sign
              w={33}
              h={14}
              at={[0, 17, 19.2]}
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
      <Cyl r={12} h={4} at={[0, 2, 0]} mat={M.iron()} />
      <Cyl r={9} h={6} at={[0, 59, 0]} mat={M.iron()} />
      <Cyl r={8} h={19} at={[0, 71, 0]} mat={shade} />
      <Cyl r={9} h={3} at={[0, 82, 0]} mat={M.iron()} />
      <sprite material={halo} position={[0, 71, 0]} scale={[63, 63, 1]} raycast={() => null} />
    </group>
  );
}

export function SorterRoom() {
  return (
    <group>
      <Box size={[SORTER_ROOM.w, 4, SORTER_ROOM.d]} at={[0, 2, 0]} mat={surface("concrete",{repeat:[2,2],bump:.28})} />
      <HideFromBehind frontZ={-103}>
        <Box size={[278, 111, 6]} at={[0, 59.5, -110]} mat={surface("stucco", { color: "#91a8ac" })} />
        <Box size={[278, 36, 3]} at={[0, 22, -105.5]} mat={M.plastic("#26474e")} />
        <Box size={[278, 3, 6]} at={[0, 41, -104]} mat={M.chrome()} />
        <Box size={[278, 6, 10]} at={[0, 114, -108]} mat={M.iron()} />
        {[-92, 0, 92].map(x => (
          <group key={x} position={[x, 77, -105]}>
            <Box size={[86, 56, 4]} at={[0, 0, 0]} mat={M.iron()} />
            <Sign w={82} h={52} at={[0, 0, 2.2]} paint={(g, w, h) => {
              const sky = g.createLinearGradient(0, 0, 0, h);
              sky.addColorStop(0, "#93bfd5");
              sky.addColorStop(.85, "#fff1d4");
              g.fillStyle = sky;
              g.fillRect(0, 0, w, h);
              for (let i = 0; i < 12; i++) {
                const height = 18 + 36 * Math.abs(Math.cos(i * 3.7 + x));
                g.fillStyle = i % 2 ? "#96afbc" : "#a7bfcb";
                g.fillRect(i * w / 12, h - height, w / 12 + 1, height);
              }
              g.fillStyle = "rgba(255,255,255,.17)";
              g.transform(1, 0, -.52, 1, 0, 0);
              g.fillRect(100, 0, 36, h);
              g.fillRect(146, 0, 10, h);
            }} />
            <Box size={[2, 51, 2]} at={[0, 0, 3]} mat={M.iron()} />
            <Box size={[82, 2, 2]} at={[0, 10, 3]} mat={M.iron()} />
          </group>
        ))}
      </HideFromBehind>
      {/* 바닥의 도색 선은 분류 장치의 작업 범위를 나타낸다. */}
      {[-1, 1].map(side => (
        <group key={side}>
          <Box size={[2, .15, 181]} at={[63 + side * 74, 4.08, 0]} mat={M.plastic("#cea356")} cast={false} />
          <Box size={[150, .15, 2]} at={[63, 4.08, side * 91]} mat={M.plastic("#cea356")} cast={false} />
        </group>
      ))}
      <LabTable at={[-78, 4, -3]} w={118} d={122} />
      <Box size={[104, 1, 72]} at={[-78, 50.5, -16]} mat={M.rubber("#223d44")} />
      <Blob at={[-78, 51, -16]} r={52} rz={39} />
      <Part id="site-laptop" label="노트북 · AI 눈" text="받침에서 선택한 물건을 내가 가르친 사진들과 견주어, 가장 가까운 물건 이름을 보드에 on_card 로 보내요." card={false} lift={false}>
        <AiLaptop
          at={[-78, 51, -16]}
          s={0.28}
          signature={(st) => st.sim?.inputs.aiCard ?? "none"}
          paint={(g, _w, _h, st) => {
            const id = st.sim?.inputs.aiCard ?? "none";
            const item = OBJECTS.find(o => o.id === id);
            g.fillStyle = item?.color ?? "#496375";
            g.fillRect(20, 59, 344, 119);
            g.fillStyle = "#ffffff";
            g.textAlign = "center";
            g.font = "bold 56px sans-serif";
            g.fillText(item?.name ?? "대기", 192, 139);
            g.fillStyle = "#c6e7e6";
            g.font = "26px monospace";
            g.fillText(item ? `on_card("${id}")` : "시료를 선택하세요", 192, 225);
          }}
        />
      </Part>
      <Part id="site-objects" label="분리수거할 물건" text="받침의 물건을 누르면 AI가 인식할 시료로 선택해요. 다시 누르면 선택을 해제해요." card={false} lift={false}>
        <Objects />
      </Part>
      <Part id="site-gate" label="갈림길 (서보)" text="보드의 서보(4번) 각도대로 판이 돌아 물건이 갈 통을 정해요. 캔 0도 · 종이 90도 · 플라스틱 180도." card={false} lift={false}>
        <Gate />
      </Part>
      <Part id="site-light" label="분류 등 (RGB)" text="보드의 RGB LED(27 · 25 · 26)와 같은 색으로 빛나요. 캔 빨강 · 종이 파랑 · 플라스틱 초록." card={false} lift={false}>
        <SortLight at={[115, 4, -46]} />
      </Part>
    </group>
  );
}
