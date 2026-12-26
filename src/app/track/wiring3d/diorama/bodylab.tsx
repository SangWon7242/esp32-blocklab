import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { ArmsFigure } from "../figures";
import { Box, Cyl, Part, useDrag } from "../kit";
import { glowTexture, noOutline, toon } from "../materials";
import { useViewerApi, type ViewerState } from "../store";
import { pinLevel, simOut } from "./common";
import { Plant } from "./pieces";
import { AiLaptop, drawBar, modelUrl, ownMaterial, useModelParts, Z_UP_TO_Y_UP, type V3 } from "./ailab";

/*
 * 피지컬 AI 몸 인식 현장 모형 (52 · 53장). 사람이 노트북 웹캠(AI 눈)을 보고 서 있고, AI 가 머리 · 두 손 높이를 보드에 보낸다.
 *   52 팔 신호 건널목: 팔을 누르면 든다 · 내린다 → 신호등(SolidCraft traffic_light.glb)의 렌즈가 보드 LED(13 · 14 · 16)대로 빛난다
 *   53 허공 악기 무대: 사람을 위아래로 끌면 손 높이가 바뀐다 → 스피커(SolidCraft speaker_box.glb)가 부저(25)가 울리는 동안 떨린다
 * 높이는 sim.inputs.body (0 화면 아래 ~ 100 위). 머리는 70 에 둔다.
 */

export const SIGNAL_ROOM = { w: 280, d: 230 };
export const STAGE_ROOM = { w: 260, d: 230 };

const TRAFFIC_URL = modelUrl("traffic_light.glb");
const SPEAKER_URL = modelUrl("speaker_box.glb");

const bodyOf = (s: ViewerState) => s.sim?.inputs.body ?? { head: 70, left: 30, right: 30 };

/** 노트북을 올려 둔 작은 탁자 */
function SmallTable({ at, top = 46 }: { at: V3; top?: number }) {
  return (
    <group position={at}>
      <Box size={[86, 4, 56]} at={[0, top - 2, 0]} mat={toon("#d6b48a")} />
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => <Box key={`${a}${b}`} size={[4, top - 4, 4]} at={[a * 38, (top - 4) / 2, b * 23]} mat={toon("#b48a5f")} />)}
    </group>
  );
}

/* ───────────── 52장 팔 신호 건널목 ───────────── */

const LAMPS: ReadonlyArray<{ part: string; pin: number; color: string }> = [
  { part: "Lamp_red", pin: 13, color: "#ff3b3b" },
  { part: "Lamp_yellow", pin: 14, color: "#ffc53d" },
  { part: "Lamp_green", pin: 16, color: "#3ddc6a" },
];

/** lift: 기둥만 이만큼(모델 mm) 늘려 머리를 올린다 */
function TrafficLight({ at, s, lift }: { at: V3; s: number; lift: number }) {
  const parts = useModelParts(TRAFFIC_URL);
  const api = useViewerApi();
  useFrame(() => {
    const st = api.getState();
    LAMPS.forEach((l) => {
      const m = ownMaterial(parts.get(l.part));
      if (!m) return;
      const lit = pinLevel(st, l.pin);
      m.emissive.set(l.color);
      m.emissiveIntensity = lit > 0.5 ? 1.6 : 0;
      m.color.set(lit > 0.5 ? l.color : "#3a3a3a");
    });
    if (st.running) st.invalidate();
  });
  return (
    <group position={at} rotation={Z_UP_TO_Y_UP} scale={s}>
      {[...parts].map(([name, m]) => <primitive key={m.uuid} object={m} {...(name === "Pole" ? { scale: [1, 1, 1 + lift / 236] } : { position: [0, 0, lift] })} />)}
    </group>
  );
}

const SIGNAL_TEXT = (st: ViewerState) => {
  const r = pinLevel(st, 13) > 0.5, y = pinLevel(st, 14) > 0.5, g = pinLevel(st, 16) > 0.5;
  return y ? "노랑 · 조심" : r ? "빨강 · 멈춰요" : g ? "초록 · 가요" : "신호 없음";
};

export function ArmSignal() {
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
      {/* 바닥 · 건널목 */}
      <Box size={[SIGNAL_ROOM.w, 4, SIGNAL_ROOM.d]} at={[0, 2, 0]} mat={toon("#c9c2b6")} />
      <Box size={[SIGNAL_ROOM.w, 1, 70]} at={[0, 4.5, -70]} mat={toon("#5c636e")} />
      {[-100, -60, -20, 20, 60, 100].map((x) => <Box key={x} size={[22, 1.2, 60]} at={[x, 5.2, -70]} mat={toon("#f8f9fa")} />)}
      <Part id="site-traffic" label="신호등" text="보드의 빨강(13) · 노랑(14) · 초록(16) LED 와 같이 빛나요. 실행을 누르고 사람의 팔을 눌러 보세요." card={false} lift={false}>
        <TrafficLight at={[100, 4, -20]} s={0.38} lift={110} />
      </Part>
      <SmallTable at={[-70, 4, 10]} />
      <Part id="site-laptop" label="노트북 · AI 눈" text="웹캠으로 사람의 머리와 두 손을 찾아, 높이 세 숫자를 보드에 on_body 로 보내요." card={false} lift={false}>
        <AiLaptop
          at={[-70, 50, 4]}
          s={0.27}
          signature={(st) => `${JSON.stringify(bodyOf(st))}|${SIGNAL_TEXT(st)}`}
          paint={(g, _w, _h, st) => {
            const b = bodyOf(st);
            drawBar(g, 20, 66, "머리", b.head, "#9775fa");
            drawBar(g, 20, 104, "왼손", b.left, "#4dabf7");
            drawBar(g, 20, 142, "오른손", b.right, "#ff922b");
            g.fillStyle = "#ffffff";
            g.font = "bold 24px sans-serif";
            g.textAlign = "left";
            g.fillText(simOut(st) ? SIGNAL_TEXT(st) : "실행을 누르면 신호가 켜져요", 20, 214);
          }}
        />
      </Part>
      <Part id="site-person" label="사람" text="팔을 누르면 들었다 내렸다 해요. 손이 머리보다 높으면 든 거예요." card={false} lift={false}>
        <group position={[-70, 4, 92]} rotation={[0, Math.PI, 0]}>
          <ArmsFigure heights={() => bodyOf(api.getState())} onArm={toggle} />
        </group>
      </Part>
      <Plant at={[118, 4, 92]} s={1.1} />
    </group>
  );
}

/* ───────────── 53장 허공 악기 무대 ───────────── */

const NOTE_NAMES: ReadonlyArray<[number, string]> = [[262, "도"], [294, "레"], [330, "미"], [349, "파"], [392, "솔"], [440, "라"], [494, "시"], [523, "높은 도"]];
const noteName = (hz: number) => NOTE_NAMES.find(([f]) => f === hz)?.[1] ?? (hz > 0 ? `${hz}Hz` : "조용");
const toneOf = (st: ViewerState) => simOut(st)?.tone[25] ?? 0;

function Speaker({ at, s }: { at: V3; s: number }) {
  const parts = useModelParts(SPEAKER_URL);
  const api = useViewerApi();
  const cone = useRef<THREE.Group>(null);
  const halo = useMemo(() => noOutline(new THREE.SpriteMaterial({ map: glowTexture(), color: "#ff922b", transparent: true, depthWrite: false, opacity: 0 })), []);
  useEffect(() => () => halo.dispose(), [halo]);
  useFrame(({ clock }) => {
    const st = api.getState();
    const hz = toneOf(st);
    const k = hz > 0 ? 1 + 0.04 * Math.sin(clock.elapsedTime * 40) : 1;
    // 콘(떨림판)만 앞뒤로 떤다: 모델 y 가 앞뒤
    cone.current?.scale.set(1, k, 1);
    halo.opacity = hz > 0 ? 0.55 : 0;
    halo.color.setHSL(THREE.MathUtils.clamp((hz - 262) / 261, 0, 1) * 0.75, 0.9, 0.6);
    if (st.running) st.invalidate();
  });
  const coneMesh = parts.get("Cone");
  return (
    <group position={at}>
      <group rotation={Z_UP_TO_Y_UP} scale={s}>
        {[...parts.entries()].filter(([n]) => n !== "Cone").map(([, m]) => <primitive key={m.uuid} object={m} />)}
        {coneMesh && (
          <group position={[0, -41, 62]}>
            <group ref={cone}>
              <group position={[0, 41, -62]}><primitive object={coneMesh} /></group>
            </group>
          </group>
        )}
      </group>
      <sprite material={halo} position={[0, 62 * s, 40 * s]} scale={[120, 120, 1]} raycast={() => null} />
    </group>
  );
}

export function AirStage() {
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
      <Box size={[STAGE_ROOM.w, 4, STAGE_ROOM.d]} at={[0, 2, 0]} mat={toon("#b9a58c")} />
      <Box size={[200, 8, 110]} at={[40, 8, -40]} mat={toon("#6b4f3a")} />
      <Part id="site-speaker" label="스피커 (부저)" text="보드의 수동 부저(25번)가 울리는 동안 떨려요. 음이 높을수록 빛 색이 바뀌어요." card={false} lift={false}>
        <Speaker at={[96, 12, -50]} s={0.55} />
      </Part>
      <SmallTable at={[-80, 4, -30]} />
      <Part id="site-laptop" label="노트북 · AI 눈" text="웹캠으로 손 높이를 재서 보드에 on_hand 로 보내요." card={false} lift={false}>
        <AiLaptop
          at={[-80, 50, -36]}
          s={0.27}
          signature={(st) => `${bodyOf(st).right}|${bodyOf(st).left}|${toneOf(st)}`}
          paint={(g, _w, _h, st) => {
            const b = bodyOf(st);
            drawBar(g, 20, 70, "손 높이", Math.max(b.left, b.right), "#ff922b");
            g.fillStyle = "#adb5bd";
            g.font = "20px sans-serif";
            g.textAlign = "left";
            g.fillText("지금 음", 20, 140);
            g.fillStyle = "#ffffff";
            g.font = "bold 40px sans-serif";
            g.fillText(simOut(st) ? noteName(toneOf(st)) : "실행을 눌러요", 20, 192);
          }}
        />
      </Part>
      <Part id="site-player" label="연주하는 사람" text="사람을 위아래로 끌면 손 높이가 바뀌어요. 위로 끌수록 높은 음이에요." card={false} lift={false}>
        <group position={[-10, 4, 70]} rotation={[0, Math.PI, 0]} {...drag}>
          <ArmsFigure heights={() => bodyOf(api.getState())} />
          {/* 끌기 쉽게 사람 둘레에 보이지 않는 손잡이 */}
          <mesh position={[0, 60, 0]} visible={false}><cylinderGeometry args={[28, 28, 130, 12]} /></mesh>
        </group>
      </Part>
      <Cyl r={6} h={60} at={[-120, 34, 80]} mat={toon("#495057")} />
      <Plant at={[118, 4, 92]} s={1.1} />
    </group>
  );
}
