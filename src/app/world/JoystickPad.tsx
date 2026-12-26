import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useWorldApi, setInput } from "./api";
import { useViewer } from "../track/wiring3d/store";

export function JoystickPad({ part, real }: { part: number; real: boolean }) {
  const api = useWorldApi();
  const running = useViewer((s) => s.running);
  const pointer = useRef<number | null>(null);
  const [position, show] = useState({ x: 0, y: 0 });
  const input = api.getState().sim?.inputs.joy[part];
  const value = real ? (input ?? { x: 0, y: 0 }) : position;
  const update = (x: number, y: number) => {
    if (real) return;
    const r = Math.max(1, Math.hypot(x, y));
    const pos = { x: x / r, y: y / r };
    setInput(api.getState(), (i) => {
      i.joy[part] = { ...pos, pressed: false };
    });
    show(pos);
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    if (pointer.current !== e.pointerId) return;
    const box = e.currentTarget.getBoundingClientRect();
    update((e.clientX - box.left - box.width / 2) / (box.width * 0.36), (e.clientY - box.top - box.height / 2) / (box.height * 0.36));
  };
  const center = () => {
    pointer.current = null;
    update(0, 0);
  };
  useEffect(() => {
    if (real) return;
    const keys = new Set<string>();
    const release = () => {
      keys.clear();
      center();
    };
    const key = (e: KeyboardEvent) => {
      if (!running || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key) || e.altKey || e.metaKey || e.ctrlKey)
        return;
      e.preventDefault();
      if (e.type === "keydown") keys.add(e.key);
      else keys.delete(e.key);
      update(
        Number(keys.has("ArrowRight")) - Number(keys.has("ArrowLeft")),
        Number(keys.has("ArrowDown")) - Number(keys.has("ArrowUp")),
      );
    };
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", release);
      release();
    };
  }, [api, part, real, running]);
  return (
    <div className="text-center">
      <p className="text-xs">{real ? "보드 조이스틱" : <>원을 끌어 운전해요<span className="pointer-coarse:hidden"> (방향키도 돼요)</span></>}</p>
      <button
        type="button"
        disabled={real || !running}
        aria-label="주행 조이스틱"
        data-testid="drive-pad"
        className="relative mx-auto my-2 block size-28 touch-none select-none rounded-full border-4 border-slate-400 bg-slate-800 text-white"
        onPointerDown={(e) => {
          if (pointer.current !== null) return;
          pointer.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={move}
        onLostPointerCapture={(e) => {
          if (pointer.current === e.pointerId) center();
        }}
        onPointerUp={(e) => {
          if (pointer.current === e.pointerId) center();
        }}
        onPointerCancel={center}
      >
        <span className="absolute inset-x-0 top-0">▲</span>
        <span className="absolute inset-x-0 bottom-0">▼</span>
        <span className="absolute inset-y-0 left-1 flex items-center">◀</span>
        <span className="absolute inset-y-0 right-1 flex items-center">▶</span>
        <span
          className="absolute size-9 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-orange-500 shadow-lg"
          style={{ left: 50 + 36 * value.x + "%", top: 50 + 36 * value.y + "%" }}
        />
      </button>
      <span className="font-mono text-xs">
        X {Math.round(value.x * 100)}% · Y {Math.round(value.y * 100)}%
      </span>
    </div>
  );
}
