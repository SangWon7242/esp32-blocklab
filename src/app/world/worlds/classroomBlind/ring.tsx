import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { canvasTexture } from "../../../track/wiring3d/materials";
import { useTouch } from "../../interact";

/*
 * 이 교실만의 표시: 늘 카메라를 보는 점선 고리. 벽의 버튼 · 손잡이, 하늘의 해처럼 바닥에 있지 않은 물건에 쓴다
 * (함께 쓰는 고리는 바닥에 눕는다). Interactable 의 자식으로 넣는다 — 올렸는지 · 쥐었는지는 useTouch 로 읽는다.
 *   blink — 아직 만져 보지 않았을 때 깜빡여 알려 준다 (실제 보드 모드에서는 깜빡이지 않는다)
 */

type V3 = [number, number, number];

let ringTex: THREE.CanvasTexture | null = null;
function ringTexture(): THREE.CanvasTexture {
  if (!ringTex) {
    ringTex = canvasTexture(128, 128, (g) => {
      g.clearRect(0, 0, 128, 128);
      g.strokeStyle = "rgba(255,255,255,0.95)";
      g.lineWidth = 7;
      g.setLineDash([17, 11]);
      g.beginPath(); g.arc(64, 64, 54, 0, Math.PI * 2); g.stroke();
    });
  }
  return ringTex;
}

export function DashRing({ r = 30, at = [0, 0, 0], blink = false }: { r?: number; at?: V3; blink?: boolean }) {
  const touch = useTouch();
  const sprite = useRef<THREE.Sprite>(null), show = useRef(0);
  const m = useMemo(() => new THREE.SpriteMaterial({ map: ringTexture(), color: "#fff3b0", transparent: true, depthWrite: false, depthTest: false, opacity: 0, fog: false }), []);
  useEffect(() => () => m.dispose(), [m]);
  useFrame((_, raw) => {
    const t = touch.current, dt = Math.min(raw, 0.05);
    const idle = blink && !t.touched && !t.locked ? 0.55 + 0.35 * Math.sin(t.t * 3.2) : 0;
    show.current += ((t.over || t.down ? 1 : idle) - show.current) * Math.min(1, dt * 10);
    m.opacity = show.current;
    m.rotation = t.t * 0.35;
    if (!sprite.current) return;
    const k = r * 2 * (t.down ? 0.92 : 1 + 0.05 * Math.sin(t.t * 3.2));
    sprite.current.scale.set(k, k, 1);
    sprite.current.visible = show.current > 0.01;
  });
  return <sprite ref={sprite} position={at} material={m} raycast={() => null} renderOrder={20} visible={false} />;
}
