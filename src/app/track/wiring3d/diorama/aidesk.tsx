import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { AI_CARD_LABELS, isAiCardId } from "@/aicard/cards";
import { Ball, Cyl, Part } from "../kit";
import { toonOwn } from "../materials";
import { useViewerApi } from "../store";
import { ease, rgbOf } from "./common";
import { Plant } from "./pieces";
import { Corner, Desk, useHaloMat } from "./rooms";
import { AiLaptop, modelUrl, useModelParts, Z_UP_TO_Y_UP, type V3 } from "./ailab";

/*
 * 51장 피지컬 AI P1 현장 모형: 책상 위 노트북(웹캠 = AI 눈) · 색깔 카드 거치대 · RGB 무드등.
 * 노트북과 카드 거치대는 SolidCraft 로 만든 실물 모델(public/blocklab/models/laptop_webcam.glb · color_card_stand.glb, mm, Z 위).
 * 카드를 누르면 웹캠 앞으로 들어 올리고(sim.inputs.aiCard), 다시 누르면 제자리로(none). 노트북 화면에 AI 가 본 카드가 뜨고,
 * 실행 중이면 보드 코드(on_card)가 정한 색으로 무드등이 켜진다.
 */

export const CARD_STAND_URL = modelUrl("color_card_stand.glb");

export const AI_DESK_ROOM = { w: 260, d: 220 };

const TOP = 60;

const LAPTOP = { at: [-48, TOP, -8] as V3, s: 0.42 };
const STAND = { at: [72, TOP, 28] as V3, s: 0.8 };
/** 카드를 들어 올리는 자리 (웹캠 앞, 장면 좌표) */
const HOLD: V3 = [-48, TOP + 62, -6];

/** 카드 이름 (모델의 Card_<이름> 순서 = 앞에서 뒤로) */
const CARD_NAMES = ["red", "yellow", "green", "blue", "purple"] as const;
/** 모델 안 카드 가운데 (mm): y = -28 + 14i, z = 33 + 8i */
const cardCenter = (i: number): V3 => [0, -28 + 14 * i, 33 + 8 * i];

/** 장면 점 → 거치대 모델 좌표(mm) */
function toStandModel([x, y, z]: V3): V3 {
  const [ax, ay, az] = STAND.at;
  return [(x - ax) / STAND.s, -(z - az) / STAND.s, (y - ay) / STAND.s];
}

function Laptop() {
  return (
    <AiLaptop
      at={LAPTOP.at}
      s={LAPTOP.s}
      signature={(st) => st.sim?.inputs.aiCard ?? "none"}
      paint={(g, _w, _h, st) => {
        const card = st.sim?.inputs.aiCard ?? "none";
        // 카메라 화면 + 점선 네모
        g.fillStyle = "#2b3440";
        g.fillRect(20, 54, 200, 150);
        const known = isAiCardId(card) && card !== "none";
        if (known) {
          g.fillStyle = { red: "#e03131", yellow: "#fab005", green: "#2f9e44", blue: "#1c7ed6", purple: "#7048e8" }[card] ?? "#adb5bd";
          g.fillRect(88, 78, 64, 100);
        }
        g.setLineDash([10, 8]);
        g.strokeStyle = "#ffffff";
        g.lineWidth = 4;
        g.strokeRect(78, 68, 84, 120);
        g.setLineDash([]);
        g.textAlign = "left";
        g.fillStyle = "#adb5bd";
        g.font = "20px sans-serif";
        g.fillText("AI 의 생각", 236, 86);
        g.fillStyle = "#ffffff";
        g.font = "bold 30px sans-serif";
        g.fillText(known ? AI_CARD_LABELS[card as keyof typeof AI_CARD_LABELS] : "카드 없음", 236, 128);
        g.fillStyle = "#adb5bd";
        g.font = "18px sans-serif";
        g.fillText(`on_card("${card}")`, 236, 168);
        g.fillText("보드로 보냈어요", 236, 194);
      }}
    />
  );
}

function CardStand() {
  const meshes = useModelParts(CARD_STAND_URL);
  const api = useViewerApi();
  const groups = useRef<(THREE.Group | null)[]>([]);
  const hold = useMemo(() => toStandModel(HOLD), []);
  const pick = (name: string) => (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const s = api.getState();
    if (!s.sim) return;
    s.sim.inputs.aiCard = s.sim.inputs.aiCard === name ? "none" : name;
    s.invalidate();
  };
  useFrame((_, dt) => {
    const s = api.getState();
    const held = s.sim?.inputs.aiCard ?? "none";
    let moving = false;
    CARD_NAMES.forEach((name, i) => {
      const g = groups.current[i];
      if (!g) return;
      const c = cardCenter(i);
      const goal = name === held ? [hold[0] - c[0], hold[1] - c[1], hold[2] - c[2]] : [0, 0, 0];
      const p = g.position;
      const next = [ease(p.x, goal[0], dt), ease(p.y, goal[1], dt), ease(p.z, goal[2], dt)];
      if (Math.abs(next[0] - p.x) + Math.abs(next[1] - p.y) + Math.abs(next[2] - p.z) > 0.01) moving = true;
      p.set(next[0], next[1], next[2]);
    });
    if (moving) s.invalidate();
  });
  const stand = meshes.get("Stand");
  return (
    <group position={STAND.at} rotation={Z_UP_TO_Y_UP} scale={STAND.s}>
      {stand && <primitive object={stand} />}
      {CARD_NAMES.map((name, i) => {
        const m = meshes.get(`Card_${name}`);
        if (!m) return null;
        return (
          <group key={name} ref={(g) => { groups.current[i] = g; }} onPointerDown={pick(name)}>
            <primitive object={m} />
          </group>
        );
      })}
    </group>
  );
}

/** AI 무드등: 보드 RGB(27 · 25 · 26)와 같은 색 */
function MoodLight({ at }: { at: V3 }) {
  const api = useViewerApi();
  const shade = useMemo(() => toonOwn({ color: "#f8f9fa", transparent: true, opacity: 0.92, emissive: "#ffffff", emissiveIntensity: 0.05 }), []);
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
      <Cyl r={11} r2={8} h={6} at={[0, 3, 0]} mat={toonOwn({ color: "#495057" })} seg={24} />
      <Ball r={18} at={[0, 6, 0]} mat={shade} half />
      <sprite material={halo} position={[0, 16, 0]} scale={[110, 110, 1]} raycast={() => null} />
    </group>
  );
}

export function AiDesk() {
  return (
    <group>
      <Corner w={AI_DESK_ROOM.w} d={AI_DESK_ROOM.d} />
      <Desk w={230} d={150} top={TOP} />
      <Part id="site-laptop" label="노트북 · AI 눈" text="노트북 웹캠이 AI 의 눈이에요. 카드를 알아보면 보드에 on_card(카드 이름) 을 보내요." card={false} lift={false}>
        <Laptop />
      </Part>
      <Part id="site-cards" label="색깔 카드" text="카드를 누르면 웹캠 앞으로 들어 올려요. 다시 누르면 내려놓아요 (카드 없음)." card={false} lift={false}>
        <CardStand />
      </Part>
      <Part id="site-mood" label="RGB 무드등" text="보드의 RGB LED(27 · 25 · 26)와 같은 색으로 빛나요. 실행을 누르고 카드를 들어 보세요." card={false} lift={false}>
        <MoodLight at={[70, TOP, -48]} />
      </Part>
      <Plant kind="cactus" at={[-104, 4, 70]} s={1.1} />
    </group>
  );
}
