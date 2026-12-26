import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useViewerApi } from "../track/wiring3d/store";

/*
 * 성능 지킴이: 화면 빠르기(FPS)를 재서, 느리면 품질을 한 단계씩 내린다 (해상도 → 그림자).
 * 잰 값은 world.fps 에 적어 둔다 (디버깅 패널이 보여 준다 — 잰 값만 보고한다).
 *   단계 0: 기기 해상도(최대 2배) + 그림자 · 1: 1.5배 · 2: 1배 · 3: 1배 + 그림자 끔 · 4: 0.75배 + 그림자 끔
 * 내리는 기준은 2초 평균 45FPS 아래. 한 번 내리면 다시 올리지 않는다 (오르내리며 깜빡이지 않게).
 *
 * 단계는 WorldCanvas 가 쥐고 Canvas 의 dpr · shadows 로 넘긴다. 여기서 렌더러를 직접 바꾸면
 * Canvas 가 다시 그려질 때 제 값으로 되돌려 놓아, 내린 품질이 도로 올라간다.
 */

export const QUALITY_STEPS: readonly { dpr: number; shadows: boolean }[] = [
  { dpr: 2, shadows: true }, { dpr: 1.5, shadows: true }, { dpr: 1, shadows: true }, { dpr: 1, shadows: false }, { dpr: 0.75, shadows: false },
];
const WINDOW = 2, LOW = 45;

const deviceDpr = () => (typeof window === "undefined" ? 1 : window.devicePixelRatio || 1);
/** 처음 단계: 기기 해상도보다 높게 그리지 않는다 */
export function firstQuality(): number {
  const level = QUALITY_STEPS.findIndex((x) => x.dpr <= deviceDpr() + 0.01);
  return level < 0 ? 0 : level;
}
/** 그 단계에서 그릴 해상도 배율 */
export const dprOf = (level: number) => Math.min(deviceDpr(), QUALITY_STEPS[level].dpr);

export function PerformanceManager({ level, onLower }: { level: number; onLower(): void }) {
  const api = useViewerApi();
  const scene = useThree((s) => s.scene);
  const st = useRef({ frames: 0, time: 0, settle: 2 });
  const shadows = QUALITY_STEPS[level].shadows;
  // 그림자를 켜고 끄면 재질을 다시 짓게 한다 (셰이더에 그림자 계산이 들어 있다)
  const seen = useRef(shadows);
  useEffect(() => {
    if (seen.current === shadows) return;
    seen.current = shadows;
    scene.traverse((o) => { const m = (o as { material?: { needsUpdate?: boolean } }).material; if (m) m.needsUpdate = true; });
  }, [shadows, scene]);
  useEffect(() => {
    const w = api.getState().world;
    if (w) w.quality = level;
  }, [level, api]);
  useFrame((_, dt) => {
    const s = st.current, w = api.getState().world;
    // 처음 2초(셰이더 준비 · 모델 받기) · 단계를 바꾼 직후 1초는 세지 않는다
    if (s.settle > 0) { s.settle -= dt; return; }
    s.frames += 1; s.time += dt;
    if (s.time < WINDOW) return;
    const fps = s.frames / s.time;
    s.frames = 0; s.time = 0;
    if (w) { w.fps = Math.round(fps); w.quality = level; }
    if (fps >= LOW || level >= QUALITY_STEPS.length - 1) return;
    s.settle = 1;
    onLower();
  });
  return null;
}
