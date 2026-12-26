import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { StoreApi } from "zustand";
import { behaviorFor } from "@/track/sim/behaviors";
import { readDevices, type Device } from "@/track/sim/circuit";
import { defaultInputs, Simulator, type Behavior } from "@/track/sim/engine";
import { getChapter } from "@/track/content";
import { parseProjectId } from "@/track/projects/recipe";
import { projectBehavior, projectDevices } from "@/track/projects/sim";
import { pyBehavior, pysimSupported, type PyBehavior, type PyError, type PyState } from "@/pysim";
import { useBoardChoice } from "../board/boardChoice";
import { resolveBoardImage } from "../track/Illustration";
import { useScene3D } from "../track/useScene3D";
import type { ViewerState, WorldRuntime } from "../track/wiring3d/store";

/*
 * 월드 엔진: 그 챕터의 장치 목록으로 시뮬레이션을 만들고, 고른 모드의 동작을 건다.
 *   example — 완성 예시 (behaviors/chNN.ts · 자율 프로젝트의 규칙)
 *   code    — 편집기의 내 코드를 가상으로 실행 (pysim). 실행할 수 없으면 이유를 알리고 멈춘다 — 예시로 바꿔 움직이지 않는다
 *   real    — 실제 보드: 보드가 보낸 값만 옮기는 거울 동작 (bridge 가 준다)
 * 모드를 바꾸면 시뮬레이션을 새로 만든다 (지난 모드의 핀 상태가 남지 않게).
 */

export type RunMode = WorldRuntime["mode"];

export type WorldSimOptions = {
  /** 편집기의 지금 코드 (없으면 「내 코드」 모드를 고를 수 없다) */
  code?: () => string | undefined;
  /** 실제 보드 모드의 거울 동작 (bridge) */
  mirror?: Behavior | null;
};

/** 그 챕터의 장치 목록 (배선 장면에서 읽는다 — 고른 보드의 핀 그대로). 받는 중이면 null */
export function useWorldDevices(chapterId: string): Device[] | null {
  const recipe = useMemo(() => parseProjectId(chapterId), [chapterId]);
  const board = useBoardChoice();
  const chapter = useMemo(() => (recipe ? undefined : getChapter(chapterId)), [chapterId, recipe]);
  const shown = chapter?.wiring ? resolveBoardImage(chapterId, chapter.wiring.image, board) : undefined;
  const { scene } = useScene3D(chapterId, shown, { enabled: !recipe && Boolean(shown) });
  return useMemo(() => {
    if (recipe) return projectDevices(recipe);
    if (!shown) return [];
    return scene ? readDevices(scene) : null;
  }, [recipe, scene, shown]);
}

export type WorldSim = {
  /** 「내 코드」 를 고를 수 있는지 (편집기가 있고 인터프리터를 쓸 수 있다) */
  canCode: boolean;
  py: { state: PyState; error?: PyError };
  run(on: boolean): void;
};

export function useWorldSim(store: StoreApi<ViewerState>, chapterId: string, runtime: WorldRuntime, devices: Device[] | null, mode: RunMode, o: WorldSimOptions = {}): WorldSim {
  const recipe = useMemo(() => parseProjectId(chapterId), [chapterId]);
  const canCode = Boolean(o.code) && pysimSupported();
  const [py, setPy] = useState<{ state: PyState; error?: PyError }>({ state: "idle" });
  const codeRef = useRef(o.code);
  codeRef.current = o.code;
  const mirror = o.mirror ?? null;
  const last = useRef("");
  /** 오류 뒤에 세우기로 한 예약 (모드를 바꾸거나 다시 실행하면 거둔다) */
  const stopLater = useRef(0);
  const dropStop = useCallback(() => { if (stopLater.current) { window.clearTimeout(stopLater.current); stopLater.current = 0; } }, []);

  const made = useMemo(() => {
    if (!devices) return null;
    const example: Behavior | undefined = recipe ? projectBehavior(recipe) : behaviorFor(chapterId);
    if (mode === "real") return { behavior: mirror ?? undefined, mine: null as PyBehavior | null };
    if (mode === "code") {
      // 내 코드를 돌릴 수 없으면 아무것도 움직이지 않는다 — 완성 예시로 바꿔 움직이지 않는다 (정답처럼 보이면 안 된다)
      if (!canCode) return { behavior: undefined, mine: null as PyBehavior | null };
      const mine = pyBehavior(() => codeRef.current?.() ?? "", {
        devices,
        onState: (state, error) => {
          setPy({ state, error });
          // 실행기를 불러오지 못했으면 아무 코드도 돌지 않는다: 바로 세운다 (「내 코드가 돌고 있다」 로 보이면 안 된다)
          if (state === "fallback") store.getState().set({ running: false });
          // 오류로 멈췄으면 장면과 미션도 세운다 (멈춘 코드의 마지막 출력으로 판정을 이어 가지 않는다).
          // 오류 바로 앞의 출력(밀려 있는 일)이 화면에 닿을 틈만 잠깐 준다
          if (state === "error") stopLater.current = window.setTimeout(() => { stopLater.current = 0; store.getState().set({ running: false }); }, 200);
        },
      });
      return { behavior: mine as Behavior, mine };
    }
    return { behavior: example, mine: null as PyBehavior | null };
  }, [devices, recipe, chapterId, mode, canCode, mirror, store]);

  useEffect(() => {
    setPy({ state: "idle" });
    const mine = made?.mine;
    return () => { dropStop(); mine?.dispose(); };
  }, [made, dropStop]);

  // 시뮬레이션을 만들어 뷰어 상태에 건다. 바깥 세상(inputs)은 가상 모드끼리는 이어 간다 (사람이 서 있던 자리 그대로).
  // 실제 보드 모드로 들어갈 때는 새로 시작한다 — 가상으로 맞춰 둔 값이 「실물 센서가 잰 값」 처럼 보이면 안 된다
  useEffect(() => {
    if (!devices || !made) return;
    const s = store.getState();
    const same = last.current === `${chapterId}|${mode}`;
    s.sim?.releaseTaps();
    const inputs = s.sim && (same || mode !== "real") ? s.sim.inputs : defaultInputs();
    runtime.mode = mode;
    runtime.real = mode === "real";
    // 모드를 바꾸면 멈춘 채로 시작한다. 같은 모드에서 장치 목록만 새로 온 것이면(장면을 다 받았을 때) 돌던 것은 계속 돈다
    last.current = `${chapterId}|${mode}`;
    s.set({ sim: new Simulator(devices, made.behavior, inputs), devices, running: same && s.running, chapterId, readings: [], serial: [], world: runtime });
  }, [store, devices, made, chapterId, mode, runtime]);

  const run = useCallback((on: boolean) => {
    const s = store.getState();
    if (!s.sim) return;
    dropStop();
    // 내 코드를 돌릴 수 없으면 실행하지 않는다 (아무것도 돌지 않는데 「실행 중」 으로 보이면 안 된다)
    if (on && runtime.mode === "code" && !canCode) return;
    if (on) s.sim.reset();
    s.set({ running: on, readings: [], serial: [] });
  }, [store, runtime, canCode, dropStop]);
  return useMemo(() => ({ canCode, py, run }), [canCode, py, run]);
}
