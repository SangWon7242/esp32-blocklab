import { OledArcade, isArcadeLesson } from "./OledArcade";
import { isField } from "@/track/world/field";
import { pads } from "@/track/world/fieldInputs";
import { useBuzzerSound } from "../track/wiring3d/useBuzzerSound";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "zustand";
import { Bug, ChevronDown, ChevronUp, Code2, Lightbulb, OctagonX, Play, Plug, RotateCcw, Square, Volume2, VolumeX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getChapter } from "@/track/content";
import { parseProjectId } from "@/track/projects/recipe";
import { MissionEngine, missionsFor, type MissionState } from "@/track/world/mission";
import { worldFor } from "@/track/world/registry";
import { parseWorldLine, worldLinkEmit } from "@/device/worldLink";
import { useRunner } from "../lab/runner";
import { createViewerStore, ViewerContext, type ViewerState, type WorldRuntime } from "../track/wiring3d/store";
import type { WorldDef } from "./api";
import { boardLine, OBSERVED } from "./boardLine";
import { useBoardStop } from "./boardStop";
import { useHardwareBridge } from "./bridge";
import { DebugPanel, type DebugSnapshot } from "./DebugPanel";
import { LegacyStage } from "./LegacyStage";
import { useWorldDevices, useWorldSim, type RunMode } from "./runtime";
import { SensorPanel, sensorPanelDevices } from "./SensorPanel";
import { useWorldScreen } from "./screen";
import { NightToggle, ShotControl } from "./ShotControls";
import { WorldCanvas } from "./WorldCanvas";
import { loadWorld } from "./worlds";

/*
 * 체험 월드의 틀: 화면 전체를 덮는 층 위에 3D 무대와 글자(HUD)를 올린다.
 * 밑에 깔린 화면(수업 · 편집기 · 보드 연결)은 그대로 살아 있다 — 길을 바꾸지 않으므로 코드 · 연결 · 실행이 초기화되지 않는다.
 * 허브의 안내(선생님 도움 · 함께 고치기 동의, z 60)가 가려지지 않게 z 50 에 둔다.
 *
 * 무엇으로 움직이는가 (모드):
 *   완성 예시 — 그 수업의 완성 코드가 하는 일 (화면 속 보드)
 *   내 코드   — 편집기의 지금 코드를 화면 속 보드에서 실행
 *   실제 보드 — 편집기가 보드에서 실행하는 동안, 보드가 보내는 핀 · 센서 값을 그대로 따라간다
 * 월드에 들어오는 것만으로는 실제 보드에 아무것도 보내지 않는다. 실제 장치는 학생이 실행을 눌렀을 때만 움직인다.
 */

export type WorldShellProps = { chapterId: string; onExit(): void };

const MODE_NAME: Record<RunMode, string> = { example: "완성 예시", code: "내 코드", real: "실제 보드" };
const BOARD_TEXT: Record<string, string> = { disconnected: "보드 연결 안 됨", connecting: "보드에 연결하는 중", connected: "보드 연결됨", running: "보드에서 실행 중", saving: "보드에 저장하는 중" };

type Hud = { hint: string | null; readings: [string, string][]; mission: MissionState | null; shot: string; banner: string; bannerSub: string; again: boolean };
const EMPTY_SNAP: DebugSnapshot = { entries: [], recent: [], now: 0, lines: 0, gaps: 0, fps: 0, quality: 0 };

function SoundControl({ running }: { running: boolean }) {
  const [enabled, setEnabled] = useState(false);
  useBuzzerSound(enabled && running);
  return <Button size="sm" variant="outline" className="h-9 bg-white/92" aria-pressed={enabled} onClick={()=>setEnabled(!enabled)} aria-label={enabled ? "소리 끄기" : "소리 켜기"}>
    {enabled ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}<span className="max-sm:hidden">{enabled ? "소리 끄기" : "소리 켜기"}</span>
  </Button>;
}

export function WorldShell({ chapterId, onExit }: WorldShellProps) {
  const worldId = worldFor(chapterId);
  return worldId ? <DedicatedWorld key={chapterId} chapterId={chapterId} onExit={onExit} /> : <LegacyStage chapterId={chapterId} onExit={onExit} />;
}

function DedicatedWorld({ chapterId, onExit }: WorldShellProps) {
  const [store] = useState(createViewerStore);
  const runtime = useMemo<WorldRuntime>(() => ({ mode: "example", real: false, measured: null, run: 0, facts: {}, hint: null, use: null, fps: 0, quality: 0, cam: null }), []);
  const worldId = worldFor(chapterId);
  const [def, setDef] = useState<WorldDef | null>(null);
  useEffect(() => {
    let alive = true;
    setDef(null);
    if (worldId) void loadWorld(worldId).then((d) => { if (alive) setDef(d); });
    return () => { alive = false; };
  }, [worldId]);

  const runner = useRunner();
  const runnerRef = useRef(runner);
  runnerRef.current = runner;
  const getCode = useCallback(() => runnerRef.current?.getCode(), []);
  const devices = useWorldDevices(chapterId);
  const arcade = isArcadeLesson(chapterId);
  const [screen, setScreen] = useState<"game" | "raw" | "world">(arcade ? "game" : "world");
  const [drawer, setDrawer] = useState(false);
  const hasOled = devices?.some(d => d.kind === "oled");
  const oled = hasOled && screen !== "world";
  // 모드는 엔진이 쥔다. 다리는 그 모드를 보고 듣는다 — 거울 동작은 다리가 준다
  const [mode, setMode] = useState<RunMode>("example");
  const bridge = useHardwareBridge(store, devices, mode);
  const sim = useWorldSim(store, chapterId, runtime, devices, mode, { code: runner ? getCode : undefined, mirror: bridge.real?.behavior ?? null });
  const real = mode === "real";

  // 개발 서버에서만: 시험 · 화면 찍기 스크립트가 장면 상태를 들여다보고 바꿀 수 있게
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __world?: unknown };
    // link: 실제 보드 없이 보드의 줄을 흉내 내어 넣는다 (시험용 — 실제 보드 모드를 켜고 start → line → end)
    w.__world = { store, runtime, bridge, setMode, link: worldLinkEmit, parse: parseWorldLine };
    return () => { delete w.__world; };
  }, [store, runtime, bridge]);

  const title = useMemo(() => parseProjectId(chapterId)?.title ?? getChapter(chapterId)?.title ?? "", [chapterId]);
  const engine = useMemo(() => new MissionEngine(missionsFor(def?.deviceMissions?.(devices ?? []) ?? def?.missions ?? [], (devices ?? []).map((d) => d.kind))), [def, devices]);
  // 돌고 있는지는 뷰어 상태 하나만 본다 (화면 단추와 시뮬레이션이 어긋나지 않게)
  const running = useStore(store, (v) => v.running);
  const [hud, setHud] = useState<Hud>({ hint: null, readings: [], mission: null, shot: "", banner: "", bannerSub: "", again: false });
  const [snap, setSnap] = useState<DebugSnapshot>(EMPTY_SNAP);
  // 좁은 화면(폰)에서는 미션 카드가 장면의 절반을 가리므로 접어서 시작한다 (제목 줄을 누르면 펴진다)
  const [missionOpen, setMissionOpen] = useState(() => typeof window === "undefined" || window.innerWidth >= 640);
  const [debug, setDebug] = useState(false);
  // 코드 보기: 편집기의 지금 코드를 월드 옆에 읽기 전용으로 (열 때의 코드 — 고치려면 나가서 편집기에서)
  const [codeView, setCodeView] = useState<string | null>(null);
  const debugRef = useRef(debug);
  debugRef.current = debug;
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const { beginVirtual } = bridge, { run: runSim } = sim;
  const runVirtual = useCallback((on: boolean) => {
    if (on) { beginVirtual(); engine.restart(); runtime.run += 1; }
    runSim(on);
  }, [runSim, engine, beginVirtual, runtime]);
  // 월드에 들어오면 화면 속 보드가 바로 움직인다 (완성 예시). 실제 보드는 건드리지 않는다
  const started = useRef(false);
  useEffect(() => {
    if (!devices || !def || started.current) return;
    started.current = true;
    // 버튼 대기 없이 바로 시작하는 예시는 준비 화면에서 출발한다.
    if (chapterId === "41-bomb-game" || chapterId === "48-rhythm-game") return;
    // 그 사이에 모드를 바꿨으면 시작하지 않는다 (내 코드 · 실제 보드는 학생이 실행을 눌러야 움직인다)
    const id = window.setTimeout(() => { if (modeRef.current === "example") runVirtual(true); }, 60);
    return () => window.clearTimeout(id);
  }, [devices, def, runVirtual, chapterId]);
  const { stop, boardRunning, stopBoard, clearStop } = useBoardStop(runner);
  // 모드를 바꾸면 멈춘 채로 시작하고, 미션도 처음부터 판정한다 (완성 예시로 낸 성공이 내 코드 · 실제 보드의 결과처럼 남지 않게).
  // 보드가 도는 동안에는 실제 보드 모드를 떠날 수 없다 — 멈춤 · 비상 정지와 보드 상태가 화면에서 사라지면 안 된다
  const locked = real && boardRunning;
  const pick = (next: RunMode) => { if (next !== mode && !locked) { setMode(next); engine.restart(true); runtime.run += 1; } };
  // 실제 보드: 실행이 시작되면 미션을 처음부터 판정한다
  useEffect(() => {
    if (real && bridge.link.state === "starting") engine.restart();
  }, [real, bridge.link.state, engine]);

  // 매 화면: 관찰(가상) · 끊김 확인(실제) · 미션 판정. 글자(HUD)는 초당 다섯 번만 고친다
  const seen = useMemo<Parameters<MissionEngine["tick"]>[0]>(() => ({ dt: 0, facts: runtime.facts, inputs: null, outputs: null, running: false }), [runtime]);
  const onFrame = useCallback((s: ViewerState, dt: number) => {
    runtime.measured = runtime.real ? bridge.real?.measured ?? null : null;
    bridge.frame(s, dt);
    // 다리가 방금 「끊겼다」 로 바꿨을 수 있다: 바뀐 뒤의 값으로 판정한다 (끊긴 화면에서 시간을 한 번 더 세지 않게)
    const running = store.getState().running;
    seen.dt = dt; seen.inputs = s.sim?.inputs ?? null; seen.outputs = running ? s.sim?.outputs ?? null : null; seen.running = running;
    engine.tick(seen);
  }, [engine, bridge, seen, store, runtime]);
  useEffect(() => {
    const id = window.setInterval(() => {
      const s = store.getState();
      const next: Hud = { hint: runtime.hint, readings: def?.readings?.(s) ?? [], mission: engine.missions.length ? { ...engine.state, cleared: [...engine.state.cleared] } : null, shot: runtime.cam?.shot() ?? "", banner: String(runtime.facts.banner ?? ""), bannerSub: String(runtime.facts.bannerSub ?? ""), again: runtime.facts.bannerAgain === true };
      setHud((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
      if (debugRef.current) {
        setSnap({ entries: bridge.states.list(), recent: bridge.states.recent(8), now: performance.now(), lines: bridge.real?.lines ?? 0, gaps: bridge.real?.gaps ?? 0, fps: runtime.fps, quality: runtime.quality });
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [store, runtime, def, engine, bridge]);

  useWorldScreen(onExit);

  const field = isField(chapterId) ? chapterId : null;
  const isRunning = real ? boardRunning : running;
  const onRun = () => {
    if (!real) { runVirtual(!running); return; }
    if (!runner) return;
    if (boardRunning) stopBoard("stop"); else { clearStop(); runner.run(); }
  };
  // 비상 정지가 출력 신호까지 끌 수 있는 실행인지 (관찰자가 붙어 있다 — 월드를 닫았다 다시 열어 듣고 있지 않아도)
  const observed = runner?.linked === true || (real && OBSERVED.includes(bridge.link.state));
  const sensors = useMemo(() => (devices && def ? sensorPanelDevices(devices, def.drives) : []), [devices, def]);
  const mission = engine.current, ms = hud.mission;
  const status = boardLine(bridge.link, stop, boardRunning, real, { lost: runner?.lost, linked: runner?.linked, safe: runner?.safe });
  const panel = "rounded-lg border border-black/10 bg-white/92 text-[#1d2733] shadow-sm backdrop-blur-sm";
  const seg = "h-full rounded-md px-2.5 text-sm font-medium text-[#4b5866] outline-none focus-visible:ring-2 focus-visible:ring-[#1d2733]/50 disabled:opacity-40";
  const modes: { id: RunMode; off: boolean; why?: string }[] = [
    { id: "example", off: locked, why: "보드가 도는 동안에는 바꿀 수 없어요. 먼저 멈춰요" },
    { id: "code", off: locked || !sim.canCode, why: locked ? "보드가 도는 동안에는 바꿀 수 없어요. 먼저 멈춰요" : "코드를 쓰는 단계에서 열면 내 코드로 움직일 수 있어요" },
    { id: "real", off: !runner, why: "코드를 쓰는 단계에서 열면 실제 보드와 이을 수 있어요" },
  ];

  return (
    <ViewerContext.Provider value={store}>
      <div className={cn("fixed inset-0 z-50 overflow-hidden bg-[#dfeef7] text-base",oled&&"oa-root")} data-testid="world" data-world={worldId ?? "none"} data-mode={mode} data-running={isRunning ? "true" : "false"} data-link={bridge.link.state} role="dialog" aria-label="체험 월드">
        {def && devices && oled ? <OledArcade key={mode} chapter={chapterId} real={real} example={mode==="example"} running={running} onFrame={onFrame} raw={screen==="raw"} blocked={drawer||debug||!!codeView} restart={()=>runVirtual(true)}/> : def && devices ? <WorldCanvas def={def} onFrame={onFrame} onUnsupported={onExit} /> : <p className="absolute inset-0 flex items-center justify-center text-sm text-[#4b5866]">월드를 준비하고 있어요</p>}

        {hasOled && <div className={cn("oa-toolbar",oled?"oa-view":"absolute bottom-3 left-1/2 -translate-x-1/2 max-sm:bottom-14")} role="group" aria-label="OLED 화면 전환">
          {arcade && <button type="button" aria-pressed={screen==="game"} onClick={e=>{e.currentTarget.blur();setScreen("game");setDrawer(false)}}>게임</button>}
          <button type="button" aria-pressed={screen==="raw"} onClick={()=>{setScreen("raw");setDrawer(false)}}>{oled?"OLED 출력":"OLED 전체 화면"}</button>
          {oled && <>
            <button type="button" onClick={()=>{setScreen("world");setDrawer(false)}}>3D 현장</button>
            <button type="button" aria-expanded={drawer} onClick={e=>{e.currentTarget.blur();setDrawer(!drawer)}}>미션 · 센서</button>
          </>}
        </div>}
        {(!oled || drawer) && <>
        {/* 미션 칸 아래에 가상 센서 칸을 이어 쌓는다 (따로 띄우면 미션 칸의 단추를 가린다) */}
        <div className={cn("pointer-events-none absolute left-3 flex max-h-[calc(100%-8.5rem)] w-[min(22rem,calc(100%-1.5rem))] flex-col items-start gap-2",oled?"oa-drawer":"top-3 max-lg:top-14")}>
        <div className={cn(panel, "pointer-events-auto min-h-0 w-full overflow-y-auto px-3.5 py-3")} data-testid="world-mission">
          <button type="button" className="flex w-full items-center justify-between gap-2 text-left" onClick={() => setMissionOpen((v) => !v)} aria-expanded={missionOpen}>
            <span className="min-w-0">
              <span className="block truncate text-xs text-[#5c6875]">{title}</span>
              <span className="block truncate text-[0.95rem] font-semibold" data-testid="world-title">{def?.title ?? "체험 월드"}</span>
            </span>
            {missionOpen ? <ChevronUp className="size-4 shrink-0" /> : <ChevronDown className="size-4 shrink-0" />}
          </button>
          {field && !real && (
            <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="가상 실험 조작" data-testid="field-pad">
              {Object.entries(pads[field]).map(([label, act]) => (
                <button key={label} type="button" disabled={!isRunning}
                  className="min-h-9 min-w-10 touch-manipulation rounded-lg border border-[#a1d6d0] bg-[#e2f6f2] px-2 text-sm font-semibold text-[#145952] hover:bg-[#bfefe7] active:bg-[#96dfd4] disabled:opacity-50"
                  onClick={() => {
                    const s = store.getState();
                    if (s.running && s.sim && !s.world?.real) act(s.sim);
                  }}>{label}</button>
              ))}
              {mode === "example" && <button type="button" className="min-h-9 rounded-lg bg-[#e9eef4] px-2 text-xs" onClick={() => { engine.retry(); runVirtual(true); }}>예시 재시작</button>}
            </div>
          )}
          {missionOpen && mission && ms && (
            <div className="mt-2.5 border-t border-black/10 pt-2.5">
              <p className="text-xs text-[#5c6875]">미션 {ms.index + 1} / {engine.missions.length}</p>
              <p className="mt-0.5 font-semibold break-keep">{field ? "실험 방법" : mission.title}</p>
              <p className="mt-1 text-sm leading-relaxed break-keep text-[#3a4654]">{mission.goal}</p>
              <p className="mt-1 text-sm leading-relaxed break-keep text-[#5c6875]">성공 조건: {mission.success}</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/10" role="progressbar" aria-label="미션 진행" aria-valuenow={Math.round(ms.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
                <div className={cn("h-full transition-[width] duration-200", ms.status === "failed" ? "bg-[#d9480f]" : "bg-[#2f9e44]")} style={{ width: `${Math.round(ms.progress * 100)}%` }} />
              </div>
              <p className={cn("mt-1.5 min-h-5 text-sm break-keep", ms.status === "failed" && "text-[#9c3a00]", ms.status === "done" && "font-semibold text-[#1f7a33]")} data-testid="world-mission-status" data-status={ms.status}>
                {ms.status === "done" ? "성공했어요." : ms.status === "failed" ? ms.failed : ms.now || (isRunning ? "지켜보고 있어요" : "실행하면 판정을 시작해요")}
              </p>
              {ms.status === "done" && <p className="mt-1 text-sm leading-relaxed break-keep text-[#3a4654]">{mission.explain}</p>}
              {ms.hints > 0 && (
                <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-sm leading-relaxed break-keep text-[#3a4654]" data-testid="world-hints">
                  {mission.hints.slice(0, ms.hints).map((h) => <li key={h}>{h}</li>)}
                </ol>
              )}
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {ms.status === "done" && ms.index < engine.missions.length - 1 && <Button size="sm" className="h-8" onClick={() => { engine.next(); if (def?.game) runtime.run += 1; }} data-testid="world-mission-next">다음 미션</Button>}
                {(ms.status === "failed" || ms.status === "done") && <Button size="sm" variant="outline" className="h-8 bg-white" onClick={() => { engine.retry(); if (field && mode === "example") runVirtual(true); else runtime.run += 1; }}><RotateCcw className="size-3.5" />다시 도전</Button>}
                {ms.status !== "done" && ms.hints < mission.hints.length && <Button size="sm" variant="outline" className="h-8 bg-white" onClick={() => engine.hint()} data-testid="world-hint-more"><Lightbulb className="size-3.5" />힌트 {ms.hints + 1}</Button>}
              </div>
            </div>
          )}
        </div>
        {devices && <SensorPanel store={store} devices={sensors} real={real} measured={bridge.real?.measured} game={def?.game} compact={!!field} />}
        </div>

        </>}
        {/* 위 오른쪽: 무엇으로 움직일지 · 보드 상태 · 실행 · 나가기 */}
        <div className="oa-modes absolute top-3 right-3 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center justify-end gap-1.5">
          <div className={cn(panel, "flex h-9 items-center p-0.5")} role="group" aria-label="무엇으로 움직일지">
            {modes.map((m) => (
              <button key={m.id} type="button" disabled={m.off} aria-pressed={mode === m.id} data-testid={`world-mode-${m.id}`} title={m.off ? m.why : undefined}
                onClick={() => pick(m.id)} className={cn(seg, mode === m.id && "bg-[#1d2733] text-white")}>
                {MODE_NAME[m.id]}
              </button>
            ))}
          </div>
          {runner && (real || boardRunning) && (
            <span className={cn(panel, "flex h-9 items-center gap-2 px-2.5 text-sm")} data-testid="world-board" data-status={runner.status}>
              <span className={cn("size-2 rounded-full", runner.status === "disconnected" ? "bg-[#adb5bd]" : boardRunning ? "bg-[#e8590c]" : "bg-[#2f9e44]")} aria-hidden />
              {runner.starting ? "보드에서 실행을 준비하는 중" : runner.cleaning ? "보드의 실행을 정리하는 중" : BOARD_TEXT[runner.status] ?? runner.status}{runner.fake ? " (가짜 보드)" : ""}
              {runner.status === "disconnected" && <button type="button" className="flex items-center gap-1 rounded border border-black/15 px-1.5 py-0.5 outline-none focus-visible:ring-2 focus-visible:ring-[#1d2733]/50" onClick={() => runner.connect()} disabled={!runner.canToggleConnection}><Plug className="size-3.5" />연결</button>}
            </span>
          )}
          {!real && devices?.some(d=>d.kind==="buzzer") && <SoundControl running={isRunning}/>}
          <Button size="sm" variant="outline" disabled={real && (!runner || (!boardRunning && !runner.canRun))} data-testid="world-run" onClick={onRun}
            className={cn("h-9 bg-white/92", isRunning && "border-[#e8590c] bg-[#e8590c] text-white hover:bg-[#d9480f] hover:text-white")}>
            {isRunning ? <Square className="size-3.5 fill-current" /> : <Play className="size-3.5 fill-current" />}{isRunning ? "멈춤" : real ? "보드에서 실행" : "실행"}
          </Button>
          {/* 보드가 돌고 있으면 어느 모드에서든 멈출 수 있어야 한다 */}
          {!real && boardRunning && (
            <Button size="sm" variant="outline" className="h-9 border-[#e8590c] bg-[#e8590c] text-white hover:bg-[#d9480f] hover:text-white" onClick={() => stopBoard("stop")} data-testid="world-board-stop">
              <Square className="size-3.5 fill-current" />보드 멈춤
            </Button>
          )}
          {boardRunning && (
            <Button size="sm" className="h-9 bg-[#c92a2a] text-white hover:bg-[#a51111]" onClick={() => stopBoard("safe")} data-testid="world-estop" data-observed={observed ? "true" : "false"}
              title={observed ? "보드를 멈춘 뒤 서보 · 모터 · 부저 · 릴레이로 가는 신호를 끕니다" : "이 실행은 월드와 이어지지 않아 멈춤 신호만 보냅니다"}>
              <OctagonX className="size-4" />비상 정지
            </Button>
          )}
          <Button size="icon" variant="outline" className="size-9 bg-white/92" onClick={onExit} aria-label="체험 월드 나가기 (ESC)" title="나가기 (ESC)" data-testid="world-exit"><X className="size-4" /></Button>
        </div>

        {/* 게임 월드: 출발 · 완주 · 끝 안내. 화면을 가리지 않게 위 가운데에 짧게 */}
        {!oled && hud.banner && (isRunning || bridge.link.state === "live") && (
          <div className={cn(panel, "pointer-events-none absolute top-16 left-1/2 w-max max-w-[min(20rem,calc(100%-1.5rem))] -translate-x-1/2 px-5 py-3 text-center max-lg:top-36", def?.game && "lg:left-[calc(50%+11.6rem)]")} data-testid="world-banner" role="status">
            <p className="text-lg font-bold break-keep">{hud.banner}</p>
            {hud.bannerSub && <p className="mt-0.5 text-sm break-keep text-[#4b5866]">{hud.bannerSub}</p>}
            {hud.again && <Button size="sm" className="pointer-events-auto mt-2 h-9" onClick={() => { engine.retry(); runtime.run += 1; }} data-testid="world-again"><RotateCcw className="size-3.5" />다시 하기</Button>}
          </div>
        )}

        {/* 아래 왼쪽: 센서값과 상태 */}
        {!oled && hud.readings.length > 0 && (
          <dl className={cn(panel, "absolute bottom-3 left-3 grid max-w-[min(20rem,calc(100%-1.5rem))] grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 px-3.5 py-2.5 text-sm max-sm:bottom-14")} data-testid="world-readings">
            {hud.readings.map(([k, v]) => (<div key={k} className="contents"><dt className="text-[#5c6875]">{k}</dt><dd className="text-right font-mono tabular-nums">{v}</dd></div>))}
          </dl>
        )}

        {/* 아래 가운데: 조작 안내 · 보드 연동 상태 */}
        {(status || (!oled && hud.hint)) && (
          <p className={cn(panel, "pointer-events-none absolute bottom-3 left-1/2 max-w-[min(32rem,calc(100%-1.5rem))] -translate-x-1/2 px-3.5 py-2 text-center text-sm break-keep max-lg:bottom-14 max-sm:w-[calc(100%-1.5rem)]")} data-testid="world-hint" role="status">
            {status?.urgent ? status.text : hud.hint ?? status?.text}
          </p>
        )}
        {mode === "code" && (sim.py.state === "error" || sim.py.state === "fallback") && (
          <p className={cn(panel, "absolute top-16 right-3 max-w-sm px-3.5 py-2.5 text-sm leading-relaxed break-keep text-[#9c3a00] max-lg:top-26")} data-testid="world-py-error" role="alert">
            {sim.py.state === "fallback" ? "파이썬 실행기를 불러오지 못해 내 코드를 돌리지 못했어요. 인터넷 연결을 확인하고 다시 실행해요." : sim.py.error?.say.join(" ") ?? "내 코드가 오류로 멈췄어요."}
          </p>
        )}

        {/* 아래 오른쪽: 시점 · 디버깅 */}
        <div className={cn("pointer-events-none absolute right-3 bottom-3 flex max-w-[calc(100%-1.5rem)] items-center gap-1.5 *:pointer-events-auto",oled&&"max-[970px]:hidden")}>
          {chapterId === "23-button-king" && <NightToggle runtime={runtime} />}
          {!oled && <ShotControl shots={def?.shots ?? []} current={hud.shot} onNext={() => runtime.cam?.next()} />}
          {runner && (
            <Button size="sm" variant="outline" className={cn("h-9 bg-white/92", codeView !== null && "bg-[#1d2733] text-white hover:bg-[#1d2733] hover:text-white")} aria-pressed={codeView !== null} data-testid="world-code-toggle"
              onClick={() => { setDebug(false); setCodeView((v) => (v === null ? runner.getCode() ?? "" : null)); }}><Code2 className="size-3.5" />코드</Button>
          )}
          <Button size="sm" variant="outline" className={cn("h-9 bg-white/92", debug && "bg-[#1d2733] text-white hover:bg-[#1d2733] hover:text-white")} aria-pressed={debug} onClick={() => { setCodeView(null); setDebug((v) => !v); }} data-testid="world-debug-toggle"><Bug className="size-3.5" />디버깅</Button>
        </div>
        {debug && <DebugPanel mode={mode} link={bridge.link} snap={snap} py={sim.py} running={isRunning} onClose={() => setDebug(false)} />}
        {codeView !== null && (
          <section className={cn(panel, "absolute right-3 bottom-14 flex max-h-[min(34rem,calc(100%-8rem))] w-[min(30rem,calc(100%-1.5rem))] flex-col overflow-hidden text-sm")} aria-label="내 코드" data-testid="world-code">
            <header className="flex items-center justify-between gap-2 border-b border-black/10 px-3.5 py-2">
              <h2 className="font-semibold">내 코드 <span className="font-normal text-[#5c6875]">(읽기만 — 고치려면 나가서 편집기에서)</span></h2>
              <button type="button" onClick={() => setCodeView(null)} className="rounded p-1 outline-none hover:bg-black/5 focus-visible:ring-2 focus-visible:ring-[#1d2733]/50" aria-label="코드 닫기"><X className="size-4" /></button>
            </header>
            {codeView ? (
              <ol className="min-h-0 overflow-auto py-2 font-mono text-[0.8125rem] leading-relaxed">
                {codeView.split("\n").map((text, k) => (
                  <li key={k} className="flex gap-3 px-3.5 whitespace-pre"><span className="w-6 shrink-0 text-right text-[#8a949e] select-none">{k + 1}</span><span>{text || " "}</span></li>
                ))}
              </ol>
            ) : <p className="px-3.5 py-3 break-keep text-[#5c6875]">지금 코드를 읽을 수 없어요 (편집기에 문법 오류가 있는지 확인해요).</p>}
          </section>
        )}
      </div>
    </ViewerContext.Provider>
  );
}
