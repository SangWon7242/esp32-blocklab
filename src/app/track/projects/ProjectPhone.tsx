import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Loader2, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useHost, type PhoneLink } from "@/host/HostContext";
import { PHONE_MINUTES, phoneGate, phoneState } from "@/track/projects/phone";
import type { Recipe } from "@/track/projects/recipe";
import type { Inputs } from "@/track/sim/engine";

/*
 * 폰으로 조작하기 (화면 쪽): QR 을 띄우고, 폰이 보낸 것을 따져서(phone.ts) 모형의 세상에 옮긴다.
 * 호스트가 길을 주지 않으면(host.phone 없음) 단추를 그리지 않는다.
 */

type Options = {
  chapterId: string;
  recipe: Recipe | null;
  /** 부품 id → 부품 번호 (장면의 index) */
  part: Readonly<Record<string, number>> | null;
  /** 모형의 세상을 고친다 (3D 화면이 듣고 있다) */
  emit(apply: (inputs: Inputs) => void): void;
  /** 좁은 자리에서는 쓰지 않는다 */
  enabled: boolean;
};

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export function usePhoneControl({ chapterId, recipe, part, emit, enabled }: Options): { node: ReactNode; onSet(on: boolean): void } {
  const host = useHost();
  const phone = enabled ? host.phone : undefined;
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState<PhoneLink | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [left, setLeft] = useState(0);
  const linkRef = useRef<PhoneLink | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const on = useRef(false);
  const connectedRef = useRef(false);
  const emitRef = useRef(emit);
  emitRef.current = emit;

  const stop = useCallback(() => {
    stopRef.current?.();
    stopRef.current = null;
    linkRef.current = null;
    connectedRef.current = false;
    setLink(null);
    setConnected(false);
  }, []);
  // 화면을 떠나거나 프로젝트가 바뀌면 끊는다
  useEffect(() => stop, [stop, chapterId]);

  async function start() {
    if (!phone || !recipe || !part || busy) return;
    stop();
    setError(null);
    setBusy(true);
    setOpen(true);
    try {
      const next = await phone.open(chapterId);
      const gate = phoneGate(recipe, part);
      const until = Math.min(next.expiresAt, Date.now() + PHONE_MINUTES * 60_000);
      const unsubscribe = next.subscribe((raw) => {
        const apply = gate.accept(raw, Date.now());
        if (!apply) return;
        emitRef.current(apply);
        if (!connectedRef.current) {
          connectedRef.current = true;
          setConnected(true);
          setOpen(false);
          next.send?.(phoneState(on.current));
        }
      });
      const tick = () => {
        const seconds = Math.max(0, Math.round((until - Date.now()) / 1000));
        setLeft(seconds);
        if (seconds <= 0) stop();
      };
      const timer = setInterval(tick, 1000);
      stopRef.current = () => { clearInterval(timer); unsubscribe(); next.close(); };
      linkRef.current = next;
      setLink(next);
      tick();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "폰 조작을 열지 못했어요. 잠시 뒤에 다시 해 보세요.");
    } finally {
      setBusy(false);
    }
  }

  const onSet = useCallback((value: boolean) => {
    if (on.current === value) return;
    on.current = value;
    if (connectedRef.current) linkRef.current?.send?.(phoneState(value));
  }, []);

  const node = useMemo(() => {
    if (!phone || !recipe) return null;
    return (
      <>
        {link && connected ? (
          <span className="inline-flex h-8 items-center gap-1.5 rounded-md border bg-background/95 pr-1 pl-2 text-sm shadow-xs" data-testid="project-phone-on">
            <Smartphone className="size-3.5" />폰 조작 중 <span className="font-mono tabular-nums text-muted-foreground">{clock(left)}</span>
            <Button type="button" size="sm" variant="ghost" className="h-6 px-1.5" onClick={stop} data-testid="project-phone-stop">끊기</Button>
          </span>
        ) : (
          <Button type="button" size="sm" variant="outline" className="h-8 bg-background/90" onClick={() => (link ? setOpen(true) : void start())} data-testid="project-phone-open">
            <Smartphone className="size-3.5" />폰으로 조작
          </Button>
        )}
        <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (!next && !connectedRef.current) stop(); }}>
          <DialogContent className="sm:max-w-md" data-testid="project-phone-dialog">
            <DialogTitle>폰으로 조작하기</DialogTitle>
            <DialogDescription>폰 카메라로 QR 을 찍으면, 폰이 이 프로젝트의 센서가 돼요. 폰에서 값을 바꾸면 화면의 모형이 따라 움직여요.</DialogDescription>
            {error ? (
              <p className="text-sm text-destructive" role="alert">{error}</p>
            ) : link ? (
              <div className="flex flex-col items-center gap-3">
                <Qr url={link.url} />
                <p className="text-sm text-muted-foreground" aria-live="polite">폰을 기다리고 있어요 · 남은 시간 <span className="font-mono tabular-nums">{clock(left)}</span></p>
              </div>
            ) : (
              <p className="flex h-40 items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />주소를 만들고 있어요</p>
            )}
            <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed break-keep text-muted-foreground">
              <li>{PHONE_MINUTES}분이 지나거나 창을 닫으면 저절로 끊겨요.</li>
              <li>먼저 이어진 폰 한 대만 조작할 수 있어요.</li>
              <li>폰에는 내 이름 · 코드 · 기록이 보이지 않아요. 로그인도 하지 않아요.</li>
            </ul>
          </DialogContent>
        </Dialog>
      </>
    );
  // start 는 그릴 때마다 새로 만들어지지만 위 상태가 바뀔 때만 다시 그리면 된다
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone, recipe, link, connected, left, open, error, busy, stop]);

  return { node, onSet };
}

/** QR 그림 (검은 칸을 SVG 한 줄로). 주소는 화면에 글자로 보이지 않는다 */
function Qr({ url }: { url: string }) {
  const [path, setPath] = useState<{ d: string; size: number } | null>(null);
  useEffect(() => {
    let alive = true;
    void import("qrcode-generator").then((m) => {
      const qr = m.default(0, "M");
      qr.addData(url);
      qr.make();
      const size = qr.getModuleCount();
      let d = "";
      for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) if (qr.isDark(row, col)) d += `M${col} ${row}h1v1h-1z`;
      if (alive) setPath({ d, size });
    });
    return () => { alive = false; };
  }, [url]);
  if (!path) return <div className="size-56" />;
  const quiet = 4;
  return (
    <svg viewBox={`${-quiet} ${-quiet} ${path.size + quiet * 2} ${path.size + quiet * 2}`} className="size-56 rounded-lg border bg-white" role="img" aria-label="폰으로 찍는 QR" data-testid="project-phone-qr" data-url={url} shapeRendering="crispEdges">
      <path d={path.d} fill="#111" />
    </svg>
  );
}
