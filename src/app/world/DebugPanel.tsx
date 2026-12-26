import { X } from "lucide-react";
import { KIND_NAME, type WorldEvent } from "@/track/world/events";
import type { DeviceEntry } from "@/track/world/deviceState";
import type { PyError, PyState } from "@/pysim";
import type { LinkInfo } from "./bridge";
import type { RunMode } from "./runtime";

/*
 * 디버깅 패널: 관찰한 값만 보여 준다.
 *   센서가 잰 값 · 코드가 내린 명령 · 그 값이 어디서 왔는지(실제 보드 / 화면 속 보드) · 얼마나 전의 값인지.
 * 학생 코드의 조건이 참이었는지는 아직 알 수 없어 적지 않는다 (추측해서 적지 않는다).
 */

/** 부품 이름 (배선의 종류 → 화면 글) */
const MODULE: Record<string, string> = {
  led: "LED", rgb: "RGB LED", button: "버튼", touch: "터치", tilt: "기울기", gyro: "자이로 센서", buzzer: "부저", pot: "손잡이", photo: "빛 센서", servo: "서보",
  ultrasonic: "초음파", oled: "OLED", dht: "온습도", pir: "사람 감지", sound: "소리", flame: "불꽃", soil: "토양 수분", water: "수위", relay: "릴레이",
  joystick: "조이스틱", fan: "팬", obstacle: "장애물", neopixel: "네오픽셀", pin: "핀",
};

export type DebugSnapshot = {
  entries: DeviceEntry[];
  recent: WorldEvent[];
  now: number;
  lines: number;
  gaps: number;
  fps: number;
  quality: number;
};

/** 품질 단계 (perf.tsx 의 STEPS 와 같은 차례): 느리면 해상도부터, 그다음 그림자를 내린다 */
const QUALITY = ["해상도 2배 · 그림자", "해상도 1.5배 · 그림자", "해상도 1배 · 그림자", "해상도 1배 · 그림자 끔", "해상도 0.75배 · 그림자 끔"];

const NATURE = { measured: "잰 값", commanded: "명령", status: "상태" } as const;

function valueText(e: WorldEvent): string {
  if (Array.isArray(e.value)) return e.value.join(", ");
  if (e.kind === "display_text") return String(e.value).split("\n").join(" / ");
  if (e.kind === "ultrasonic_distance" && Number(e.value) >= 999) return "못 들음";
  if (e.kind === "buzzer" && Number(e.value) === 0) return "조용";
  return `${e.value}${e.unit ? ` ${e.unit}` : ""}`;
}

const name = (e: WorldEvent) => `${MODULE[e.module] ?? e.module}${e.pin !== null ? ` ${e.pin}번` : ""}`;

const LINK_TEXT: Record<LinkInfo["state"], string> = {
  idle: "보드에서 실행하면 값이 와요",
  starting: "보드가 값을 보내기를 기다려요",
  silent: "보드에서 값이 오지 않아요. 코드가 타이머 3번을 쓰거나 연결이 불안정하면 이럴 수 있어요",
  live: "보드가 값을 보내고 있어요",
  stale: "값이 끊겼어요. 아래는 마지막으로 본 값이에요",
  unlinked: "보드에서 돌고 있지만 값을 받을 수 없어요",
  fake: "가짜 보드라 값이 오지 않아요",
  ended: "실행이 끝났어요. 아래는 마지막으로 본 값이에요",
};

type Props = { mode: RunMode; link: LinkInfo; snap: DebugSnapshot; py: { state: PyState; error?: PyError }; running: boolean; onClose(): void };

export function DebugPanel({ mode, link, snap, py, running, onClose }: Props) {
  const real = mode === "real";
  const old = real && link.state !== "live";
  return (
    <section className="absolute right-3 bottom-14 flex max-h-[min(30rem,calc(100%-8rem))] w-[min(24rem,calc(100%-1.5rem))] flex-col overflow-hidden rounded-lg border border-black/10 bg-white/95 text-sm text-[#1d2733] shadow-sm" aria-label="디버깅" data-testid="world-debug">
      <header className="flex items-center justify-between gap-2 border-b border-black/10 px-3.5 py-2">
        <h2 className="font-semibold">디버깅</h2>
        <button type="button" onClick={onClose} className="rounded p-1 outline-none hover:bg-black/5 focus-visible:ring-2 focus-visible:ring-[#1d2733]/50" aria-label="디버깅 닫기"><X className="size-4" /></button>
      </header>
      <div className="min-h-0 overflow-y-auto px-3.5 py-2.5">
        <p className="break-keep text-[#3a4654]" data-testid="world-debug-source" data-link={real ? link.state : "virtual"}>
          {real ? LINK_TEXT[link.state] : running ? `화면 속 보드에서 ${mode === "code" ? "내 코드" : "완성 예시"}가 돌고 있어요` : "멈춰 있어요"}
          {real && link.state === "ended" && link.error ? " (오류로 멈췄어요 — 편집기의 콘솔을 봐요)" : ""}
        </p>
        {real && link.note && <p className="mt-1 break-keep text-[#9c3a00]">{link.note}</p>}
        {mode === "code" && py.state === "error" && <p className="mt-1 break-keep text-[#9c3a00]" data-testid="world-debug-error">{py.error?.say.join(" ") ?? "내 코드가 오류로 멈췄어요."}</p>}

        <table className="mt-2.5 w-full border-collapse" data-testid="world-debug-table">
          <caption className="sr-only">장치마다 지금 값</caption>
          <thead>
            <tr className="border-b border-black/10 text-left text-xs text-[#5c6875]">
              <th scope="col" className="py-1 pr-2 font-medium">장치</th>
              <th scope="col" className="py-1 pr-2 font-medium">무엇</th>
              <th scope="col" className="py-1 pr-2 text-right font-medium">값</th>
              <th scope="col" className="py-1 font-medium">종류</th>
            </tr>
          </thead>
          <tbody>
            {snap.entries.length === 0 && <tr><td colSpan={4} className="py-2 text-[#5c6875]">아직 본 값이 없어요</td></tr>}
            {snap.entries.map(({ latest: e }) => {
              // 실제 보드: 이 장치의 값을 마지막으로 받은 지 오래면 그 나이를 적는다 (보드는 0.5초마다 모든 값을 다시 보낸다 —
              // 그런데도 오래됐다면 그 장치만 값이 오지 않는 것이다. 초음파는 코드가 잴 때만 값이 온다)
              const age = real ? (snap.now - e.at) / 1000 : 0, aged = age > 2;
              return (
                <tr key={`${e.device}|${e.kind}`} className={old || aged ? "border-b border-black/5 text-[#7a8591]" : "border-b border-black/5"}>
                  <th scope="row" className="py-1 pr-2 text-left font-normal whitespace-nowrap">{name(e)}</th>
                  <td className="py-1 pr-2 text-[#5c6875]">{KIND_NAME[e.kind]}</td>
                  <td className="max-w-32 truncate py-1 pr-2 text-right font-mono tabular-nums" title={valueText(e)}>{valueText(e)}</td>
                  <td className="py-1 whitespace-nowrap">{NATURE[e.nature]}{aged ? ` · ${Math.round(age)}초 전` : ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-1.5 text-xs break-keep text-[#5c6875]">「명령」 은 코드가 내린 값이에요. 서보가 실제로 그 각도까지 돌았는지는 보드도 알 수 없어요.</p>

        {snap.recent.length > 0 && (
          <>
            <h3 className="mt-3 text-xs font-medium text-[#5c6875]">바뀐 차례 (새것이 아래)</h3>
            <ol className="mt-1 space-y-0.5 font-mono text-xs" data-testid="world-debug-log">
              {snap.recent.map((e, k) => (
                <li key={`${e.seq}-${e.device}-${e.kind}-${k}`} className="flex justify-between gap-2">
                  <span className="truncate">{name(e)} · {KIND_NAME[e.kind]}</span>
                  <span className="shrink-0 tabular-nums">{valueText(e)} <span className="text-[#7a8591]">{Math.max(0, (snap.now - e.at) / 1000).toFixed(1)}초 전</span></span>
                </li>
              ))}
            </ol>
          </>
        )}

        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 border-t border-black/10 pt-2 text-xs text-[#5c6875]">
          <dt>값이 온 곳</dt><dd className="text-right">{real ? "실제 보드" : "화면 속 보드"}</dd>
          {real && <><dt>받은 줄</dt><dd className="text-right tabular-nums">{snap.lines}줄 (빠진 줄 {snap.gaps})</dd></>}
          <dt>화면 빠르기</dt><dd className="text-right tabular-nums" data-testid="world-fps">{snap.fps ? `${snap.fps} FPS · ${QUALITY[snap.quality] ?? ""}` : "재는 중"}</dd>
        </dl>
        <p className="mt-2 text-xs break-keep text-[#5c6875]">코드의 조건이 참이었는지는 아직 보여 주지 못해요. 센서값과 명령을 견주어 직접 따져 봐요.</p>
      </div>
    </section>
  );
}
