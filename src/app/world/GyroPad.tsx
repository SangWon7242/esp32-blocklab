import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import type { Tilt } from "@/track/sim/engine";
import { useViewer } from "../track/wiring3d/store";
import { setInput, useWorldApi } from "./api";

/** 화면으로 기울일 수 있는 가장 큰 각도 */
const MAX = 60;
/** 방향키: 누르자마자 32도, 누르고 있으면 1초에 20도씩 더 */
const KEY_START = 32, KEY_RATE = 20;
const KEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
const clamp = (v: number) => Math.max(-MAX, Math.min(MAX, v));
const deg = (rad: number) => (rad * 180) / Math.PI;

/** 폰의 자세 (도). 앞뒤는 폰 위쪽을 들면 +, 옆은 화면 오른쪽을 내리면 +. 화면을 가로로 돌려 들어도 보는 사람 기준이다 */
function poseOf(beta: number, gamma: number, screenAngle: number): Tilt {
  const b = (beta * Math.PI) / 180, g = (gamma * Math.PI) / 180, a = (screenAngle * Math.PI) / 180;
  // 땅 쪽을 가리키는 방향 (기기 좌표) → 화면의 위 · 오른쪽 성분
  const x = Math.cos(b) * Math.sin(g), y = -Math.sin(b), z = -Math.cos(b) * Math.cos(g);
  const up = x * Math.sin(a) + y * Math.cos(a), right = x * Math.cos(a) - y * Math.sin(a);
  return { pitch: deg(Math.atan2(-up, -z)), roll: deg(Math.asin(Math.max(-1, Math.min(1, right)))) };
}
const turn = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

/** 자이로 센서 조작기: 판을 끌거나 방향키로 기울인다. 놓으면 평평해진다. 폰이면 폰을 기울여도 된다 */
export function GyroPad({ part, real }: { part: number; real: boolean }) {
  const api = useWorldApi();
  const running = useViewer((s) => s.running);
  const pointer = useRef<number | null>(null), mounted = useRef(false);
  const [mine, show] = useState<Tilt>({ pitch: 0, roll: 0 });
  const [status, setStatus] = useState<"off" | "waiting" | "on" | "error">("off");
  const active = !real && (status === "waiting" || status === "on");
  const [phone] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches && "DeviceOrientationEvent" in window);
  const value = real ? (api.getState().sim?.inputs.gyro[part] ?? { pitch: 0, roll: 0 }) : mine;
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const tip = useCallback((pitch: number, roll: number) => {
    if (real) return;
    const t = { pitch: clamp(pitch), roll: clamp(roll) };
    setInput(api.getState(), (i) => { i.gyro[part] = t; });
    show(t);
  }, [api, part, real]);

  useEffect(() => {
    if (real || !running) return;
    const held = new Map<string, number>();
    let frame = 0;
    const amount = (key: string, now: number) => (held.has(key) ? KEY_START + ((now - held.get(key)!) / 1000) * KEY_RATE : 0);
    const loop = () => {
      const now = performance.now();
      tip(amount("ArrowUp", now) - amount("ArrowDown", now), amount("ArrowRight", now) - amount("ArrowLeft", now));
      frame = held.size ? requestAnimationFrame(loop) : 0;
    };
    const key = (e: KeyboardEvent) => {
      if (!KEYS.includes(e.key) || e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [role=slider]")) return;
      e.preventDefault();
      if (e.type === "keyup") held.delete(e.key);
      else if (!held.has(e.key)) held.set(e.key, performance.now());
      if (!frame) loop();
    };
    const release = () => { held.clear(); tip(0, 0); };
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", release);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", release);
      release();
    };
  }, [real, running, tip]);

  useEffect(() => {
    if (!active) return;
    let start: Tilt | undefined;
    const again = () => { start = undefined; };
    const timer = window.setTimeout(() => setStatus("error"), 3500);
    const listen = (e: DeviceOrientationEvent) => {
      if (e.gamma === null || e.beta === null) return;
      const now = poseOf(e.beta, e.gamma, window.screen.orientation?.angle ?? 0);
      if (!start) {
        start = now;
        window.clearTimeout(timer);
        setStatus("on");
      }
      if (pointer.current === null) tip(turn(now.pitch - start.pitch), now.roll - start.roll);
    };
    window.addEventListener("deviceorientation", listen);
    // 화면이 돌아가면 그 자세를 다시 평평한 것으로 잡는다
    window.screen.orientation?.addEventListener?.("change", again);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("deviceorientation", listen);
      window.screen.orientation?.removeEventListener?.("change", again);
      tip(0, 0);
    };
  }, [active, tip]);

  const toggle = async () => {
    if (active) { setStatus("off"); return; }
    try {
      const sensor = window.DeviceOrientationEvent as typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };
      if (sensor.requestPermission && (await sensor.requestPermission()) !== "granted") throw new Error("denied");
      if (mounted.current) setStatus("waiting");
    } catch {
      if (mounted.current) setStatus("error");
    }
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    if (pointer.current !== e.pointerId) return;
    const box = e.currentTarget.getBoundingClientRect();
    tip(((box.top + box.height / 2 - e.clientY) / (box.height * 0.36)) * MAX, ((e.clientX - box.left - box.width / 2) / (box.width * 0.36)) * MAX);
  };
  const level = () => { pointer.current = null; tip(0, 0); };
  return (
    <div className="pb-1 text-center">
      <p className="text-xs">{real ? "보드의 자이로 센서" : <>위로 끌면 앞이 들려요<span className="pointer-coarse:hidden"> (방향키도 돼요)</span></>}</p>
      <button
        type="button"
        disabled={real || !running}
        aria-label="기울기 조종판"
        data-testid="gyro-pad"
        className="relative mx-auto my-2 block size-28 touch-none overflow-hidden rounded-full border-4 border-slate-400 bg-[#8a6a4a] outline-none select-none focus-visible:ring-2 focus-visible:ring-[#1d2733]/50"
        onPointerDown={(e) => {
          if (pointer.current !== null) return;
          pointer.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={move}
        onLostPointerCapture={(e) => { if (pointer.current === e.pointerId) level(); }}
        onPointerUp={(e) => { if (pointer.current === e.pointerId) level(); }}
        onPointerCancel={level}
      >
        {/* 비행기 계기판처럼: 앞을 들면 하늘이 넓어진다 */}
        <span className="absolute inset-x-[-50%] top-[-100%] h-[150%] origin-bottom border-b-2 border-white bg-[#5aa9d6]" style={{ transform: `rotate(${-value.roll}deg) translateY(${(value.pitch / MAX) * 36}%)` }} />
        <span className="absolute top-1/2 left-1/2 h-1 w-14 -translate-x-1/2 -translate-y-1/2 rounded bg-orange-500" />
        <span className="absolute top-1/2 left-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-orange-500" />
      </button>
      <span className="font-mono text-xs tabular-nums">앞뒤 {Math.round(value.pitch)}도 · 옆 {Math.round(value.roll)}도</span>
      {!real && phone && (
        <>
          <Button size="sm" variant="outline" className="mt-1.5 h-9 w-full" onClick={() => void toggle()} aria-pressed={active}>{active ? "폰 기울기 끄기" : "폰을 기울여 조종하기"}</Button>
          {status !== "off" && (
            <p className="mt-1 text-xs text-[#5c6875]" role="status">
              {status === "error" ? "이 폰에서는 기울기를 읽을 수 없어요. 판을 끌어 조종해요." : status === "waiting" ? "지금 자세를 재고 있어요" : "지금 자세가 평평한 자세예요. 위쪽을 들면 떠올라요"}
            </p>
          )}
        </>
      )}
    </div>
  );
}
