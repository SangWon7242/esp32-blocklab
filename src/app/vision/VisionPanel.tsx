import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Camera, CameraOff, Eye, RotateCcw, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import type { VisionLabelId } from "@/aicard/cards";
import { DEVICE_ERROR_MESSAGES, type DeviceStatus } from "@/device";
import { cn } from "@/lib/utils";
import type { Vision } from "@/track/schema";
import { CAMERA_ERROR_MESSAGES, CARD_BOX, cameraErrorCode, grabRegion, openCamera, type CameraErrorCode } from "@/vision/camera";
import { extractFeatures, meanRgb, predict, Steady, type Prediction, type Rgb } from "@/vision/classifier";
import { addExample, CARD_SWATCH, cardLabel, clearExamples, countOf, examplesOf, subscribeExamples, visionNoun } from "@/vision/store";
import { changedEnough, handHeight, heightsOf, openPoseDetector, type BodyHeights, type BodyPoints, type PoseDetector } from "@/vision/pose";
import { sharedDevices } from "../lab/sharedDevice";

/*
 * 피지컬 AI 「AI 눈」 패널 (실행 · 미션 단계의 vision 키, lib-v1.14.0).
 * - buttons: 카메라 없이 카드 단추로 보드에 on_card("<카드>") 를 보낸다 (AI 대신 내 손으로 — 약속부터 익힌다)
 * - camera:  노트북 카메라로 카드를 보여 주며 「찰칵」으로 가르치고(kNN), AI 가 알아본 카드를 보드로 보낸다.
 *            카드 네모의 평균 색을 숫자 셋으로 보여 준다 (사진은 숫자다). 사진은 저장하지 않는다 — 기억하는 것은 숫자뿐.
 * cards 가 물건(can · paper · plastic, 56장)이면 화면 글의 「카드」 를 「물건」 으로 바꾼다 (보드 약속은 같은 on_card).
 * 보드는 편집기와 같은 공유 장치다. 학생이 「실행」으로 def on_card 를 올려 두면, 보낼 때마다 on_card("…") 한 줄을 실행한다.
 */

/** AI 가 화면을 읽는 간격 */
const TICK_MS = 150;
/** 같은 결과가 이만큼 이어져야 보드로 보낸다 (카드를 드는 도중 흔들림을 보내지 않게) */
const STEADY_TICKS = 4;
const MAX_LOG = 4;

export type LogRow = { swatch: string; ok: boolean; text: string };

/** 보드에 보낼 한 줄 */
export const onCardLine = (card: string) => `on_card("${card}")`;
export const onBodyLine = (h: BodyHeights) => `on_body(${h.head}, ${h.left}, ${h.right})`;
export const onHandLine = (height: number) => `on_hand(${height})`;

export function useDeviceStatus(fake: boolean): DeviceStatus {
  const device = sharedDevices().get(fake);
  return useSyncExternalStore(
    (cb) => device.onStatus(() => cb()),
    () => device.status,
    () => device.status,
  );
}

function useExamplesVersion(): number {
  const [v, setV] = useState(0);
  useEffect(() => subscribeExamples(() => setV((n) => n + 1)), []);
  return v;
}

/**
 * 보드로 보내기: 한 번에 하나. 보드가 바쁘면 마지막 것 하나만 기다렸다 보낸다 (손을 계속 움직여도 밀리지 않게).
 * fn: 보드 쪽 함수 이름 (없다고 하면 「실행」 하라고 알린다)
 */
function useLineSender(fake: boolean, fn: string) {
  const device = sharedDevices().get(fake);
  const [log, setLog] = useState<LogRow[]>([]);
  const busy = useRef(false);
  const pending = useRef<{ line: string; swatch: string } | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const push = useCallback((row: LogRow) => {
    if (alive.current) setLog((l) => [row, ...l].slice(0, MAX_LOG));
  }, []);

  const flush = useCallback(async () => {
    if (busy.current) return;
    while (pending.current !== null && device.status === "connected") {
      const { line, swatch } = pending.current;
      pending.current = null;
      busy.current = true;
      try {
        const r = await device.run(line);
        if (r.ok) push({ swatch, ok: true, text: `${line} 보냈어요` });
        else if (/NameError/.test(r.error?.message ?? "")) push({ swatch, ok: false, text: `보드가 ${fn} 를 몰라요. 먼저 「실행」을 눌러 코드를 보드에 올려 주세요` });
        else push({ swatch, ok: false, text: `보드 코드에서 오류가 났어요: ${r.error?.message ?? ""}` });
      } catch (e) {
        push({ swatch, ok: false, text: e instanceof Error ? e.message : String(e) });
      } finally {
        busy.current = false;
      }
    }
  }, [device, fn, push]);

  useEffect(() => device.onStatus((s) => { if (s === "connected") void flush(); }), [device, flush]);

  /** quiet: 보드가 연결되지 않았을 때 알리지 않는다 (카메라가 계속 보내는 높이) */
  const send = useCallback((line: string, swatch = "#adb5bd", quiet = false) => {
    if (device.status === "disconnected" || device.status === "connecting") {
      if (!quiet) push({ swatch, ok: false, text: `${DEVICE_ERROR_MESSAGES.disconnected}. 위쪽 「보드 연결」을 누르고 「실행」해 주세요` });
      return;
    }
    pending.current = { line, swatch };
    void flush();
  }, [device, flush, push]);

  return { send, log };
}

function useCardSender(fake: boolean) {
  const { send, log } = useLineSender(fake, "on_card");
  const sendCard = useCallback((card: string) => send(onCardLine(card), CARD_SWATCH[card as VisionLabelId] ?? "#adb5bd"), [send]);
  return { send: sendCard, log };
}

export function SendLog({ log }: { log: LogRow[] }) {
  if (!log.length) return null;
  return (
    <ul className="grid gap-1 text-sm" aria-live="polite" data-testid="vision-log">
      {log.map((row, i) => (
        <li key={`${i}-${row.text}`} className={cn("flex items-center gap-1.5", i > 0 && "opacity-60", !row.ok && "text-destructive")}>
          <span className="size-2.5 shrink-0 rounded-full" style={{ background: row.swatch }} aria-hidden />
          <span className="break-keep">{row.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** 카메라 없이: 카드 단추를 눌러 보낸다 */
function ButtonsMode({ cards, fake }: { cards: readonly VisionLabelId[]; fake: boolean }) {
  const { send, log } = useCardSender(fake);
  const noun = visionNoun(cards);
  const objects = noun === "물건";
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground break-keep">AI 대신 내가 {objects ? "물건을" : "카드를"} 골라 보드에 알려 줘요. 단추를 누를 때마다 보드에서 <code>on_card("…")</code> 가 실행돼요.</p>
      <div className="flex flex-wrap gap-2">
        {cards.map((card) => (
          <Button key={card} variant="outline" className="h-11 gap-2 px-4 text-base" onClick={() => send(card)} data-testid={`vision-send-${card}`}>
            <span className="size-4 rounded-sm border" style={{ background: CARD_SWATCH[card] }} aria-hidden />
            {cardLabel(card, objects)}
            <Send className="size-4 opacity-60" />
          </Button>
        ))}
      </div>
      <SendLog log={log} />
    </div>
  );
}

function RgbNumbers({ rgb }: { rgb: Rgb | null }) {
  const names = ["빨강", "초록", "파랑"] as const;
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="vision-numbers">
      <span className="size-8 shrink-0 rounded-md border" style={{ background: rgb ? `rgb(${rgb.join(",")})` : "transparent" }} aria-hidden />
      {names.map((n, i) => (
        <span key={n} className="inline-flex items-baseline gap-1 rounded-md bg-muted px-2 py-1 font-mono text-sm tabular-nums">
          <span className="font-sans text-xs text-muted-foreground">{n}</span>{rgb ? rgb[i] : "–"}
        </span>
      ))}
    </div>
  );
}

/** 카메라로 가르치고 알아보기 */
function CameraMode({ chapterId, cards, fake }: { chapterId: string; cards: readonly VisionLabelId[]; fake: boolean }) {
  const noun = visionNoun(cards);
  const objects = noun === "물건";
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const featuresRef = useRef<number[] | null>(null);
  const steady = useRef(new Steady(STEADY_TICKS));
  const [on, setOn] = useState(false);
  const [error, setError] = useState<CameraErrorCode | null>(null);
  const [rgb, setRgb] = useState<Rgb | null>(null);
  const [guess, setGuess] = useState<Prediction | null>(null);
  const [autoSend, setAutoSend] = useState(true);
  const autoRef = useRef(autoSend);
  autoRef.current = autoSend;
  const version = useExamplesVersion();
  const { send, log } = useCardSender(fake);
  const sendRef = useRef(send);
  sendRef.current = send;
  const status = useDeviceStatus(fake);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setOn(false);
    setRgb(null);
    setGuess(null);
    steady.current.reset();
  }, []);

  const start = useCallback(async () => {
    setError(null);
    try {
      const stream = await openCamera();
      streamRef.current = stream;
      setOn(true);
    } catch (e) {
      setError(cameraErrorCode(e));
    }
  }, []);

  useEffect(() => stop, [stop]);

  // 카메라를 켜면 <video> 가 생긴 뒤 스트림을 건다
  useEffect(() => {
    const v = videoRef.current;
    if (!on || !v || !streamRef.current) return;
    v.srcObject = streamRef.current;
    void v.play().catch(() => undefined);
  }, [on]);

  // AI 가 화면을 읽는다: 숫자 → 특징 → 가장 가까운 예시 → (흔들림이 가라앉으면) 보드로
  useEffect(() => {
    if (!on) return;
    canvasRef.current ??= document.createElement("canvas");
    const id = window.setInterval(() => {
      const v = videoRef.current;
      const c = canvasRef.current;
      if (!v || !c) return;
      const px = grabRegion(v, CARD_BOX, c);
      if (!px) return;
      setRgb(meanRgb(px));
      const f = extractFeatures(px);
      featuresRef.current = f;
      const p = predict(examplesOf(chapterId).filter((e) => (cards as readonly string[]).includes(e.label)), f);
      setGuess(p);
      const settled = steady.current.push(p.label);
      if (settled && autoRef.current) sendRef.current(settled);
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [on, chapterId, cards]);

  const teach = (card: VisionLabelId) => {
    const f = featuresRef.current;
    if (!f) return;
    addExample(chapterId, card, f);
    steady.current.reset();
  };

  void version;
  const taught = cards.filter((c) => countOf(chapterId, c) > 0).length;
  const sure = guess?.label ?? null;

  return (
    <div className="grid gap-3">
      <div className="grid gap-3 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
        <div className="relative aspect-[4/3] overflow-hidden rounded-lg border bg-muted" data-testid="vision-camera">
          {on ? (
            <>
              <video ref={videoRef} className="size-full -scale-x-100 object-cover" autoPlay playsInline muted />
              <div
                className="pointer-events-none absolute rounded-md border-4 border-dashed border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.25)]"
                style={{ left: `${CARD_BOX.x * 100}%`, top: `${CARD_BOX.y * 100}%`, width: `${CARD_BOX.w * 100}%`, height: `${CARD_BOX.h * 100}%` }}
                aria-hidden
              />
              <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 rounded bg-black/60 px-2 py-0.5 text-xs whitespace-nowrap text-white">네모 안에 {objects ? "물건을" : "카드를"} 보여 줘요</span>
            </>
          ) : (
            <div className="flex size-full flex-col items-center justify-center gap-2 p-3 text-center text-sm text-muted-foreground">
              <Camera className="size-8 opacity-60" aria-hidden />
              <span className="break-keep">카메라 화면은 이 컴퓨터 안에서만 쓰고 저장하지 않아요</span>
              <Button onClick={() => void start()} data-testid="vision-camera-on"><Camera className="size-4" />카메라 켜기</Button>
            </div>
          )}
        </div>

        <div className="grid content-start gap-3">
          <div>
            <p className="mb-1 text-sm font-medium">AI 가 보는 숫자 <span className="font-normal text-muted-foreground">(네모 안의 평균 색)</span></p>
            <RgbNumbers rgb={rgb} />
          </div>
          <div data-testid="vision-guess" data-label={sure ?? ""}>
            <p className="mb-1 text-sm font-medium">AI 의 생각</p>
            {!on ? (
              <p className="text-sm text-muted-foreground">카메라를 켜면 보여요</p>
            ) : taught === 0 ? (
              <p className="text-sm text-muted-foreground break-keep">아직 배운 것이 없어요. {objects ? "물건을" : "카드를"} 네모에 보여 주고 「찰칵」으로 가르쳐요</p>
            ) : (
              <div className="grid gap-1">
                <p className="flex items-center gap-2 text-base font-semibold">
                  {sure ? (
                    <><span className="size-4 rounded-sm border" style={{ background: CARD_SWATCH[sure as VisionLabelId] }} aria-hidden />{cardLabel(sure, objects)}{sure === "none" ? "" : "!"}</>
                  ) : (
                    <span className="text-muted-foreground">잘 모르겠어요{guess?.best ? ` (${cardLabel(guess.best, objects)}일까?)` : ""}</span>
                  )}
                </p>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <span className="shrink-0">확신</span>
                  <Progress value={Math.round((guess?.confidence ?? 0) * 100)} className="h-2" aria-label="확신" />
                  <span className="w-10 shrink-0 text-right tabular-nums">{Math.round((guess?.confidence ?? 0) * 100)}%</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-2" data-testid="vision-teach">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">가르치기 <span className="font-normal text-muted-foreground">— {noun}마다 3번 이상, 조금씩 {objects ? "돌려" : "기울여"} 가며 찰칵</span></p>
          <Button variant="ghost" size="sm" onClick={() => clearExamples(chapterId, cards)} disabled={taught === 0}><RotateCcw className="size-4" />처음부터</Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {cards.map((card) => (
            <Button key={card} variant="outline" className="h-11 gap-2 px-3" disabled={!on} onClick={() => teach(card)} data-testid={`vision-teach-${card}`}>
              <span className="size-4 rounded-sm border" style={{ background: CARD_SWATCH[card] }} aria-hidden />
              {cardLabel(card, objects)}
              <Badge variant={countOf(chapterId, card) >= 3 ? "default" : "secondary"} className="tabular-nums">{countOf(chapterId, card)}</Badge>
            </Button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={autoSend} onCheckedChange={setAutoSend} data-testid="vision-autosend" />
          AI 가 알아보면 보드로 보내기
          {status !== "connected" && status !== "running" && <span className="text-muted-foreground">(보드를 연결하고 「실행」해요)</span>}
        </label>
        {on && <Button variant="ghost" size="sm" onClick={stop}><CameraOff className="size-4" />카메라 끄기</Button>}
      </div>
      {error && <p className="text-sm text-destructive break-keep" role="alert">{CAMERA_ERROR_MESSAGES[error]}</p>}
      <SendLog log={log} />
    </div>
  );
}

/* ───────────── 몸 인식 (kind: body · hand, lib-v1.15.0) ───────────── */

type BodyKind = "body" | "hand";

const BODY_ROWS: ReadonlyArray<{ key: keyof BodyHeights; name: string; color: string }> = [
  { key: "head", name: "머리", color: "#7048e8" },
  { key: "left", name: "왼손", color: "#1c7ed6" },
  { key: "right", name: "오른손", color: "#e8590c" },
];
const HAND_COLOR = "#e8590c";

/** 높이 숫자 막대 (0~100) */
function HeightBars({ kind, h }: { kind: BodyKind; h: BodyHeights | null }) {
  const rows = kind === "hand" ? [{ key: "hand", name: "손 높이", color: HAND_COLOR, v: h ? handHeight(h) : 0 }] : BODY_ROWS.map((r) => ({ ...r, v: h ? h[r.key] : 0 }));
  return (
    <div className="grid gap-1.5" data-testid="vision-heights">
      {rows.map((r) => (
        <div key={r.key} className="flex items-center gap-2 text-sm" data-key={r.key} data-value={r.v}>
          <span className="w-12 shrink-0 font-medium" style={{ color: r.color }}>{r.name}</span>
          <div className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full transition-[width]" style={{ width: `${r.v}%`, background: r.color }} />
          </div>
          <span className="w-8 shrink-0 text-right font-mono tabular-nums">{r.v}</span>
        </div>
      ))}
    </div>
  );
}

function bodyLine(kind: BodyKind, h: BodyHeights): { line: string; values: number[] } {
  return kind === "hand" ? { line: onHandLine(handHeight(h)), values: [handHeight(h)] } : { line: onBodyLine(h), values: [h.head, h.left, h.right] };
}

/** 카메라 없이: 밀대 · 자세 단추로 높이를 정해 보낸다 (AI 대신 내 손으로) */
function BodyButtons({ kind, fake }: { kind: BodyKind; fake: boolean }) {
  const fn = kind === "hand" ? "on_hand" : "on_body";
  const { send, log } = useLineSender(fake, fn);
  const [h, setH] = useState<BodyHeights>({ head: 70, left: 30, right: 30 });
  const last = useRef<number[] | null>(null);
  const put = (next: BodyHeights) => {
    setH(next);
    const { line, values } = bodyLine(kind, next);
    if (!changedEnough(last.current, values, 1)) return;
    last.current = values;
    send(line, kind === "hand" ? HAND_COLOR : "#7048e8");
  };
  const presets: ReadonlyArray<[string, BodyHeights]> = kind === "hand"
    ? [["낮게", { head: 70, left: 15, right: 15 }], ["가운데", { head: 70, left: 50, right: 50 }], ["높게", { head: 70, left: 90, right: 90 }]]
    : [["두 손 내리기", { head: 70, left: 30, right: 30 }], ["왼손 들기", { head: 70, left: 90, right: 30 }], ["오른손 들기", { head: 70, left: 30, right: 90 }], ["두 손 들기", { head: 70, left: 90, right: 90 }]];
  const rows = kind === "hand" ? [{ key: "left" as const, name: "손 높이", color: HAND_COLOR }] : BODY_ROWS;
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground break-keep">
        AI 대신 내가 높이를 정해 보드에 알려 줘요. 0 은 화면 맨 아래, 100 은 맨 위예요. 바꿀 때마다 보드에서 <code>{fn}(…)</code> 가 실행돼요.
      </p>
      <div className="flex flex-wrap gap-2">
        {presets.map(([name, value]) => (
          <Button key={name} variant="outline" className="h-10" onClick={() => put(value)} data-testid={`vision-preset-${name}`}>{name}</Button>
        ))}
      </div>
      <div className="grid gap-2">
        {rows.map((r) => (
          <label key={r.key} className="flex items-center gap-3 text-sm">
            <span className="w-14 shrink-0 font-medium" style={{ color: r.color }}>{r.name}</span>
            <Slider
              value={[h[r.key]]}
              min={0}
              max={100}
              step={1}
              aria-label={r.name}
              onValueChange={([v]) => put(kind === "hand" ? { ...h, left: v, right: v } : { ...h, [r.key]: v })}
            />
            <span className="w-8 shrink-0 text-right font-mono tabular-nums">{h[r.key]}</span>
          </label>
        ))}
      </div>
      <SendLog log={log} />
    </div>
  );
}

/** 카메라로: 몸 인식 AI 가 머리 · 두 손을 찾아 높이를 보낸다 */
function BodyCamera({ kind, fake }: { kind: BodyKind; fake: boolean }) {
  const fn = kind === "hand" ? "on_hand" : "on_body";
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<PoseDetector | null>(null);
  const last = useRef<number[] | null>(null);
  const [state, setState] = useState<"off" | "loading" | "on">("off");
  const [error, setError] = useState<string | null>(null);
  const [points, setPoints] = useState<BodyPoints | null>(null);
  const [autoSend, setAutoSend] = useState(true);
  const autoRef = useRef(autoSend);
  autoRef.current = autoSend;
  const { send, log } = useLineSender(fake, fn);
  const sendRef = useRef(send);
  sendRef.current = send;
  const status = useDeviceStatus(fake);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    detectorRef.current?.close();
    detectorRef.current = null;
    last.current = null;
    setPoints(null);
    setState("off");
  }, []);
  useEffect(() => stop, [stop]);

  const start = async () => {
    setError(null);
    setState("loading");
    try {
      streamRef.current = await openCamera();
    } catch (e) {
      setState("off");
      setError(CAMERA_ERROR_MESSAGES[cameraErrorCode(e)]);
      return;
    }
    try {
      detectorRef.current = await openPoseDetector();
    } catch {
      stop();
      setError("몸 인식 AI 를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요");
      return;
    }
    setState("on");
  };

  useEffect(() => {
    const v = videoRef.current;
    if (state !== "on" || !v || !streamRef.current) return;
    v.srcObject = streamRef.current;
    void v.play().catch(() => undefined);
    let t0 = -1;
    const id = window.setInterval(() => {
      const det = detectorRef.current;
      if (!det || v.readyState < 2) return;
      const now = performance.now();
      if (now <= t0) return;
      t0 = now;
      const p = det.detect(v, now);
      setPoints(p);
      if (!autoRef.current || !p) return;
      const { line, values } = bodyLine(kind, heightsOf(p));
      if (!changedEnough(last.current, values)) return;
      last.current = values;
      sendRef.current(line, kind === "hand" ? HAND_COLOR : "#7048e8", true);
    }, 100);
    return () => window.clearInterval(id);
  }, [state, kind]);

  const h = points ? heightsOf(points) : null;
  const dots = points ? (kind === "hand" ? BODY_ROWS.filter((r) => r.key !== "head") : BODY_ROWS) : [];
  return (
    <div className="grid gap-3">
      <div className="grid gap-3 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
        <div className="relative aspect-[4/3] overflow-hidden rounded-lg border bg-muted" data-testid="vision-camera">
          {state !== "off" ? (
            <>
              <video ref={videoRef} className="size-full -scale-x-100 object-cover" autoPlay playsInline muted />
              {points && kind === "body" && points.head.visible && (
                <div className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-white/80" style={{ top: `${points.head.y * 100}%` }} aria-hidden />
              )}
              {dots.map((r) => {
                const p = points?.[r.key];
                if (!p?.visible) return null;
                return (
                  <span
                    key={r.key}
                    className="pointer-events-none absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1"
                    style={{ left: `${(1 - p.x) * 100}%`, top: `${p.y * 100}%` }}
                    aria-hidden
                  >
                    <span className="size-4 rounded-full border-2 border-white" style={{ background: r.color }} />
                    <span className="rounded bg-black/60 px-1 text-xs text-white">{kind === "hand" ? "손" : r.name}</span>
                  </span>
                );
              })}
              {state === "loading" && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/40 p-3 text-center text-sm text-white">몸 인식 AI 를 준비하고 있어요 (처음엔 조금 걸려요)</span>
              )}
            </>
          ) : (
            <div className="flex size-full flex-col items-center justify-center gap-2 p-3 text-center text-sm text-muted-foreground">
              <Camera className="size-8 opacity-60" aria-hidden />
              <span className="break-keep">카메라에서 한 걸음 떨어져 머리와 두 손이 보이게 서요. 화면은 저장하지 않아요</span>
              <Button onClick={() => void start()} data-testid="vision-camera-on"><Camera className="size-4" />카메라 켜기</Button>
            </div>
          )}
        </div>
        <div className="grid content-start gap-3">
          <p className="text-sm font-medium">AI 가 찾은 높이 <span className="font-normal text-muted-foreground">(0 화면 아래 ~ 100 위)</span></p>
          <HeightBars kind={kind} h={h} />
          {state === "on" && !points && <p className="text-sm text-muted-foreground">사람이 보이지 않아요. 카메라에서 조금 떨어져 서 보세요</p>}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={autoSend} onCheckedChange={setAutoSend} data-testid="vision-autosend" />
          높이가 바뀌면 보드로 보내기
          {status !== "connected" && status !== "running" && <span className="text-muted-foreground">(보드를 연결하고 「실행」해요)</span>}
        </label>
        {state !== "off" && <Button variant="ghost" size="sm" onClick={stop}><CameraOff className="size-4" />카메라 끄기</Button>}
      </div>
      {error && <p className="text-sm text-destructive break-keep" role="alert">{error}</p>}
      <SendLog log={log} />
    </div>
  );
}

/** 「AI 눈」 패널 */
export function VisionPanel({ chapterId, vision, fake }: { chapterId: string; vision: Vision; fake: boolean }) {
  const kind = vision.kind ?? "card";
  const cards = vision.cards ?? [];
  const badge = vision.mode === "camera" ? (kind === "card" ? "카메라" : "카메라 · 몸 인식") : kind === "card" ? "단추로 보내기" : "밀대로 보내기";
  return (
    <section className="rounded-lg border bg-card p-3" aria-label="AI 눈" data-testid="vision-panel" data-mode={vision.mode} data-kind={kind}>
      <h3 className="mb-2 flex items-center gap-2 text-base font-semibold">
        <Eye className="size-5 text-primary" aria-hidden />AI 눈
        <Badge variant="secondary">{badge}</Badge>
      </h3>
      {kind === "card"
        ? (vision.mode === "camera" ? <CameraMode chapterId={chapterId} cards={cards} fake={fake} /> : <ButtonsMode cards={cards} fake={fake} />)
        : (vision.mode === "camera" ? <BodyCamera kind={kind} fake={fake} /> : <BodyButtons kind={kind} fake={fake} />)}
    </section>
  );
}
