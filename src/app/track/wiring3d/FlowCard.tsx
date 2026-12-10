import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, X as XIcon } from "lucide-react";
import type { Scene3D } from "@/track/wiring3d";
import { readFlow } from "@/track/sim/flow";
import { cn } from "@/lib/utils";
import { ROLE_COLOR } from "./flowMarks";
import { saveFlowPref, useViewer } from "./store";

/**
 * 신호 흐름 카드: ① 전원 → ② 입력 → ③ 출력 → ④ GND 차례와, 차례마다 전기가 지나는 길(「io26 → 저항 → LED 긴 다리」).
 * 3D 의 화살표 · 번호표 · 알갱이와 같은 색 · 같은 번호. 줄에 마우스를 올리면 그 차례의 선만 또렷해진다.
 */
export function FlowCard({ scene }: { scene: Scene3D }) {
  const { steps } = useMemo(() => readFlow(scene), [scene]);
  const now = useViewer((s) => s.flowStep);
  const focus = useViewer((s) => s.flowFocus);
  const set = useViewer((s) => s.set);
  const invalidate = useViewer((s) => s.invalidate);
  const [open, setOpen] = useState(true);
  if (steps.length === 0) return null;
  const pick = (n: number | null) => { set({ flowFocus: n }); invalidate(); };
  return (
    <div className="absolute top-12 left-2 z-10 hidden w-64 overflow-hidden rounded-xl border bg-[#fffcf8]/97 text-[#0f2239] shadow-[0_3px_0_rgba(15,34,57,0.18)] sm:block" data-testid="wiring-3d-flow" onPointerLeave={() => pick(null)}>
      <div className="flex items-center gap-1.5 border-b px-3 py-1.5 text-xs font-bold">
        <button type="button" className="-ml-1 flex items-center gap-1 rounded-md px-1 outline-none hover:bg-neutral-100 focus-visible:ring-3 focus-visible:ring-ring/60" aria-expanded={open} onClick={() => setOpen((v) => !v)} data-testid="wiring-3d-flow-fold">
          <ChevronDown className={cn("size-3.5 transition-transform", !open && "-rotate-90")} />신호 흐름
        </button>
        <span className="font-normal text-[#5b6168]">번호 차례대로 흘러요</span>
        <button type="button" className="ml-auto -mr-1 rounded-md p-0.5 text-[#5b6168] outline-none hover:bg-neutral-100 focus-visible:ring-3 focus-visible:ring-ring/60" aria-label="신호 흐름 끄기"
          onClick={() => { saveFlowPref(false); set({ flow: false, flowFocus: null }); invalidate(); }}>
          <XIcon className="size-3.5" />
        </button>
      </div>
      {open && <ol className="max-h-[min(22rem,45vh)] overflow-y-auto px-1.5 py-1.5">
        {steps.map((s, i) => (
          <li key={s.step}
            className={cn("rounded-lg px-1.5 py-1 transition-colors", (focus ?? now) === s.step && "bg-[#f1ece2]")}
            data-testid={`wiring-3d-flow-step-${s.step}`} data-role={s.role} data-active={now === s.step}
            onPointerEnter={() => pick(s.step)} onFocus={() => pick(s.step)} tabIndex={0}>
            <div className="flex items-center gap-1.5 text-[0.8rem] font-semibold">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full text-[0.7rem] font-bold text-white ring-2 ring-white" style={{ background: ROLE_COLOR[s.role] }}>{s.step}</span>
              {s.title}
              {i < steps.length - 1 && <ChevronRight className="ml-auto size-3.5 text-[#adb5bd]" />}
            </div>
            <ul className="mt-0.5 space-y-px pl-[1.6rem] text-[0.72rem] leading-snug text-[#3d4650]">
              {s.lines.map((l) => <li key={l}>{l}</li>)}
            </ul>
          </li>
        ))}
      </ol>}
    </div>
  );
}
