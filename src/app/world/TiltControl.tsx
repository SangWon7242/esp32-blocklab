import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useViewer } from "../track/wiring3d/store";
import { setInput, useWorldApi } from "./api";

/** 화면에서 땅 쪽을 가리키는 방향 (기기 좌표). 두 자세의 사이각이 곧 기울인 정도다 — 세워 들든 눕혀 들든 같게 잰다 */
const down = (beta: number, gamma: number) => {
  const b = (beta * Math.PI) / 180, g = (gamma * Math.PI) / 180;
  return [Math.cos(b) * Math.sin(g), -Math.sin(b), -Math.cos(b) * Math.cos(g)] as const;
};
/** 이만큼(도) 기울이면 「기울었다」, 이 아래로 돌아오면 「섰다」. 실물 스위치처럼 둘 중 하나다 */
const TIP = 15, BACK = 9;

/** 기울기 스위치 조작기: 누르고 있는 동안 기울인다 (단추 · 스페이스 · 위 방향키), 폰이면 폰을 기울여도 된다 */
export function TiltControl({ part, real }: { part: number; real: boolean }) {
  const api = useWorldApi();
  const running = useViewer((s) => s.running);
  const [held, setHeld] = useState(false);
  const [status, setStatus] = useState<"off" | "waiting" | "on" | "error">("off");
  const active = !real && (status === "waiting" || status === "on");
  const [phone] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches && "DeviceOrientationEvent" in window);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const tip = useCallback((on: boolean) => {
    setInput(api.getState(), (i) => { i.tilted[part] = on; });
    setHeld(on);
  }, [api, part]);

  useEffect(() => {
    if (real || !running) return;
    const key = (e: KeyboardEvent) => {
      if ((e.key !== " " && e.key !== "ArrowUp") || e.altKey || e.metaKey || e.ctrlKey) return;
      // 다른 단추에 초점이 있을 때의 스페이스는 그 단추를 누르는 것이다
      const at = e.target instanceof HTMLElement ? e.target : null;
      if (at?.closest("input, textarea, select, [role=slider]") || (e.key === " " && at?.closest("button, a") && !at.closest("[data-testid=tilt-hold]"))) return;
      e.preventDefault();
      if (!e.repeat) tip(e.type === "keydown");
    };
    const release = () => tip(false);
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", release);
      release();
    };
  }, [real, running, tip]);

  useEffect(() => {
    if (!active) return;
    let start: ReturnType<typeof down> | undefined, on = false;
    const timer = window.setTimeout(() => setStatus("error"), 3500);
    const listen = (e: DeviceOrientationEvent) => {
      if (e.gamma === null || e.beta === null) return;
      const now = down(e.beta, e.gamma);
      if (!start) {
        start = now;
        window.clearTimeout(timer);
        setStatus("on");
      }
      const angle = (Math.acos(Math.max(-1, Math.min(1, start[0] * now[0] + start[1] * now[1] + start[2] * now[2]))) * 180) / Math.PI;
      const next = angle > (on ? BACK : TIP);
      if (next !== on) tip((on = next));
    };
    window.addEventListener("deviceorientation", listen);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("deviceorientation", listen);
      tip(false);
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
  const tilted = real ? api.getState().sim?.inputs.tilted[part] === true : held;
  return (
    <div className="space-y-1.5 pb-1">
      <button
        type="button"
        disabled={real || !running}
        aria-pressed={tilted}
        data-testid="tilt-hold"
        className="h-14 w-full touch-none rounded-lg border-2 border-[#1d2733] text-base font-semibold outline-none select-none focus-visible:ring-2 focus-visible:ring-[#1d2733]/50 aria-pressed:bg-[#1d2733] aria-pressed:text-white disabled:border-black/20"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); tip(true); }}
        onPointerUp={() => tip(false)}
        onPointerCancel={() => tip(false)}
        onLostPointerCapture={() => tip(false)}
        onContextMenu={(e) => e.preventDefault()}
      >
        {tilted ? "기울었어요 (1)" : real ? "서 있어요 (0)" : "꾹 눌러 기울이기"}
      </button>
      {!real && !phone && <p className="text-xs text-[#5c6875]">스페이스 또는 ↑ 키로도 돼요</p>}
      {!real && phone && (
        <>
          <Button size="sm" variant="outline" className="h-9 w-full" onClick={() => void toggle()} aria-pressed={active}>{active ? "폰 기울기 끄기" : "폰을 기울여 조종하기"}</Button>
          {status !== "off" && (
            <p className="text-xs text-[#5c6875]" role="status">
              {status === "error" ? "이 폰에서는 기울기를 읽을 수 없어요. 단추로 조종해요." : status === "waiting" ? "지금 자세를 재고 있어요" : "지금 자세에서 기울이면 떠올라요"}
            </p>
          )}
        </>
      )}
    </div>
  );
}
