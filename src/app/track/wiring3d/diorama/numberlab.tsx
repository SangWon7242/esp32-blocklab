import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { Ball, Box, Cyl, Part } from "../kit";
import { noOutline, toon, toonOwn } from "../materials";
import { useViewerApi, type ViewerState } from "../store";
import { buzzing, deviceKind, ease, pinLevel, rgbOf } from "./common";
import { Plant } from "./pieces";
import { Corner, Desk, useHaloMat, wallFront } from "./rooms";
import { AiLaptop, type V3 } from "./ailab";
import { labelColor } from "@/teach/inputs";

/*
 * 피지컬 AI 「숫자로 가르치기」 현장 모형 (57 · 58장). 노트북 화면에 AI 가 받은 숫자와 정한 이름을 띄운다.
 *   57 쾌적한 교실: 벽걸이 선풍기(팬 32 · 33) · 천장 조명(RGB 27 · 25 · 26). 온도 · 습도 · 밝기는 3D 조절판으로 바꾼다.
 *   58 박수 점수판: 책상 위 손(누르면 박수) · 휘파람(누르면 휘~). sim.inputs.aiLabel 을 잠깐 "박수" · "휘파람" 으로 했다가 "조용" 으로.
 */

export const COMFORT_ROOM = { w: 250, d: 210 };
export const CLAP_ROOM = { w: 240, d: 200 };

/** 시리얼 줄 가운데 마지막으로 prefix 로 시작한 줄의 나머지 */
function lastLine(st: ViewerState, prefix: string): string {
  const serial = st.running ? st.sim?.outputs.serial ?? [] : [];
  for (let i = serial.length - 1; i >= 0; i--) if (serial[i].startsWith(prefix)) return serial[i].slice(prefix.length).trim();
  return "";
}

/** 「숫자로 가르치기」 패널과 같은 이름 색 (각 챕터 단계의 이름 차례) */
const COMFORT_LABELS = ["쾌적", "덥다", "어둡다", "덥고 어둡다"] as const;
const CLAP_LABELS = ["박수", "휘파람", "조용"] as const;
const nameColor = (label: string) => labelColor((COMFORT_LABELS as readonly string[]).includes(label) ? COMFORT_LABELS : CLAP_LABELS, label);

function paintLabel(g: CanvasRenderingContext2D, label: string, line: string) {
  g.textAlign = "left";
  g.fillStyle = "#adb5bd";
  g.font = "20px sans-serif";
  g.fillText("AI 의 생각", 24, 150);
  g.fillStyle = label ? nameColor(label) : "#868e96";
  g.font = "bold 34px sans-serif";
  g.fillText(label || "기다리는 중", 24, 192);
  g.fillStyle = "#adb5bd";
  g.font = "18px sans-serif";
  g.fillText(line, 24, 230);
}

/* ───────────── 57장 쾌적한 교실 ───────────── */

function ComfortLaptop({ at }: { at: V3 }) {
  const sig = (st: ViewerState) => `${lastLine(st, "data")}|${lastLine(st, "AI 가 정한 이름:")}`;
  return (
    <AiLaptop
      at={at}
      s={0.32}
      title="숫자로 가르치기"
      signature={sig}
      paint={(g, _w, _h, st) => {
        const data = lastLine(st, "data").replace(/[[\]]/g, "").split(/[\s,]+/).filter(Boolean);
        const names = ["온도", "습도", "빛 센서"];
        g.textAlign = "left";
        g.font = "18px sans-serif";
        names.forEach((n, i) => {
          g.fillStyle = "#adb5bd";
          g.fillText(n, 24 + i * 118, 72);
          g.fillStyle = "#ffffff";
          g.font = "bold 26px sans-serif";
          g.fillText(data[i] ?? "–", 24 + i * 118, 104);
          g.font = "18px sans-serif";
        });
        const label = lastLine(st, "AI 가 정한 이름:");
        paintLabel(g, label, label ? `on_label("${label}")` : "실행하면 숫자를 받아요");
      }}
    />
  );
}

function WallFan() {
  const api = useViewerApi();
  const blades = useRef<THREE.Group>(null);
  const speed = useRef(0);
  useFrame((_, dt) => {
    const s = api.getState();
    const d = deviceKind(s, "fan");
    speed.current = ease(speed.current, d ? pinLevel(s, d.inP) - pinLevel(s, d.inM) : 0, dt, 2.5);
    if (blades.current) blades.current.rotation.z += speed.current * dt * 24;
    if (s.running || Math.abs(speed.current) > 0.002) s.invalidate();
  });
  return (
    <group position={[-92, 112, wallFront(COMFORT_ROOM.d) + 6]}>
      <Box size={[16, 16, 12]} at={[0, 0, -2]} mat={toon("#f1f3f5")} />
      <group ref={blades} position={[0, 0, 8]}>
        {[0, 1, 2].map((k) => (
          <group key={k} rotation={[0, 0, (k * Math.PI * 2) / 3]}>
            <mesh position={[0, 13, 0]} scale={[0.7, 1.3, 0.12]} material={toon("#74c0fc")}><sphereGeometry args={[9, 14, 8]} /></mesh>
          </group>
        ))}
      </group>
      <mesh position={[0, 0, 11]} material={toon("#dee2e6")}><torusGeometry args={[26, 1.2, 8, 36]} /></mesh>
    </group>
  );
}

/** 천장 조명: 보드 RGB 와 같은 색 */
function CeilingLight({ at }: { at: V3 }) {
  const api = useViewerApi();
  const shade = useMemo(() => toonOwn({ color: "#f8f9fa", emissive: "#ffffff", emissiveIntensity: 0.05 }), []);
  const halo = useHaloMat("#ffffff");
  useEffect(() => () => shade.dispose(), [shade]);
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
      {/* 벽에서 뻗은 팔에 매단다 (천장은 그리지 않는다) */}
      <Cyl r={1} h={24} at={[0, 12, 0]} mat={toon("#495057")} />
      <Box size={[3, 3, at[2] - wallFront(COMFORT_ROOM.d)]} at={[0, 24, (wallFront(COMFORT_ROOM.d) - at[2]) / 2]} mat={toon("#495057")} />
      <Ball r={16} at={[0, 0, 0]} mat={shade} half scale={[1, -1, 1]} />
      <sprite material={halo} position={[0, -8, 0]} scale={[80, 80, 1]} raycast={() => null} />
    </group>
  );
}

export function ComfortRoom() {
  return (
    <group>
      <Corner w={COMFORT_ROOM.w} d={COMFORT_ROOM.d} h={170} />
      <Box size={[60, 50, 3]} at={[-20, 112, wallFront(COMFORT_ROOM.d) + 2]} mat={toon("#a5d8ff")} />
      <Box size={[64, 4, 6]} at={[-20, 85, wallFront(COMFORT_ROOM.d) + 3]} mat={toon("#868e96")} />
      <Part id="site-fan" label="벽걸이 선풍기" text="보드의 팬 모듈(32 · 33번)과 함께 돌아요. AI 가 「덥다」 라고 하면 돌아요." card={false} lift={false}>
        <WallFan />
      </Part>
      <Part id="site-light" label="천장 조명" text="보드의 RGB LED(27 · 25 · 26)와 같은 색이에요. 쾌적은 초록, 덥다는 빨강, 어두우면 하얀 조명." card={false} lift={false}>
        <CeilingLight at={[70, 138, -40]} />
      </Part>
      <Desk w={116} d={100} top={46} />
      <Part id="site-laptop" label="노트북 · 숫자로 가르치기" text="보드가 보낸 숫자(온도 · 습도 · 빛)와 AI 가 정한 이름이 보여요. 조절판으로 온도와 빛을 바꿔 보세요." card={false} lift={false}>
        <ComfortLaptop at={[0, 46, 10]} />
      </Part>
      <Plant kind="tulip" at={[-100, 4, 70]} s={1.1} />
    </group>
  );
}

/* ───────────── 58장 박수 점수판 ───────────── */

/** 누르면 그 이름을 잠깐 보냈다가 「조용」 으로. 시뮬레이션 시간으로 재서 화면이 느려도 보드가 꼭 한 번은 듣는다 */
function useLabelPulse(name: string, hold = 0.6) {
  const api = useViewerApi();
  const endAt = useRef<number | null>(null);
  useFrame(() => {
    if (endAt.current === null) return;
    const s = api.getState();
    if (!s.sim) return;
    if (s.sim.time >= endAt.current) {
      s.sim.inputs.aiLabel = "조용";
      endAt.current = null;
    }
    s.invalidate();
  });
  return (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const s = api.getState();
    if (!s.sim || !s.running) return;
    s.sim.inputs.aiLabel = name;
    endAt.current = s.sim.time + hold;
    s.invalidate();
  };
}

function ClapHands({ at }: { at: V3 }) {
  const press = useLabelPulse("박수");
  return (
    <group position={at} scale={1.4} onClick={press}>
      {[-6, 6].map((x, k) => <mesh key={x} position={[x * 0.6, 12, 0]} rotation={[0, 0, k ? -0.4 : 0.4]} scale={[0.5, 1.2, 1]} material={toon("#f2c9a0")} castShadow><sphereGeometry args={[8, 16, 12]} /></mesh>)}
    </group>
  );
}

function Whistle({ at }: { at: V3 }) {
  const press = useLabelPulse("휘파람");
  return (
    <group position={at} scale={1.4} onClick={press}>
      <Cyl r={5} h={18} at={[0, 6, 0]} rot={[0, 0, Math.PI / 2]} mat={toon("#ced4da")} />
      <Box size={[6, 8, 8]} at={[10, 8, 0]} mat={toon("#adb5bd")} />
      <Cyl r={1.2} h={10} at={[-4, 14, 0]} mat={toon("#e03131")} />
    </group>
  );
}

/** 부저가 울리는 동안 소리 물결 */
function BeepRings({ at }: { at: V3 }) {
  const api = useViewerApi();
  const g = useRef<THREE.Group>(null);
  const mat = useMemo(() => noOutline(new THREE.MeshBasicMaterial({ color: "#1c7ed6", transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide })), []);
  useEffect(() => () => mat.dispose(), [mat]);
  const t = useRef(0);
  useFrame((_, dt) => {
    const s = api.getState();
    const on = buzzing(s);
    t.current = on ? (t.current + dt * 1.5) % 1 : 0;
    g.current?.children.forEach((m, k) => { m.visible = on; m.scale.setScalar(6 + ((t.current + k * 0.5) % 1) * 18); });
    if (on) s.invalidate();
  });
  return (
    <group ref={g} position={at}>
      {[0, 1].map((k) => <mesh key={k} material={mat} visible={false} raycast={() => null}><ringGeometry args={[0.85, 1, 32]} /></mesh>)}
    </group>
  );
}

function ClapLaptop({ at }: { at: V3 }) {
  return (
    <AiLaptop
      at={at}
      s={0.32}
      title="AI 귀"
      signature={(st) => `${st.sim?.inputs.aiLabel ?? ""}|${lastLine(st, "AI 가 들은 소리:")}`}
      paint={(g, _w, _h, st) => {
        const heard = st.sim?.inputs.aiLabel || "조용";
        // 소리 모양 막대 다섯 개 (견본 모양)
        const shape = heard === "박수" ? [82, 70, 74, 72, 66] : heard === "휘파람" ? [58, 22, 30, 84, 26] : [8, 18, 10, 6, 4];
        const colors = ["#ced4da", "#74c0fc", "#69db7c", "#ffa94d", "#e599f7"];
        shape.forEach((v, i) => {
          g.fillStyle = "#2b3440";
          g.fillRect(24 + i * 30, 56, 22, 70);
          g.fillStyle = colors[i];
          g.fillRect(24 + i * 30, 56 + 70 - (70 * v) / 100, 22, (70 * v) / 100);
        });
        const label = lastLine(st, "AI 가 들은 소리:");
        paintLabel(g, label, label ? `on_label("${label}")` : "실행하고 손 · 휘파람을 눌러요");
      }}
    />
  );
}

export function ClapStage() {
  return (
    <group>
      <Corner w={CLAP_ROOM.w} d={CLAP_ROOM.d} />
      <Desk w={200} d={120} top={50} />
      <Part id="site-laptop" label="노트북 · AI 의 귀" text="노트북 마이크가 소리를 숫자 다섯 개(소리 모양)로 바꿔 AI 가 이름을 정해요. 정하면 보드에 on_label 을 보내요." card={false} lift={false}>
        <ClapLaptop at={[-45, 50, 0]} />
      </Part>
      <Part id="site-clap" label="손뼉" text="누르면 짝! 손뼉을 쳐요. AI 가 「박수」 라고 알아들으면 LED 막대가 한 칸 올라가요." card={false} lift={false}>
        <ClapHands at={[55, 50, 35]} />
      </Part>
      <Part id="site-whistle" label="휘파람" text="누르면 휘~ 휘파람을 불어요. AI 가 「휘파람」 이라고 알아들으면 막대가 0 으로 돌아가요." card={false} lift={false}>
        <Whistle at={[60, 50, -30]} />
      </Part>
      <BeepRings at={[-30, 110, 30]} />
      <Plant kind="lavender" at={[-96, 4, 66]} s={1.05} />
    </group>
  );
}
