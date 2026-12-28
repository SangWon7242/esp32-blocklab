import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { Ball, Box, Part } from "../kit";
import { canvasTexture, noOutline, toon, toonOwn } from "../materials";
import { useViewerApi } from "../store";
import { deviceKind, ease, pinLevel, simOut } from "./common";
import { LiveOled } from "./pieces";
import { Corner, Desk, wallFront } from "./rooms";

/*
 * 50장 교실 쾌적 지킴이 2: 교실 한쪽 — 창문(누르면 햇빛이 들어 온도가 오른다) · 벽의 OLED(기록 그래프) · 벽걸이 선풍기(팬 13 · 12) ·
 * 책상 위 폰(웹 페이지의 기록 막대). 회로와 같은 시뮬레이션 출력으로 움직인다.
 */

type V3 = [number, number, number];

export const KEEPER_ROOM = { w: 260, d: 200 };

/** 햇빛을 켜면 교실이 31도까지, 끄면 24도까지 천천히 (1초에 0.5도). 다 닿으면 손을 놓아 도구 줄 온도 밀대가 다시 정한다 */
const SUNNY = 31, SHADE = 24, RATE = 0.5;

function SunWindow({ at }: { at: V3 }) {
  const api = useViewerApi();
  const goal = useRef<number | null>(null);
  const sunny = useRef(false);
  const sun = useMemo(() => toonOwn({ color: "#ffd43b", emissive: "#ff922b", emissiveIntensity: 0.2 }), []);
  const beam = useMemo(() => noOutline(new THREE.MeshBasicMaterial({ color: "#ffe066", transparent: true, opacity: 0, depthWrite: false })), []);
  useEffect(() => () => { beam.dispose(); sun.dispose(); }, [beam, sun]);
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 4) return;
    sunny.current = !sunny.current;
    goal.current = sunny.current ? SUNNY : SHADE;
    api.getState().invalidate();
  };
  useFrame((_, dt) => {
    const s = api.getState();
    // 창가 프리셋과 직접 누른 햇빛을 같은 창에 표현한다.
    const on = sunny.current || (s.sim?.inputs.temp ?? 0) >= 34;
    sun.emissiveIntensity = on ? 1.6 : 0.2;
    beam.opacity = on ? 0.28 : 0;
    const g = goal.current;
    if (g !== null && s.sim) {
      const t = s.sim.inputs.temp;
      const next = t + Math.sign(g - t) * Math.min(Math.abs(g - t), RATE * dt);
      s.sim.inputs.temp = Math.round(next * 100) / 100;
      if (Math.abs(g - next) < 0.01) goal.current = null;
      s.invalidate();
    }
  });
  return (
    <group position={at} onClick={click}>
      <Part id="site-sun" label="창문 햇빛" text="누르면 햇빛이 들어와 교실 온도가 천천히 31도까지 올라요. 다시 누르면 24도로 내려가요." card={false} lift={false}>
        <Box size={[84, 64, 3]} at={[0, 0, 0]} mat={toon("#a5d8ff")} />
        <Box size={[88, 4, 6]} at={[0, -34, 1]} mat={toon("#868e96")} />
        <Box size={[3, 64, 4]} at={[0, 0, 1.5]} mat={toon("#868e96")} />
        <Ball r={9} at={[-22, 14, 3]} mat={sun} />
        {/* 바닥으로 비치는 햇살 */}
        <mesh position={[10, -60, 50]} rotation={[-0.9, 0, 0]} material={beam} raycast={() => null}><planeGeometry args={[70, 110]} /></mesh>
      </Part>
    </group>
  );
}

/** 폰: 웹 페이지 제목과 기록 줄(「24C ####」)을 막대로 */
function KeeperPhone({ at }: { at: V3 }) {
  const api = useViewerApi();
  const tex = useMemo(() => canvasTexture(160, 280, (g, w, h) => paintPhone(g, w, h, null)), []);
  const mat = useMemo(() => noOutline(new THREE.MeshBasicMaterial({ map: tex })), [tex]);
  useEffect(() => () => { tex.dispose(); mat.dispose(); }, [tex, mat]);
  const last = useRef("\u0000");
  useFrame(() => {
    const s = api.getState();
    const page = simOut(s)?.phone ?? null;
    const key = page ? `${page.title}\n${page.lines.join("\n")}` : "";
    if (key === last.current) return;
    last.current = key;
    const cv = tex.image as HTMLCanvasElement;
    paintPhone(cv.getContext("2d")!, cv.width, cv.height, page);
    tex.needsUpdate = true;
    s.invalidate();
  });
  return (
    <group position={at} rotation={[-1.1, 0, 0]}>
      <Box size={[22, 38, 2]} at={[0, 0, -1]} mat={toon("#212529")} />
      <mesh position={[0, 0, 0.2]} material={mat} raycast={() => null}><planeGeometry args={[19, 34]} /></mesh>
    </group>
  );
}

function paintPhone(g: CanvasRenderingContext2D, w: number, h: number, page: { title: string; lines: string[] } | null) {
  g.fillStyle = page ? "#ffffff" : "#1f2937";
  g.fillRect(0, 0, w, h);
  if (!page) return;
  g.fillStyle = "#0f2239";
  g.font = "700 16px sans-serif";
  g.textBaseline = "top";
  g.fillText(page.title, 10, 12, w - 20);
  page.lines.slice(-10).forEach((line, k) => {
    const m = /^(\d+)C (#*)/.exec(line);
    if (!m) return;
    const y = 44 + k * 23;
    const v = Number(m[1]);
    g.fillStyle = "#0f2239";
    g.font = "600 13px sans-serif";
    g.fillText(`${v}C`, 10, y + 2);
    g.fillStyle = v >= 28 ? "#e03131" : "#f08c00";
    g.fillRect(44, y + 3, Math.min(w - 54, m[2].length * 4.5), 12);
  });
}

/** 벽걸이 선풍기: 팬 IN+ − IN− 세기로 날개가 돈다 */
function WallFan({ at }: { at: V3 }) {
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
    <group position={at}>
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

export function ClimateKeeper() {
  const { w, d } = KEEPER_ROOM;
  const wall = wallFront(d);
  return (
    <group>
      <Corner w={w} d={d} h={170} />
      <SunWindow at={[-80, 112, wall + 2]} />
      {/* 벽의 OLED: 기록 그래프 · 지금 온도 */}
      <LiveOled w={64} h={32} at={[10, 110, wall + 3]} />
      {/* 온습도 센서(DHT11): OLED 아래 벽, 공기가 통하게 바깥에 */}
      <Box size={[12, 16, 5]} at={[10, 80, wall + 3]} mat={toon("#1971c2")} />
      <WallFan at={[88, 128, wall + 8]} />
      {/* 책상과 폰 */}
      <group position={[20, 0, 40]}>
        <Desk w={90} d={44} top={38} />
        <KeeperPhone at={[0, 40, 0]} />
      </group>
      <group position={[-80, 0, 40]}><Desk w={56} d={36} top={38} /></group>
    </group>
  );
}
