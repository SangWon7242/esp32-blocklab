import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { parseProjectId } from "@/track/projects/recipe";
import { projectScene } from "@/track/projects/scene";
import { projectBehavior, projectDevices } from "@/track/projects/sim";
import { realPlan } from "@/track/projects/real";
import { listenTelemetry } from "@/device/telemetry";
import type { Behavior, Inputs } from "@/track/sim/engine";
import { pyBehavior, pysimSupported, type PyError, type PyState } from "@/pysim";
import { usePhoneControl } from "./ProjectPhone";

const Wiring3DView = lazy(() => import("../wiring3d/Wiring3DView").then((m) => ({ default: m.Wiring3DView })));

type Props = {
  chapterId: string;
  /** 작업대에 꽉 채워 그린다 (부모가 relative 이고 높이가 정해져 있어야 한다) */
  stage?: boolean;
  /** 위 단추 줄에 더 놓을 것 */
  toolbar?: ReactNode;
  /** 3D 를 그리지 못하는 기기 */
  onUnsupported?(): void;
  /**
   * 실물 따라가기: 이 화면에서 보드에 코드를 실행하면(편집기 옆에 있을 때) 모형이 실물을 따라 움직인다.
   * 보드가 값을 보내는 동안 「실물을 따라가는 중」 을 보여 준다.
   */
  follow?: boolean;
  /** 안내 칸처럼 좁은 자리: 낮게 그린다 */
  compact?: boolean;
  /**
   * 편집기에 지금 있는 코드 (편집기 옆에 있을 때). 주면 모형이 완성 예시 대신 이 코드를 그대로 돌려 움직인다 (src/pysim).
   * 비어 있거나 이 기기에서 인터프리터를 쓸 수 없으면 완성 예시로 움직인다. 어느 쪽으로 움직이는지 모형 위에 한 줄로 알린다.
   */
  code?: string;
  /** 처음 보여 줄 보기. 안 주면 회로 (체험 월드는 현장 모형부터 연다) */
  start?: "site" | "circuit";
  /** 열자마자 실행한다 (전체 화면 현장 모형) */
  autoRun?: boolean;
};

/**
 * 자율 프로젝트의 3D 시뮬레이션.
 *   회로 — 내가 고른 모듈이 확장 보드에 선으로 이어진 모습 그대로. 모듈을 직접 만지면(버튼 누르기 · 센서 가리기 · 카드 대기 …)
 *          코드와 같은 규칙으로 움직이는 모듈(LED · 서보 · 팬 · 화면 …)이 따라 움직인다.
 *   현장 — 같은 프로젝트가 생활 속에서 쓰이는 모습 (문 · 화분 · 가로등 …).
 * 기준 숫자는 화면의 기준 칸에서 바꿔 볼 수 있다 (완성 예시로 움직일 때 — 내 코드로 움직일 때는 코드의 숫자를 고친다).
 */
export function ProjectSim({ chapterId, stage, toolbar, onUnsupported, follow, compact, code, start = "circuit", autoRun = false }: Props) {
  // 조합은 id 가 같으면 같은 객체로 (시뮬레이션 · 장면이 화면을 다시 그릴 때마다 새로 지어지지 않게)
  const recipe = useMemo(() => parseProjectId(chapterId), [chapterId]);
  const [thresholds, setThresholds] = useState<Record<string, number>>({});
  const [forId, setForId] = useState(chapterId);
  if (forId !== chapterId) { setForId(chapterId); setThresholds({}); }
  const scene = useMemo(() => (recipe ? projectScene(recipe) : null), [recipe]);
  // 실물 따라가기: 보드가 보낸 값 → 모형의 세상(live.apply) · 실물의 움직이는 부품이 켜졌는지(real)
  const real = useRef<boolean | null>(null);
  const listeners = useRef(new Set<(apply: (inputs: Inputs) => void) => void>());
  const live = useMemo(() => ({
    subscribe(listener: (apply: (inputs: Inputs) => void) => void) {
      listeners.current.add(listener);
      return () => { listeners.current.delete(listener); };
    },
  }), []);
  const [following, setFollowing] = useState(false);
  const thresholdsRef = useRef(thresholds);
  thresholdsRef.current = thresholds;
  useEffect(() => {
    if (!follow || !recipe || !scene) return;
    const plan = realPlan(recipe, scene.index, { get thresholds() { return thresholdsRef.current; } });
    if (!plan.exprs.length) return;
    const stop = listenTelemetry({
      exprs: plan.exprs,
      onFrame(frame) {
        setFollowing(true);
        for (const listener of listeners.current) listener((inputs) => { real.current = plan.apply(frame, inputs); });
      },
      onEnd() { real.current = null; setFollowing(false); },
      demo: (t) => plan.demo(t),
    });
    return () => { stop(); real.current = null; setFollowing(false); };
  }, [follow, recipe, scene]);
  // 폰으로 조작하기: 폰이 보낸 값도 같은 길(live)로 모형의 세상에 들어간다
  const emit = useCallback((apply: (inputs: Inputs) => void) => { for (const listener of listeners.current) listener(apply); }, []);
  const phone = usePhoneControl({ chapterId, recipe, part: scene?.index ?? null, emit, enabled: !compact });
  const onSet = phone.onSet;
  // 내 코드로 움직이기: 코드는 실행을 누를 때 읽는다 (글자를 칠 때마다 모형을 새로 짓지 않게 ref 로)
  const codeRef = useRef(code);
  codeRef.current = code;
  const hasCode = Boolean(code?.trim());
  const [py, setPy] = useState<{ state: PyState; error?: PyError }>({ state: "idle" });
  /** 안내 줄에 코드가 쓴 핀 값을 적어 둔다 (data-out="26:1 …", 화면 시험이 본다). 다시 그리지 않게 DOM 에 바로 */
  const sourceEl = useRef<HTMLParagraphElement>(null);
  const out = useRef<Record<number, number>>({});
  // 내 코드로 돌 때 폰에 알릴 「켜졌어요」: 움직이는 부품의 핀 가운데 하나라도 1 이면 켜진 것 (서보 · 화면처럼 0 · 1 을 쓰지 않는 부품은 알 수 없다)
  const outPins = useMemo(() => (recipe ? recipe.outputs.flatMap((x) => Object.values(recipe.pins.get(x.id) ?? {})) : []), [recipe]);
  const made = useMemo(() => {
    if (!recipe) return null;
    const example = projectBehavior(recipe, { thresholds, real: () => real.current, onSet });
    if (!hasCode || !pysimSupported()) return { rig: { behavior: example, start, live }, mine: null };
    const mine = pyBehavior(() => codeRef.current ?? "", {
      devices: projectDevices(recipe),
      fallback: example,
      onState: (state, error) => {
        if (state === "loading") {
          out.current = {};
          sourceEl.current?.removeAttribute("data-out");
        }
        setPy({ state, error });
      },
      onWrite: (pin, value) => {
        if (out.current[pin] === value) return;
        out.current[pin] = value;
        if (outPins.includes(pin)) onSet(outPins.some((p) => out.current[p] === 1));
        sourceEl.current?.setAttribute("data-out", Object.entries(out.current).map(([k, v]) => `${k}:${v}`).join(" "));
      },
    });
    // 보드에서 코드를 실행하는 동안에는 실물이 이긴다 (실물 따라가기)
    const behavior: Behavior = (b) => (real.current !== null ? example(b) : mine(b));
    return { rig: { behavior, start, live }, mine };
  }, [recipe, thresholds, live, onSet, hasCode, outPins, start]);
  const mine = made?.mine ?? null;
  useEffect(() => {
    setPy({ state: "idle" });
    return () => mine?.dispose();
  }, [mine]);
  const rig = made?.rig ?? null;
  if (!recipe || !rig || !scene) return null;
  const byCode = mine !== null && py.state !== "fallback";
  const knobs = byCode ? [] : recipe.inputs.filter((i) => i.threshold);
  const bar = knobs.length > 0 && (
    <div className={cn("flex flex-wrap items-center gap-1.5", stage ? "absolute right-2 bottom-14 z-10 max-w-[calc(100%-1rem)] justify-end" : "mb-2")} data-testid="project-thresholds">
      {knobs.map((i) => (
        <label key={i.id} className="inline-flex h-9 items-center gap-1.5 rounded-lg border bg-background/95 px-2 text-sm shadow-xs" title="코드의 기준 숫자를 바꾸면 어떻게 달라지는지 미리 봐요. 바꾸면 처음부터 다시 실행해요.">
          <span className="text-muted-foreground">{i.name} 기준</span>
          <input
            type="number"
            inputMode="numeric"
            value={thresholds[i.id] ?? i.threshold!.value}
            onChange={(e) => { const v = Number(e.target.value); if (e.target.value !== "" && Number.isFinite(v)) setThresholds((t) => ({ ...t, [i.id]: v })); }}
            className="h-7 w-16 rounded border bg-background px-1 text-right font-mono tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
            aria-label={`${i.name} 기준 숫자`}
            data-testid={`project-threshold-${i.id}`}
          />
          {i.threshold!.unit && <span className="text-muted-foreground">{i.threshold!.unit}</span>}
        </label>
      ))}
    </div>
  );
  const followNote = follow && (
    <p className="mb-2 text-sm leading-relaxed break-keep text-muted-foreground" data-testid="project-follow" data-following={following ? "true" : "false"} aria-live="polite">
      {following
        ? <><span className="mr-1.5 inline-block size-2 rounded-full bg-emerald-500 align-middle" />실물을 따라가는 중이에요. 진짜 부품을 만지면 모형도 같이 움직여요.</>
        : "보드를 연결하고 「실행」 하면, 진짜 부품이 움직이는 대로 이 모형이 따라 움직여요."}
    </p>
  );
  // 편집기 옆에서만: 모형이 무엇으로 움직이는지 한 줄
  const sourceNote = code !== undefined && !following && (
    <p ref={sourceEl} className="mb-2 text-sm leading-relaxed break-keep text-muted-foreground" data-testid="project-sim-source" data-source={byCode ? "code" : "example"} data-state={byCode ? py.state : undefined} aria-live="polite">
      {!byCode
        ? "완성 예시로 움직여요."
        : py.state === "error"
          ? (py.error?.say.join(" ") ?? "내 코드가 멈췄어요.")
          : py.state === "done"
            ? "내 코드가 끝까지 실행되고 끝났어요. 계속 움직이게 하려면 반복 안에 넣어요."
            : "지금 편집기의 내 코드로 움직여요."}
    </p>
  );
  return (
    <>
      {!stage && followNote}
      {!stage && sourceNote}
      {!stage && bar}
      <Suspense fallback={<p className={stage ? "absolute inset-0 flex items-center justify-center gap-2 text-sm text-muted-foreground" : "flex h-40 items-center justify-center gap-2 text-sm text-muted-foreground"}><Loader2 className="size-4 animate-spin" />모형을 준비하고 있어요</p>}>
        <Wiring3DView scene={scene} chapterId={chapterId} rig={rig} stage={stage} large={!stage && !compact} toolbar={<>{toolbar}{phone.node}</>} onUnsupported={onUnsupported} runLabel={byCode ? "내 코드 실행" : undefined} autoRun={autoRun} />
      </Suspense>
      {stage && bar}
    </>
  );
}
