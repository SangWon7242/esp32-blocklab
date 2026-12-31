import { useState } from "react";
import { Camera, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { WorldRuntime } from "../track/wiring3d/store";
import type { CameraShot } from "./api";

/** 시점 단추: 지금 시점과, 누르면 갈 다음 시점을 함께 보여 준다 (예: 현장 → 작품 확대) */
export function ShotControl({ shots, current, onNext }: { shots: CameraShot[]; current: string; onNext(): void }) {
  const at = shots.findIndex((s) => s.name === current);
  const next = at >= 0 && shots.length > 1 ? shots[(at + 1) % shots.length].name : "";
  return (
    <Button
      size="sm"
      variant="outline"
      className="h-9 min-w-0 shrink touch-manipulation gap-1.5 bg-white/92"
      onClick={onNext}
      data-testid="world-shot"
      title="다음 시점 (V) · 처음 시점 (R)"
      aria-label={next ? `시점 바꾸기: 지금 ${current}, 다음 ${next}` : "시점 바꾸기"}
    >
      <Camera className="size-3.5 shrink-0" />
      <span className="shrink-0 font-semibold">
        <span className="font-normal text-[#5c6875] max-sm:hidden">지금 </span>
        {current || "시점"}
      </span>
      {next && (
        <span className="min-w-0 truncate font-normal text-[#5c6875]">
          → <span className="max-sm:hidden">다음 </span>
          {next}
        </span>
      )}
    </Button>
  );
}

/** 낮/밤 단추: 배경의 밝기만 바꾼다. 센서 입력은 건드리지 않는다 */
export function NightToggle({ runtime }: { runtime: WorldRuntime }) {
  const [night, setNight] = useState(false);
  const toggle = () => {
    runtime.facts.night = night ? 0 : 0.84;
    setNight(!night);
  };
  const label = night ? "지금 밤, 낮으로 바꾸기" : "지금 낮, 밤으로 바꾸기";
  return (
    <Button
      size="sm"
      variant="outline"
      className="h-9 min-w-9 shrink-0 touch-manipulation bg-white/92"
      onClick={toggle}
      aria-label={label}
      title={label}
      data-testid="world-night"
    >
      {night ? <Moon className="size-3.5" /> : <Sun className="size-3.5" />}
      <span className="max-sm:hidden">{night ? "밤" : "낮"}</span>
    </Button>
  );
}
