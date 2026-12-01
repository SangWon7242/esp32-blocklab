import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Camera, CameraOff, Eye, RotateCcw, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import type { AiCardId } from "@/aicard/cards";
import { DEVICE_ERROR_MESSAGES, type DeviceStatus } from "@/device";
import { cn } from "@/lib/utils";
import type { Vision } from "@/track/schema";
import { CAMERA_ERROR_MESSAGES, CARD_BOX, cameraErrorCode, grabRegion, openCamera, type CameraErrorCode } from "@/vision/camera";
import { extractFeatures, meanRgb, predict, Steady, type Prediction, type Rgb } from "@/vision/classifier";
import { addExample, CARD_SWATCH, cardLabel, clearExamples, countOf, examplesOf, subscribeExamples } from "@/vision/store";
import { sharedDevices } from "../lab/sharedDevice";

/*
 * 피지컬 AI 「AI 눈」 패널 (실행 · 미션 단계의 vision 키, lib-v1.14.0).
 * - buttons: 카메라 없이 카드 단추로 보드에 on_card("<카드>") 를 보낸다 (AI 대신 내 손으로 — 약속부터 익힌다)
 * - camera:  노트북 카메라로 카드를 보여 주며 「찰칵」으로 가르치고(kNN), AI 가 알아본 카드를 보드로 보낸다.
 *            카드 네모의 평균 색을 숫자 셋으로 보여 준다 (사진은 숫자다). 사진은 저장하지 않는다 — 기억하는 것은 숫자뿐.
 * 보드는 편집기와 같은 공유 장치다. 학생이 「실행」으로 def on_card 를 올려 두면, 보낼 때마다 on_card("…") 한 줄을 실행한다.
 */

/** AI 가 화면을 읽는 간격 */
const TICK_MS = 150;
/** 같은 결과가 이만큼 이어져야 보드로 보낸다 (카드를 드는 도중 흔들림을 보내지 않게) */
const STEADY_TICKS = 4;
const MAX_LOG = 4;

type LogRow = { card: string; ok: boolean; text: string };

/** 보드에 보낼 한 줄 */
export const onCardLine = (card: string) => `on_card("${card}")`;

function useDeviceStatus(fake: boolean): DeviceStatus {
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

/** 보드로 보내기: 한 번에 하나. 보드가 바쁘면 마지막 것 하나만 기다렸다 보낸다 */
function useCardSender(fake: boolean) {
  const device = sharedDevices().get(fake);
  const [log, setLog] = useState<LogRow[]>([]);
  const busy = useRef(false);
  const pending = useRef<string | null>(null);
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
      const card = pending.current;
      pending.current = null;
      busy.current = true;
      try {
        const r = await device.run(onCardLine(card));
        if (r.ok) push({ card, ok: true, text: `${onCardLine(card)} 보냈어요` });
        else if (/NameError/.test(r.error?.message ?? "")) push({ card, ok: false, text: "보드가 on_card 를 몰라요. 먼저 「실행」을 눌러 코드를 보드에 올려 주세요" });
        else push({ card, ok: false, text: `보드 코드에서 오류가 났어요: ${r.error?.message ?? ""}` });
      } catch (e) {
        push({ card, ok: false, text: e instanceof Error ? e.message : String(e) });
      } finally {
        busy.current = false;
      }
    }
  }, [device, push]);

  useEffect(() => device.onStatus((s) => { if (s === "connected") void flush(); }), [device, flush]);

  const send = useCallback((card: string) => {
    if (device.status === "disconnected" || device.status === "connecting") {
      push({ card, ok: false, text: `${DEVICE_ERROR_MESSAGES.disconnected}. 위쪽 「보드 연결」을 누르고 「실행」해 주세요` });
      return;
    }
    pending.current = card;
    void flush();
  }, [device, flush, push]);

  return { send, log };
}

function SendLog({ log }: { log: LogRow[] }) {
  if (!log.length) return null;
  return (
    <ul className="grid gap-1 text-sm" aria-live="polite" data-testid="vision-log">
      {log.map((row, i) => (
        <li key={`${i}-${row.text}`} className={cn("flex items-center gap-1.5", i > 0 && "opacity-60", !row.ok && "text-destructive")}>
          <span className="size-2.5 shrink-0 rounded-full" style={{ background: CARD_SWATCH[row.card as AiCardId] ?? "#adb5bd" }} aria-hidden />
          <span className="break-keep">{row.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** 카메라 없이: 카드 단추를 눌러 보낸다 */
function ButtonsMode({ cards, fake }: { cards: readonly AiCardId[]; fake: boolean }) {
  const { send, log } = useCardSender(fake);
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground break-keep">AI 대신 내가 카드를 골라 보드에 알려 줘요. 단추를 누를 때마다 보드에서 <code>on_card("…")</code> 가 실행돼요.</p>
      <div className="flex flex-wrap gap-2">
        {cards.map((card) => (
          <Button key={card} variant="outline" className="h-11 gap-2 px-4 text-base" onClick={() => send(card)} data-testid={`vision-send-${card}`}>
            <span className="size-4 rounded-sm border" style={{ background: CARD_SWATCH[card] }} aria-hidden />
            {cardLabel(card)}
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
function CameraMode({ chapterId, cards, fake }: { chapterId: string; cards: readonly AiCardId[]; fake: boolean }) {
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

  const teach = (card: AiCardId) => {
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
              <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 rounded bg-black/60 px-2 py-0.5 text-xs whitespace-nowrap text-white">네모 안에 카드를 보여 줘요</span>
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
              <p className="text-sm text-muted-foreground break-keep">아직 배운 것이 없어요. 카드를 네모에 보여 주고 「찰칵」으로 가르쳐요</p>
            ) : (
              <div className="grid gap-1">
                <p className="flex items-center gap-2 text-base font-semibold">
                  {sure ? (
                    <><span className="size-4 rounded-sm border" style={{ background: CARD_SWATCH[sure as AiCardId] }} aria-hidden />{cardLabel(sure)}{sure === "none" ? "" : "!"}</>
                  ) : (
                    <span className="text-muted-foreground">잘 모르겠어요{guess?.best ? ` (${cardLabel(guess.best)}일까?)` : ""}</span>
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
          <p className="text-sm font-medium">가르치기 <span className="font-normal text-muted-foreground">— 카드마다 3번 이상, 조금씩 기울여 가며 찰칵</span></p>
          <Button variant="ghost" size="sm" onClick={() => clearExamples(chapterId, cards)} disabled={taught === 0}><RotateCcw className="size-4" />처음부터</Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {cards.map((card) => (
            <Button key={card} variant="outline" className="h-11 gap-2 px-3" disabled={!on} onClick={() => teach(card)} data-testid={`vision-teach-${card}`}>
              <span className="size-4 rounded-sm border" style={{ background: CARD_SWATCH[card] }} aria-hidden />
              {cardLabel(card)}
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

/** 「AI 눈」 패널 */
export function VisionPanel({ chapterId, vision, fake }: { chapterId: string; vision: Vision; fake: boolean }) {
  return (
    <section className="rounded-lg border bg-card p-3" aria-label="AI 눈" data-testid="vision-panel" data-mode={vision.mode}>
      <h3 className="mb-2 flex items-center gap-2 text-base font-semibold">
        <Eye className="size-5 text-primary" aria-hidden />AI 눈
        <Badge variant="secondary">{vision.mode === "camera" ? "카메라" : "단추로 보내기"}</Badge>
      </h3>
      {vision.mode === "camera" ? <CameraMode chapterId={chapterId} cards={vision.cards} fake={fake} /> : <ButtonsMode cards={vision.cards} fake={fake} />}
    </section>
  );
}
