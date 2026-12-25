import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { newPhoneDevice, parsePhoneState, phoneControls, type PhoneControl, type PhoneMessage } from "@/track/projects/phone";
import { parseProjectId } from "@/track/projects/recipe";

/*
 * 폰으로 조작하기 (폰 쪽 화면). 로그인 없이 열리고, 프로젝트 이름과 조작 칸만 보인다 — 학생 이름 · 코드 · 기록은 오지 않는다.
 * 호스트가 이 화면을 그리고, send 로 받은 것을 화면(노트북)으로 넘겨 준다.
 */

export type ProjectPhoneViewProps = {
  /** 프로젝트 id (mix-…) */
  chapterId: string;
  /** 조작 하나를 화면으로 보낸다 */
  send(message: PhoneMessage): void;
  /** 화면이 알려 준 것 ({ o: 0 | 1 } — 움직이는 부품이 켜졌는지). 없으면 그 줄을 그리지 않는다 */
  state?: unknown;
  /** 연결이 끝났다 (시간이 지났거나 화면에서 끊음) */
  ended?: boolean;
  /** 이 폰의 이름표. 안 주면 탭에 남겨 둔 것을 쓴다 (새로 고쳐도 같은 폰으로 알아보게) */
  device?: string;
};

const DEVICE_KEY = "esp32-blocklab:phone-device";

/** 이 탭의 이름표: 새로 고쳐도 같다 (화면은 처음 이어진 폰 한 대만 받는다). 저장소를 못 쓰면 그때그때 새로 */
function tabDevice(): string {
  try {
    const kept = sessionStorage.getItem(DEVICE_KEY);
    if (kept && /^[a-z0-9]{8,32}$/.test(kept)) return kept;
    const made = newPhoneDevice();
    sessionStorage.setItem(DEVICE_KEY, made);
    return made;
  } catch {
    return newPhoneDevice();
  }
}

/** 밀어서 보내는 값은 이 간격(ms)보다 자주 보내지 않는다 */
const SLIDE_MS = 80;

export function ProjectPhoneView({ chapterId, send, state, ended, device: given }: ProjectPhoneViewProps) {
  const recipe = useMemo(() => parseProjectId(chapterId), [chapterId]);
  const controls = useMemo(() => (recipe ? phoneControls(recipe) : []), [recipe]);
  const [device] = useState(() => given ?? tabDevice());
  const sendRef = useRef(send);
  sendRef.current = send;
  // 이어지자마자 처음 값을 보낸다: 화면이 폰을 알아보고, 폰과 모형의 값이 같아진다
  useEffect(() => {
    if (ended) return;
    for (const c of controls) sendRef.current({ c: c.id, v: c.kind === "range" ? c.start : 0, d: device });
  }, [controls, device, ended]);
  const shown = parsePhoneState(state);

  if (!recipe) {
    return <Frame><p className="text-base">주소가 올바르지 않아요. 화면의 QR 을 다시 찍어 주세요.</p></Frame>;
  }
  const outputs = recipe.outputs.map((x) => x.name).join(" · ");
  return (
    <Frame>
      <header className="space-y-1">
        <p className="text-sm text-muted-foreground">폰으로 조작하기</p>
        <h1 className="text-xl leading-snug font-bold break-keep">{recipe.title}</h1>
      </header>
      {ended ? (
        <p className="rounded-lg border p-4 text-base leading-relaxed break-keep" role="status" data-testid="phone-ended">
          연결이 끝났어요. 더 하려면 화면에서 「폰으로 조작」 을 다시 눌러 새 QR 을 찍어 주세요.
        </p>
      ) : (
        <>
          <p className="text-base leading-relaxed break-keep text-muted-foreground">여기서 값을 바꾸면 큰 화면의 모형이 따라 움직여요.</p>
          <div className="space-y-3" data-testid="phone-controls">
            {controls.map((c) => <Control key={c.id} control={c} onValue={(v) => sendRef.current({ c: c.id, v, d: device })} />)}
          </div>
          {shown && (
            <p className="rounded-lg border p-4 text-base" role="status" aria-live="polite" data-testid="phone-state" data-on={shown.o ? "true" : "false"}>
              <span className={cn("mr-2 inline-block size-2.5 rounded-full align-middle", shown.o ? "bg-emerald-500" : "bg-muted-foreground/40")} />
              {outputs} — <strong>{shown.o ? "켜졌어요" : "꺼져 있어요"}</strong>
            </p>
          )}
        </>
      )}
    </Frame>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  // 라이브러리 CSS 는 .blocklab 아래에서만 작동한다 (호스트의 폰 화면에는 Provider 가 없다)
  return (
    <div className="blocklab">
      <main className="mx-auto min-h-dvh max-w-md space-y-4 bg-background p-4 text-foreground" data-testid="project-phone-view">{children}</main>
    </div>
  );
}

function Control({ control: c, onValue }: { control: PhoneControl; onValue(v: number): void }) {
  const [value, setValue] = useState(c.kind === "range" ? c.start : 0);
  const last = useRef(0);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (pending.current) clearTimeout(pending.current); }, []);
  const set = (v: number) => {
    setValue(v);
    onValue(v);
  };
  if (c.kind === "range") {
    // 미는 동안에는 SLIDE_MS 마다 한 번만, 마지막 값은 꼭 보낸다
    const slide = (v: number) => {
      setValue(v);
      if (pending.current) clearTimeout(pending.current);
      const wait = SLIDE_MS - (Date.now() - last.current);
      const fire = () => { last.current = Date.now(); pending.current = null; onValue(v); };
      if (wait <= 0) fire();
      else pending.current = setTimeout(fire, wait);
    };
    return (
      <label className="block rounded-lg border p-4" data-testid={`phone-control-${c.id}`}>
        <span className="flex items-baseline justify-between gap-2">
          <span className="text-base font-semibold">{c.label}</span>
          <span className="font-mono text-lg tabular-nums">{value}<span className="ml-0.5 text-sm text-muted-foreground">{c.unit}</span></span>
        </span>
        <input type="range" min={c.min} max={c.max} step={c.step} value={value} onChange={(e) => slide(Number(e.target.value))} className="mt-3 h-8 w-full accent-foreground" aria-label={c.label} />
        <span className="mt-1 block text-sm leading-relaxed break-keep text-muted-foreground">{c.hint}</span>
      </label>
    );
  }
  const pressed = value === 1;
  const common = "w-full rounded-lg border px-4 py-5 text-lg font-semibold select-none touch-manipulation transition-colors";
  return (
    <div className="space-y-1" data-testid={`phone-control-${c.id}`}>
      {c.kind === "hold" ? (
        <button
          type="button"
          className={cn(common, pressed ? "border-foreground bg-foreground text-background" : "bg-background")}
          aria-pressed={pressed}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); set(1); }}
          onPointerUp={() => set(0)}
          onPointerCancel={() => set(0)}
          onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) set(1); }}
          onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") set(0); }}
          onContextMenu={(e) => e.preventDefault()}
        >
          {c.label}
        </button>
      ) : c.kind === "switch" ? (
        <button type="button" className={cn(common, pressed ? "border-foreground bg-foreground text-background" : "bg-background")} aria-pressed={pressed} onClick={() => set(pressed ? 0 : 1)}>
          {c.label}
        </button>
      ) : (
        <button type="button" className={cn(common, "bg-background active:bg-foreground active:text-background")} onClick={() => onValue(1)}>
          {c.label}
        </button>
      )}
      <p className="px-1 text-sm leading-relaxed break-keep text-muted-foreground">{c.hint}</p>
    </div>
  );
}
