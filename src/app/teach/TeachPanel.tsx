import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Mic, MicOff, Play, RotateCcw, Send, Square, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { DEVICE_ERROR_MESSAGES, type DeviceStatus } from "@/device";
import { cn } from "@/lib/utils";
import type { Teach } from "@/track/schema";
import { callErrorText, isMissingFunction } from "@/vision/boardCall";
import { labelColor, labelShape, SENSOR_FEATURES, SENSOR_START, shapePath, TEACH_FEATURES } from "@/teach/inputs";
import { Ear, LabelGate, READ_MS, SENSOR_STEADY, SOUND_STEADY, THINK_MS } from "@/teach/listen";
import { MIC_ERROR_MESSAGES, micErrorCode, openMic, type Mic as MicHandle } from "@/teach/mic";
import { DATA_WORD, onLabelLine, parseDataLine, predictNumbers, SEND_DATA_LINE, to100, type NumExample, type NumFeature, type NumPrediction } from "@/teach/numbers";
import { SAMPLE_CLAP_MS, SAMPLE_SOUNDS, sampleShape, type SampleSound } from "@/teach/sound";
import { addTeachExample, clearTeachExamples, subscribeTeach, teachExamples, undoTeachExample } from "@/teach/store";
import { sharedDevices } from "../lab/sharedDevice";
import { SendLog, useDeviceStatus, type LogRow } from "../vision/VisionPanel";

/*
 * 피지컬 AI 「숫자로 가르치기」 패널 (실행 · 미션 단계의 teach, P7 · P8). 「AI 눈」 패널과 같은 흐름:
 * 모으기 → 이름 붙이기 → 가르치기 → 맞혀 보기 → 보드가 행동.
 *
 * 숫자가 오는 곳 (input)
 *   sensor: 보드 센서. 「숫자 받기」 를 켜면 1.5초마다 보드에서 send_data() 를 부른다. 학생 코드의 send_data 가
 *           print("data", numbers) 로 「data [24, 45, 1800]」 한 줄을 찍으면 그 줄을 읽는다 (보드 출력에 data 줄이 보이면 언제든 읽는다).
 *           보드 없이(가짜 보드 · 연습)는 밀대 셋으로 숫자를 정한다.
 *   sound:  노트북 마이크. 25ms 마다 소리 모양(크기 + 높낮이 네 칸)을 읽고, 짧은 손뼉을 놓치지 않게 최근 0.8초 가운데 가장 큰 소리를 본다
 *           (src/teach/listen.ts). 마이크가 없으면 「견본 소리」 단추로 한다.
 * AI 는 시계에 맞춰(소리 0.1초 · 센서 0.7초) 생각하고, 같은 답이 몇 번 이어지면 보드에서 on_label("<이름>") 한 줄을 실행한다 (on_card 와 같은 약속).
 * 보드 부르기는 조용한 실행(run quiet)이라 위쪽 실행 단추 · 상태 글자가 깜빡이지 않는다.
 * mode buttons: AI 없이 이름 단추로 on_label 을 바로 보낸다.
 */

const POLL_MS = 1500;
/** 센서는 밀대처럼 숫자가 멈춰 있을 수도 있어 이 간격으로 지금 생각을 센다 */
const SENSOR_THINK_MS = 700;
/** 「가르치기」 를 누르고 소리를 듣는 시간 (그동안 가장 큰 소리를 예시로) */
const LISTEN_MS = 1500;
/** send_data() 가 (함수가 없어서가 아니라) 이만큼 잇따라 실패하면 숫자 받기를 멈춘다 — DHT11 이 가끔 한 번씩 못 읽는 것은 넘긴다 */
const POLL_FAILS_TO_STOP = 3;
const MAX_LOG = 4;

type Features = readonly NumFeature[];

function useTeachVersion(): number {
  const [v, setV] = useState(0);
  useEffect(() => subscribeTeach(() => setV((n) => n + 1)), []);
  return v;
}

/** 이름 표시: 이름 색 + 이름 모양 (색만으로 구별하지 않게) */
function LabelMark({ labels, label, size = 14, className }: { labels: readonly string[]; label: string; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} className={cn("shrink-0", className)} aria-hidden>
      <path d={shapePath(labelShape(labels, label), 8, 8, 6)} fill={labelColor(labels, label)} />
    </svg>
  );
}

/**
 * 보드와 주고받기: 한 번에 한 줄. 이름(on_label)이 숫자 달라기(send_data)보다 먼저 간다.
 * 보드 출력의 「data …」 줄은 누가 실행했든 읽어서 onData 로 준다 (줄이 조각나 와도 모아서 읽는다).
 */
function useBoard(fake: boolean, count: number, onData: (v: number[]) => void) {
  const device = sharedDevices().get(fake);
  const [log, setLog] = useState<LogRow[]>([]);
  const [pollError, setPollError] = useState<string | null>(null);
  const busy = useRef(false);
  const label = useRef<{ line: string; swatch: string } | null>(null);
  const poll = useRef(false);
  const pollFails = useRef(0);
  const alive = useRef(true);
  const dataRef = useRef(onData);
  dataRef.current = onData;
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  useEffect(() => {
    let buf = "";
    return device.onOutput((e) => {
      if (e.kind !== "stdout") return;
      buf += e.text;
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() ?? "";
      if (buf.length > 400) buf = "";
      for (const line of lines) {
        const v = parseDataLine(line, count);
        if (v && alive.current) dataRef.current(v);
      }
    });
  }, [device, count]);

  const push = useCallback((row: LogRow) => {
    if (alive.current) setLog((l) => [row, ...l].slice(0, MAX_LOG));
  }, []);

  const flush = useCallback(async () => {
    if (busy.current) return;
    while ((label.current || poll.current) && device.status === "connected") {
      busy.current = true;
      const job = label.current;
      if (job) label.current = null;
      else poll.current = false;
      const line = job ? job.line : SEND_DATA_LINE;
      try {
        const r = await device.run(line, { quiet: true });
        const message = r.error?.message ?? "";
        if (job) {
          if (r.ok) push({ swatch: job.swatch, ok: true, text: `${line} 보냈어요` });
          else push({ swatch: job.swatch, ok: false, text: callErrorText("on_label", message) });
        } else if (r.ok) {
          pollFails.current = 0;
        } else if (alive.current) {
          // send_data 가 없으면 바로, 센서가 가끔 못 읽는 오류는 잇따라 여러 번일 때만 멈춘다
          pollFails.current += 1;
          if (isMissingFunction("send_data", message) || pollFails.current >= POLL_FAILS_TO_STOP) {
            pollFails.current = 0;
            setPollError(isMissingFunction("send_data", message) ? callErrorText("send_data", message) : `send_data() 가 잇따라 실패했어요. ${callErrorText("send_data", message)}`);
          }
        }
      } catch (e) {
        if (job) push({ swatch: job.swatch, ok: false, text: e instanceof Error ? e.message : String(e) });
      } finally {
        busy.current = false;
      }
    }
  }, [device, push]);

  useEffect(() => device.onStatus((s) => { if (s === "connected") void flush(); }), [device, flush]);

  const sendLabel = useCallback((name: string, swatch: string, quiet = false) => {
    if (device.status === "disconnected" || device.status === "connecting") {
      if (!quiet) push({ swatch, ok: false, text: `${DEVICE_ERROR_MESSAGES.disconnected}. 위쪽 「보드 연결」을 누르고 「실행」해 주세요` });
      return;
    }
    label.current = { line: onLabelLine(name), swatch };
    void flush();
  }, [device, flush, push]);

  /** 숫자 한 줄 달라기 (보드가 바쁘면 건너뛴다 — 다음 차례에 또 부른다) */
  const askData = useCallback(() => {
    if (device.status !== "connected") return false;
    poll.current = true;
    void flush();
    return true;
  }, [device, flush]);

  const resetPoll = useCallback(() => {
    pollFails.current = 0;
    setPollError(null);
  }, []);

  return { sendLabel, askData, log, pollError, resetPoll, status: useDeviceStatus(fake) };
}

/* ───────────── 점 그래프 ───────────── */

const CW = 320, CH = 230, PL = 44, PR = 12, PT = 12, PB = 40;
const px = (p: number) => PL + (p / 100) * (CW - PL - PR);
const py = (p: number) => CH - PB - (p / 100) * (CH - PT - PB);

function fmt(v: number): string {
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

function AxisSelect({ features, value, onChange, label }: { features: Features; value: number; onChange: (i: number) => void; label: string }) {
  return (
    <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
      {label}
      <select
        className="h-7 rounded-md border bg-background px-1.5 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={`${label} 숫자`}
      >
        {features.map((f, i) => <option key={f.name} value={i}>{f.name}</option>)}
      </select>
    </label>
  );
}

/** 가르친 예시 = 이름 색 · 모양 점, 지금 숫자 = 고리, AI 가 고른 가까운 예시 = 굵은 테두리 + 고리까지 선 */
function DotChart({ features, labels, examples, now, guess, ax, ay }: {
  features: Features; labels: readonly string[]; examples: readonly NumExample[]; now: number[] | null; guess: NumPrediction | null; ax: number; ay: number;
}) {
  const near = new Set(guess?.neighbors.map((n) => n.index) ?? []);
  const fx = features[ax], fy = features[ay];
  const pos = (v: readonly number[]) => [px(to100(v[ax] ?? 0, fx)), py(to100(v[ay] ?? 0, fy))] as const;
  const nowAt = now ? pos(now) : null;
  const counts = labels.map((l) => `${l} ${examples.filter((e) => e.label === l).length}개`).join(", ");
  return (
    <svg viewBox={`0 0 ${CW} ${CH}`} className="w-full max-w-[420px] rounded-md border bg-background" role="img" aria-label={`점 그래프: 가로 ${fx.name}, 세로 ${fy.name}. 가르친 예시 ${counts}`} data-testid="teach-chart">
      <title>{`가로 ${fx.name} · 세로 ${fy.name}`}</title>
      {[0, 25, 50, 75, 100].map((p) => (
        <g key={p} className="text-muted-foreground">
          <line x1={px(p)} x2={px(p)} y1={py(0)} y2={py(100)} stroke="currentColor" strokeOpacity={0.15} />
          <line x1={px(0)} x2={px(100)} y1={py(p)} y2={py(p)} stroke="currentColor" strokeOpacity={0.15} />
        </g>
      ))}
      <rect x={px(0)} y={py(100)} width={px(100) - px(0)} height={py(0) - py(100)} fill="none" stroke="currentColor" strokeOpacity={0.4} />
      <text x={px(0)} y={CH - PB + 14} fontSize={12} fill="currentColor" opacity={0.7}>{fmt(fx.min)}</text>
      <text x={px(100)} y={CH - PB + 14} fontSize={12} fill="currentColor" opacity={0.7} textAnchor="end">{fmt(fx.max)}</text>
      <text x={(px(0) + px(100)) / 2} y={CH - 6} fontSize={13} fill="currentColor" textAnchor="middle">{fx.name}{fx.unit ? ` (${fx.unit})` : ""}</text>
      <text x={PL - 4} y={py(0)} fontSize={12} fill="currentColor" opacity={0.7} textAnchor="end">{fmt(fy.min)}</text>
      <text x={PL - 4} y={py(100) + 10} fontSize={12} fill="currentColor" opacity={0.7} textAnchor="end">{fmt(fy.max)}</text>
      <text x={12} y={(py(0) + py(100)) / 2} fontSize={13} fill="currentColor" textAnchor="middle" transform={`rotate(-90 12 ${(py(0) + py(100)) / 2})`}>{fy.name}{fy.unit ? ` (${fy.unit})` : ""}</text>
      {nowAt && guess && guess.neighbors.map((n) => {
        const [x, y] = pos(examples[n.index].v);
        return <line key={`l${n.index}`} x1={x} y1={y} x2={nowAt[0]} y2={nowAt[1]} stroke="currentColor" strokeOpacity={0.55} strokeDasharray="3 3" />;
      })}
      {examples.map((e, i) => {
        const [x, y] = pos(e.v);
        const hit = near.has(i);
        return <path key={i} d={shapePath(labelShape(labels, e.label), x, y, hit ? 6 : 4.5)} fill={labelColor(labels, e.label)} fillOpacity={hit ? 1 : 0.75} stroke={hit ? "currentColor" : "none"} strokeWidth={2} data-label={e.label} />;
      })}
      {nowAt && <circle cx={nowAt[0]} cy={nowAt[1]} r={9} fill="none" stroke="currentColor" strokeWidth={2.5} data-testid="teach-now" />}
    </svg>
  );
}

function Numbers({ features, v, scaled }: { features: Features; v: number[] | null; scaled: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5" data-testid="teach-numbers">
      {features.map((f, i) => (
        <span key={f.name} className="inline-flex items-baseline gap-1 rounded-md bg-muted px-2 py-1 font-mono text-sm tabular-nums" data-value={v ? v[i] : ""}>
          <span className="font-sans text-xs text-muted-foreground">{f.name}</span>
          {v ? fmt(v[i]) : "–"}{v && f.unit ? <span className="font-sans text-xs text-muted-foreground">{f.unit}</span> : null}
          {scaled && v && <span className="font-sans text-xs text-muted-foreground">→ {Math.round(to100(v[i], f))}점</span>}
        </span>
      ))}
    </div>
  );
}

function Guess({ labels, guess, taught, ready }: { labels: readonly string[]; guess: NumPrediction | null; taught: number; ready: boolean }) {
  const sure = guess?.label ?? null;
  const pct = Math.round((guess?.confidence ?? 0) * 100);
  return (
    <div data-testid="teach-guess" data-label={sure ?? ""}>
      <p className="mb-1 text-sm font-medium">AI 의 생각</p>
      {!ready ? (
        <p className="text-sm text-muted-foreground">숫자가 들어오면 보여요</p>
      ) : taught === 0 ? (
        <p className="text-sm text-muted-foreground break-keep">아직 배운 것이 없어요. 지금 숫자에 맞는 이름 단추를 눌러 가르쳐요</p>
      ) : (
        <div className="grid gap-1">
          <p className="flex items-center gap-2 text-base font-semibold">
            {sure ? (
              <><LabelMark labels={labels} label={sure} />{sure}</>
            ) : (
              <span className="text-muted-foreground">잘 모르겠어요{guess?.best ? ` (${guess.best}일까?)` : ""}</span>
            )}
          </p>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="shrink-0">확신</span>
            <Progress value={pct} className="h-2" aria-label="확신" />
            <span className="w-10 shrink-0 text-right tabular-nums">{pct}%</span>
          </div>
          {guess && guess.neighbors.length > 0 && (
            <p className="text-xs text-muted-foreground break-keep">가장 가까운 예시 {guess.neighbors.length}개: {guess.neighbors.map((n) => n.label).join(" · ")}</p>
          )}
        </div>
      )}
    </div>
  );
}

/** 두 가지 가운데 하나 (보드 센서 | 밀대, 마이크 | 견본 소리). 라디오 묶음처럼 고른 것 하나만 Tab 으로 가고, 화살표로 옮긴다 */
function SourceSwitch<T extends string>({ value, options, onChange }: { value: T; options: ReadonlyArray<[T, string]>; onChange: (v: T) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + options.length) % options.length;
    onChange(options[next][0]);
    refs.current[next]?.focus();
  };
  return (
    <div className="inline-flex rounded-md border p-0.5" role="radiogroup" aria-label="숫자가 오는 곳">
      {options.map(([v, name], i) => (
        <button
          key={v}
          ref={(el) => { refs.current[i] = el; }}
          type="button"
          role="radio"
          aria-checked={value === v}
          tabIndex={value === v ? 0 : -1}
          onClick={() => onChange(v)}
          onKeyDown={(e) => move(e, i)}
          data-testid={`teach-source-${v}`}
          className={cn("rounded px-2.5 py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/60", value === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

/* ───────────── 숫자가 오는 곳 ───────────── */

type Source = { now: number[] | null; controls: ReactNode; note?: string | null };

/** 보드 센서 (send_data) 또는 밀대. boardNow: 보드가 보낸 마지막 숫자 (멈추거나 끊기면 clearBoard 로 비운다 — 옛 숫자로 가르치지 않게) */
function useSensorSource(fake: boolean, board: ReturnType<typeof useBoard>, boardNow: number[] | null, clearBoard: () => void): Source & { teachNow: () => number[] | null } {
  const [kind, setKind] = useState<"board" | "sliders">(fake ? "sliders" : "board");
  const [slide, setSlide] = useState<number[]>([...SENSOR_START]);
  const [on, setOn] = useState(false);
  const { askData, status, pollError, resetPoll } = board;
  const connected = status === "connected" || status === "running";

  useEffect(() => {
    if (kind !== "board" || !on) return;
    askData();
    const id = window.setInterval(() => { askData(); }, POLL_MS);
    return () => window.clearInterval(id);
  }, [kind, on, askData]);
  useEffect(() => { if (pollError) setOn(false); }, [pollError]);
  // 멈춤 · 끊김 · 오류: 마지막 숫자를 비운다
  useEffect(() => { if (!on || !connected) clearBoard(); }, [on, connected, clearBoard]);
  useEffect(() => { if (!connected) setOn(false); }, [connected]);

  const now = kind === "sliders" ? slide : boardNow;
  const controls = (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <SourceSwitch value={kind} options={[["board", "보드 센서"], ["sliders", "밀대로 연습"]]} onChange={(v) => { setKind(v); setOn(false); }} />
        {kind === "board" && (
          on ? (
            <Button variant="outline" size="sm" onClick={() => setOn(false)} data-testid="teach-poll"><Square className="size-4" />숫자 받기 멈추기</Button>
          ) : (
            <Button size="sm" onClick={() => { resetPoll(); setOn(true); }} disabled={!connected} data-testid="teach-poll"><Play className="size-4" />숫자 받기 시작</Button>
          )
        )}
      </div>
      {kind === "board" ? (
        <p className="text-sm text-muted-foreground break-keep">
          {!connected
            ? "보드를 연결하고 「실행」으로 코드를 올린 뒤 「숫자 받기 시작」을 눌러요."
            : fake
              ? "가짜 보드는 센서 숫자를 보내지 않아요. 「밀대로 연습」으로 해 봐요."
              : `1.5초마다 보드에서 ${SEND_DATA_LINE} 를 불러 「${DATA_WORD} [온도, 습도, 빛]」 한 줄을 받아요. 다시 「실행」하려면 먼저 멈춰요.`}
        </p>
      ) : (
        <div className="grid gap-2">
          <p className="text-sm text-muted-foreground break-keep">보드 대신 밀대로 센서 숫자를 정해요. 빛 센서는 어두울수록 숫자가 커져요.</p>
          {SENSOR_FEATURES.map((f, i) => (
            <label key={f.name} className="flex items-center gap-3 text-sm">
              <span className="w-14 shrink-0 font-medium">{f.name}</span>
              <Slider value={[slide[i]]} min={f.min} max={f.max} step={i === 2 ? 10 : 1} aria-label={f.name} onValueChange={([v]) => setSlide((s) => s.map((x, k) => (k === i ? v : x)))} />
              <span className="w-12 shrink-0 text-right font-mono tabular-nums">{slide[i]}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
  return { now, controls, note: kind === "board" ? pollError : null, teachNow: () => now };
}

/** 마이크 또는 견본 소리. peek: AI 가 생각할 때 쓰는 지금 소리 (화면을 다시 그리지 않아도 늘 최신) */
function useSoundSource(): Source & { teachNow: () => Promise<number[] | null>; peek: () => number[] | null } {
  const [kind, setKind] = useState<"mic" | "samples">("mic");
  const [state, setState] = useState<"off" | "opening" | "on">("off");
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState<number[] | null>(null);
  const [sample, setSample] = useState<SampleSound>("조용");
  const mic = useRef<MicHandle | null>(null);
  const ear = useRef(new Ear());
  const sampleRef = useRef(sample);
  sampleRef.current = sample;
  /** 여는 중에 끄기 · 바꾸기 · 화면 떠남이 있었는지 알려고, 열 때마다 하나씩 늘린다 */
  const openSeq = useRef(0);

  const stop = useCallback(() => {
    openSeq.current += 1;
    mic.current?.close();
    mic.current = null;
    ear.current.clear();
    setNow(null);
    setState("off");
  }, []);
  useEffect(() => stop, [stop]);

  const start = async () => {
    if (state !== "off") return;
    setError(null);
    setState("opening");
    const seq = ++openSeq.current;
    try {
      const m = await openMic();
      // 허락을 기다리는 사이 끄거나 견본으로 바꾸거나 단계를 떠났으면 바로 닫는다
      if (seq !== openSeq.current) {
        m.close();
        return;
      }
      mic.current = m;
      setState("on");
    } catch (e) {
      if (seq !== openSeq.current) return;
      setError(MIC_ERROR_MESSAGES[micErrorCode(e)]);
      setState("off");
    }
  };

  // 25ms 마다 읽고 (짧은 손뼉을 놓치지 않게), 화면은 0.1초마다
  useEffect(() => {
    const live = kind === "mic" ? state === "on" : true;
    if (!live) return;
    const read = window.setInterval(() => {
      const shape = kind === "mic" ? mic.current?.read() : sampleShape(sampleRef.current);
      if (shape) ear.current.hear(shape);
    }, READ_MS);
    const show = window.setInterval(() => setNow(ear.current.now), THINK_MS);
    return () => {
      window.clearInterval(read);
      window.clearInterval(show);
    };
  }, [kind, state]);

  /** 가르치기: LISTEN_MS 동안 들은 소리 가운데 가장 큰 것 (견본은 단추를 먼저 눌렀어도 받아 준다) */
  const teachNow = async () => {
    if (!ear.current.latest) return null;
    ear.current.startListen(kind === "samples");
    await new Promise((r) => window.setTimeout(r, LISTEN_MS));
    return ear.current.stopListen();
  };

  const pick = (s: SampleSound) => {
    // 견본을 고르면 창을 비운다 (앞 견본 소리가 섞이지 않게)
    ear.current.clear();
    setSample(s);
    // 견본 손뼉은 실제처럼 짧게 — 잠깐 뒤 조용으로
    if (s === "박수") window.setTimeout(() => setSample((cur) => (cur === "박수" ? "조용" : cur)), SAMPLE_CLAP_MS);
  };

  const controls = (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <SourceSwitch value={kind} options={[["mic", "마이크"], ["samples", "견본 소리"]]} onChange={(v) => { stop(); setKind(v); setError(null); }} />
        {kind === "mic" && (state === "on"
          ? <Button variant="outline" size="sm" onClick={stop}><MicOff className="size-4" />마이크 끄기</Button>
          : <Button size="sm" onClick={() => void start()} disabled={state === "opening"} data-testid="teach-mic-on"><Mic className="size-4" />{state === "opening" ? "마이크 여는 중…" : "마이크 켜기"}</Button>)}
      </div>
      {kind === "mic" ? (
        <p className="text-sm text-muted-foreground break-keep">마이크 소리는 이 컴퓨터 안에서 숫자 다섯 개로만 바꾸고 녹음하지 않아요.</p>
      ) : (
        <div className="grid gap-2">
          <p className="text-sm text-muted-foreground break-keep">마이크 대신 미리 재 둔 소리 모양을 들려줘요. 누를 때마다 숫자가 조금씩 달라요.</p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(SAMPLE_SOUNDS) as SampleSound[]).map((s) => (
              <Button key={s} variant={sample === s ? "secondary" : "outline"} size="sm" onClick={() => pick(s)} data-testid={`teach-sample-${s}`}>{s} 소리</Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
  return { now, controls, note: error, teachNow, peek: () => ear.current.now };
}

/* ───────────── 패널 ───────────── */

function ButtonsMode({ labels, fake }: { labels: readonly string[]; fake: boolean }) {
  const board = useBoard(fake, 0, () => undefined);
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground break-keep">AI 대신 내가 이름을 골라 보드에 알려 줘요. 단추를 누를 때마다 보드에서 <code>on_label("…")</code> 가 실행돼요.</p>
      <div className="flex flex-wrap gap-2">
        {labels.map((l) => (
          <Button key={l} variant="outline" className="h-11 gap-2 px-4 text-base" onClick={() => board.sendLabel(l, labelColor(labels, l))} data-testid={`teach-send-${l}`}>
            <LabelMark labels={labels} label={l} />
            {l}
            <Send className="size-4 opacity-60" />
          </Button>
        ))}
      </div>
      <SendLog log={board.log} />
    </div>
  );
}

function TeachMode({ chapterId, teach, fake }: { chapterId: string; teach: Teach; fake: boolean }) {
  const features = TEACH_FEATURES[teach.input];
  const labels = teach.labels;
  const [boardNow, setBoardNow] = useState<number[] | null>(null);
  const clearBoard = useCallback(() => setBoardNow(null), []);
  const board = useBoard(fake, features.length, setBoardNow);
  const sensor = useSensorSource(fake, board, boardNow, clearBoard);
  const sound = useSoundSource();
  const isSensor = teach.input === "sensor";
  const src = isSensor ? sensor : sound;
  const now = src.now;

  const version = useTeachVersion();
  const examples = useMemo(() => teachExamples(chapterId, features.length).filter((e) => labels.includes(e.label)), [chapterId, features.length, labels, version]);
  const [scaled, setScaled] = useState(true);
  const [ax, setAx] = useState(0);
  const [ay, setAy] = useState(isSensor ? 2 : 3);
  const [autoSend, setAutoSend] = useState(true);
  const guess = useMemo(() => (now && examples.length ? predictNumbers(examples, now, features, { scaled }) : null), [now, examples, features, scaled]);

  // AI 는 시계에 맞춰 생각하고, 같은 이름이 이어지면 보드로 (같은 이름을 연달아 보내지 않는다).
  // 화면이 다시 그려질 때 세면, 손뼉처럼 「지금 소리」 가 그대로인 동안은 세지 못한다 (src/teach/listen.ts)
  const gate = useRef(new LabelGate(isSensor ? SENSOR_STEADY : SOUND_STEADY));
  const connected = board.status === "connected" || board.status === "running";
  // 보드가 다른 코드를 실행하는 동안(running)은 세지 않는다 — 끝나면 처음부터 센다
  const open = board.status === "connected" && autoSend;
  const live = useRef({ examples, scaled, open, send: board.sendLabel, peek: isSensor ? () => sensor.now : sound.peek });
  live.current = { examples, scaled, open, send: board.sendLabel, peek: isSensor ? () => sensor.now : sound.peek };
  useEffect(() => {
    const id = window.setInterval(() => {
      const { examples: ex, scaled: sc, open, send, peek } = live.current;
      const v = peek();
      if (!v || !ex.length) return;
      const label = predictNumbers(ex, v, features, { scaled: sc }).label;
      const go = gate.current.tick(label, open);
      if (go) send(go, labelColor(labels, go), true);
    }, isSensor ? SENSOR_THINK_MS : THINK_MS);
    return () => window.clearInterval(id);
  }, [features, isSensor, labels]);
  // 자동 보내기를 다시 켜면 · 보드를 다시 「실행」해 초기화되면(실행 중 → 연결됨) 지금 이름을 처음부터 다시 센다
  useEffect(() => { gate.current.reset(); }, [autoSend]);
  const lastStatus = useRef<DeviceStatus>(board.status);
  useEffect(() => {
    if (lastStatus.current === "running" && board.status === "connected") gate.current.reset();
    lastStatus.current = board.status;
  }, [board.status]);

  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const teachAs = async (label: string) => {
    const v = isSensor ? sensor.teachNow() : (setBusyLabel(label), await sound.teachNow());
    setBusyLabel(null);
    if (!v) return;
    addTeachExample(chapterId, label, v);
  };

  const count = (l: string) => examples.filter((e) => e.label === l).length;
  const taught = labels.filter((l) => count(l) > 0).length;

  return (
    <div className="grid gap-3">
      {src.controls}
      {src.note && <p className="text-sm text-destructive break-keep" role="alert">{src.note}</p>}

      <div className="grid gap-3 md:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <div className="grid content-start gap-1.5">
          <DotChart features={features} labels={labels} examples={examples} now={now} guess={guess} ax={ax} ay={ay} />
          <div className="flex flex-wrap items-center gap-3">
            <AxisSelect features={features} value={ax} onChange={setAx} label="가로" />
            <AxisSelect features={features} value={ay} onChange={setAy} label="세로" />
            <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {labels.map((l) => <span key={l} className="inline-flex items-center gap-1"><LabelMark labels={labels} label={l} size={12} />{l}</span>)}
              <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-full border-2 border-current" aria-hidden />지금</span>
            </span>
          </div>
        </div>
        <div className="grid content-start gap-3">
          <div>
            <p className="mb-1 text-sm font-medium">AI 가 보는 숫자 <span className="font-normal text-muted-foreground">({isSensor ? "온도 · 습도 · 빛" : "소리 크기 + 높낮이 네 칸, 0~100점"})</span></p>
            <Numbers features={features} v={now} scaled={isSensor && scaled} />
          </div>
          <Guess labels={labels} guess={guess} taught={taught} ready={now !== null} />
        </div>
      </div>

      <div className="grid gap-2" data-testid="teach-teach">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">
            가르치기{" "}
            <span className="font-normal text-muted-foreground">
              — {isSensor ? "지금 숫자가 어떤 순간인지 단추로 알려 줘요. 이름마다 3번 이상" : "단추를 누르고 1.5초 안에 그 소리를 내요. 이름마다 3번 이상"}
            </span>
          </p>
          <span className="flex gap-1">
            <Button variant="ghost" size="sm" onClick={() => undoTeachExample(chapterId, labels, features.length)} disabled={examples.length === 0}><Undo2 className="size-4" />하나 지우기</Button>
            <Button variant="ghost" size="sm" onClick={() => clearTeachExamples(chapterId, labels)} disabled={examples.length === 0}><RotateCcw className="size-4" />처음부터</Button>
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {labels.map((l) => (
            <Button key={l} variant="outline" className="h-11 gap-2 px-3" disabled={!now || busyLabel !== null} onClick={() => void teachAs(l)} data-testid={`teach-add-${l}`}>
              <LabelMark labels={labels} label={l} />
              {busyLabel === l ? "듣는 중…" : l}
              <Badge variant={count(l) >= 3 ? "default" : "secondary"} className="tabular-nums">{count(l)}</Badge>
            </Button>
          ))}
        </div>
      </div>

      {isSensor && (
        <div className="grid gap-1 rounded-md bg-muted/60 p-2.5">
          <label className="flex items-center gap-2 text-sm font-medium">
            <Switch checked={scaled} onCheckedChange={setScaled} data-testid="teach-scaled" />
            눈금 맞추기 (모든 숫자를 0~100점으로 바꿔 재기)
          </label>
          <p className="text-xs text-muted-foreground break-keep">
            온도는 0~40, 빛 센서는 0~4095 까지 움직여요. 그대로 견주면 빛 숫자 50 차이가 온도 10도 차이보다 커 보여서 AI 가 빛만 봐요.
            그래서 숫자마다 「가장 작은 값 0점, 가장 큰 값 100점」 으로 바꿔 같은 자로 재요. 꺼 보고 AI 의 생각이 어떻게 바뀌는지 살펴봐요.
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={autoSend} onCheckedChange={setAutoSend} data-testid="teach-autosend" />
          AI 가 정하면 보드로 보내기
          {!connected && <span className="text-muted-foreground">(보드를 연결하고 「실행」해요)</span>}
        </label>
      </div>
      <SendLog log={board.log} />
    </div>
  );
}

/** 「숫자로 가르치기」 패널 */
export function TeachPanel({ chapterId, teach, fake }: { chapterId: string; teach: Teach; fake: boolean }) {
  return (
    <section className="rounded-lg border bg-card p-3" aria-label="숫자로 가르치기" data-testid="teach-panel" data-mode={teach.mode} data-input={teach.input}>
      <h3 className="mb-2 text-base font-semibold">숫자로 가르치기</h3>
      {teach.mode === "buttons" ? <ButtonsMode labels={teach.labels} fake={fake} /> : <TeachMode chapterId={chapterId} teach={teach} fake={fake} />}
    </section>
  );
}
