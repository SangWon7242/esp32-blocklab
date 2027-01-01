import { useEffect, useState, useRef } from "react";
import { useViewerApi, type ViewerState } from "../track/wiring3d/store";
import { isField } from "@/track/world/field";
import { pads } from "@/track/world/fieldInputs";
import { useSimStep } from "./WorldCanvas";
import { ArcadeArt } from "./ArcadeArt";
import "./arcade.css";

const bindings: Record<string, string[]> = {
  "30": ["ArrowDown", "Enter", "Backspace", "KeyA", "KeyB"],
  "35": ["Digit1", "Digit2", "Space"],
  "36": ["Space", "KeyA", "KeyB", "KeyC"],
  "41": ["ArrowLeft", "ArrowRight"],
  "42": ["Space"],
  "43": ["Space", "Digit1", "Digit2", "Digit3", "Digit4"],
  "48": ["Digit1", "Digit2", "Digit3", "Digit4"],
};
const keyNames: Record<string, string> = {
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowDown: "↓",
  Enter: "↵",
  Space: "SPACE",
  Backspace: "⌫",
};
export const isArcadeLesson = (chapter: string) => Object.hasOwn(bindings, chapter.slice(0, 2));

function actionsFor(id: string) {
  if (id === "30-button-menu")
    return ["이동", "선택", "뒤로", "실행", "정지 / 초기화"].map((name, i) => ({
      name,
      act: (sim: NonNullable<ViewerState["sim"]>) => {
        const d = sim.devices.find((d) => d.kind === "button" && d.pin === [14, 27, 26, 25, 33][i]);
        if (d) sim.tap(d.part);
      },
    }));
  return isField(id) ? Object.entries(pads[id]).map(([name, act]) => ({ name, act })) : [];
}

type Props = {
  chapter: string;
  raw: boolean;
  running: boolean;
  real: boolean;
  example: boolean;
  restart: () => void;
  onFrame: (s: ViewerState, dt: number) => void;
  blocked: boolean;
};
export function OledArcade({ chapter, raw, running, real, example, restart, onFrame, blocked }: Props) {
  const api = useViewerApi(),
    step = useSimStep(onFrame),
    id = chapter.slice(0, 2);
  const [frame, setFrame] = useState<{ lines: string[]; beat: number }>({ lines: [], beat: -1 });
  const actions = actionsFor(chapter);
  const keys = bindings[id] ?? [];
  const knob = api.getState().devices.find((d) => d.kind === "pot");
  const [held, setHeld] = useState(-1);
  const release = useRef<number | undefined>(undefined);
  const ended = keys.length > 0 && frame.lines.some((row) => /^(GAME OVER|END)$/.test(row.trim()));
  const ready = example && !running;
  const pendingMove = useRef<number | undefined>(undefined);
  const fire = (i: number) => {
    const s = api.getState();
    if (real || s.world?.real || !s.sim || !s.running) return;
    if (id === "41" && example) {
      // 한 번 누르면 한 칸만 이동한다. 다음 게임 틱까지 짧은 탭을 보존한다.
      const column = s.sim.outputs.oled?.[4]?.search(/[@X]/);
      if (column === undefined || column < 0 || (column === 0 && i === 0) || (column === 8 && i === 1)) return;
      s.sim.releaseTaps();
      pendingMove.current = column;
    }
    actions[i]?.act(s.sim);
    setHeld(i);
    window.clearTimeout(release.current);
    release.current = window.setTimeout(() => setHeld(-1), 135);
  };
  useEffect(() => () => window.clearTimeout(release.current), []);
  useEffect(() => {
    if (real || blocked) return;
    const key = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.isComposing ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      )
        return;
      if (e.target instanceof HTMLButtonElement && (e.code === "Enter" || e.code === "Space")) return;
      const i = keys.indexOf(e.code);
      if ((ready || ended) && example && e.code === "Space") {
        e.preventDefault();
        if (!e.repeat) restart();
        return;
      }
      if (i < 0 || !running) return;
      e.preventDefault();
      if (!e.repeat || id === "41") fire(i);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  useEffect(() => {
    let raf = 0,
      prev = performance.now(),
      last = "",
      count = 0,
      start = prev;
    function tick(now: number) {
      step(Math.max(0, now - prev) / 1000);
      prev = now;
      const s = api.getState();
      if (now - start >= 500 && s.world) {
        s.world.fps = Math.round((++count * 1000) / (now - start));
        start = now;
        count = 0;
      } else count++;
      const lines = s.running ? (s.sim?.outputs.oled ?? []) : [];
      if (pendingMove.current !== undefined && lines[4]?.search(/[@X]/) !== pendingMove.current) {
        s.sim?.releaseTaps();
        pendingMove.current = undefined;
      }
      const sr = id === "48" ? s.devices.find((d) => d.kind === "shift595") : undefined;
      let beat = -1;
      if (sr && s.sim && s.running) for (let i = 0; i < 8; i++) if (s.sim.outputs.pins[sr.base + i]) beat = i;
      const stamp = beat + ":" + lines.join("\n");
      if (stamp !== last) {
        last = stamp;
        setFrame({ lines, beat });
      }
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [api, step, id]);
  const waiting =
    ready && keys.length
      ? ["SPACE", id === "41" ? "낙하물 피하기" : id === "48" ? "리듬 게임" : "다시 시작"]
      : [real ? "보드 OLED 대기 중" : "실행을 눌러 주세요"];
  const lines = !running
    ? waiting
    : !raw && id === "35" && example && !frame.lines.length
      ? ["뿅망치 준비 중", "손 12cm → 도전"]
      : frame.lines;
  const [portrait, setPortrait] = useState(false);
  useEffect(() => {
    const media = matchMedia("(orientation: portrait)");
    const resize = () => setPortrait(media.matches);
    resize();
    media.addEventListener("change", resize);
    return () => media.removeEventListener("change", resize);
  }, []);
  const tall =
    portrait &&
    running &&
    !raw &&
    !ended &&
    ((id === "41" && /[@X]/.test(lines[4] ?? "")) ||
      (id === "48" && /^PRESS [1-4]$/.test(lines[0]?.trim() ?? "")) ||
      (id === "43" && /^(S:|You Like Chick)/.test(lines.join("").trim())));
  const view = tall ? "245 -116 510 732" : "0 0 1000 500";
  return (
    <div className="oa-shell" data-testid="oled-arcade">
      <div
        className="oa-stage"
        onClick={(e) => {
          if (real || blocked) return;
          if (ready || (ended && example)) {
            restart();
            return;
          }
          if (!running || raw) return;
          const pad = (e.target as Element).closest("[data-pad]");
          if (id === "36" && lines.some((row) => row.includes("PRESS START"))) fire(0);
          else if (pad) fire(Number(pad.getAttribute("data-pad")));
          else if (id === "42") fire(0);
          else if (id === "41") {
            const box = e.currentTarget.getBoundingClientRect();
            fire(e.clientX < box.left + box.width / 2 ? 0 : 1);
          }
        }}
      >
        <svg
          className={tall ? "oa-tall" : undefined}
          viewBox={view}
          role="img"
          aria-label={"OLED " + lines.join(" ")}
          data-testid="oled-screen"
        >
          {ready && !raw && (id === "41" || id === "48") ? (
            <g>
              <rect width="1000" height="500" rx="24" fill="#121e3b" />
              {Array.from({ length: 17 }, (_, i) => (
                <path key={i} d={`M500 270L${i * 125 - 500} 500`} stroke="#384679" strokeWidth="3" />
              ))}
              {[305, 343, 396, 466].map((y) => (
                <path key={y} d={`M0 ${y}H1000`} stroke="#384679" strokeWidth="3" />
              ))}
              <text x="500" y="103" fill="#7df0c8" fontSize="24" textAnchor="middle">
                OLED ARCADE • {id}
              </text>
              <text x="500" y="210" fill="white" fontSize="68" textAnchor="middle">
                {waiting[1]}
              </text>
              <text x="500" y="270" fill="#ffce69" fontSize="28" textAnchor="middle">
                {id === "41" ? "←  →   좌우로 움직여 운석을 피하세요" : "불빛이 아래 칸에 닿을 때 1 ~ 4를 누르세요"}
              </text>
              <rect x="308" y="338" width="384" height="84" rx="19" fill="#7df0c8" />
              <text x="500" y="390" textAnchor="middle" fontSize="31" fill="#101e34">
                SPACE · 시작
              </text>
            </g>
          ) : (
            <ArcadeArt id={id} lines={lines} beat={frame.beat} raw={raw || !running} />
          )}
        </svg>
      </div>
      {real && id === "48" && !raw && running && (
        <p className="text-center text-sm pb-3">박자는 보드의 LED를 보고 맞춰 주세요.</p>
      )}
      {!real && (
        <div className="oa-controls">
          {running &&
            actions.map(({ name }, i) => (
              <button
                key={name}
                type="button"
                className="oa-key"
                aria-pressed={held === i}
                onPointerDown={(e) => {
                  if (e.button === 0) {
                    e.preventDefault();
                    fire(i);
                  }
                }}
                onClick={(e) => {
                  if (e.detail === 0) fire(i);
                }}
              >
                {keys[i] && <kbd>{keyNames[keys[i]] ?? keys[i].replace(/^(Digit|Key)/, "")}</kbd>}
                <span>{name}</span>
              </button>
            ))}
          {knob && (
            <label className="oa-dial">
              {id === "42" ? "속도" : "손잡이"}
              <input
                type="range"
                min={0}
                max={100}
                defaultValue={Math.round((api.getState().sim?.inputs.knob[knob.part] ?? 0.5) * 100)}
                onPointerUp={(e) => e.currentTarget.blur()}
                onChange={(e) => {
                  const s = api.getState();
                  if (s.sim && !s.world?.real) s.sim.inputs.knob[knob.part] = +e.target.value / 100;
                }}
              />
            </label>
          )}
          {example && (
            <button
              type="button"
              className={ready || ended ? "oa-key" : "oa-reset"}
              onClick={(e) => {
                e.currentTarget.blur();
                restart();
              }}
            >
              {ready ? (keys.length ? "게임 시작" : "실행") : "다시 시작"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
