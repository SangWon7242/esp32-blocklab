import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { StoreApi } from "zustand";
import { listenWorldLink, WORLD_LINK_SILENT_MS, WORLD_LINK_STALE_MS, type SafeReply } from "@/device/worldLink";
import type { Device } from "@/track/sim/circuit";
import { defaultInputs } from "@/track/sim/engine";
import { DeviceStateStore } from "@/track/world/deviceState";
import { RealDeviceAdapter } from "@/track/world/realAdapter";
import { VirtualDeviceAdapter } from "@/track/world/virtualAdapter";
import type { ViewerState } from "../track/wiring3d/store";
import type { RunMode } from "./runtime";

/*
 * 하드웨어 다리: 월드와 실제 보드 사이.
 *   - 「실제 보드」 모드일 때만 보드의 줄을 듣는다 (듣는 동안에만 편집기가 실행 직전에 관찰자를 보낸다).
 *   - 받은 줄은 실제 보드 어댑터가 상태 저장소 · 거울 · 바깥 세상에 옮긴다. 월드는 시리얼을 직접 읽지 않는다 — 읽는 쪽은 편집기 하나다.
 *   - 가상 모드에서는 가상 어댑터가 화면 속 보드를 관찰해 같은 저장소에 넣는다.
 * 월드에 들어오는 것만으로는 보드에 아무것도 보내지 않는다. 보드는 학생이 실행을 눌렀을 때만 움직인다.
 */

/**
 * 실제 보드 연동의 지금 상태:
 *   idle     실행을 기다린다 (아직 보드에서 실행하지 않았다)
 *   starting 실행을 시작했고 첫 줄을 기다린다
 *   silent   실행 중인데 첫 줄이 오지 않는다 (타이머가 겹쳤거나 연결이 불안정하다)
 *   live     값이 오고 있다
 *   stale    값이 끊겼다 (지금 보이는 것은 마지막으로 본 값이다)
 *   unlinked 보드에서 돌고 있지만 값을 받을 수 없는 코드다 (이유는 note)
 *   fake     가짜 보드라 값이 오지 않는다
 *   ended    실행이 끝났다
 * 장면과 미션은 live 일 때만 「돌고 있다」(running). 첫 값이 오기 전 · 끊긴 동안에는 판정도 시간도 멈춘다 —
 * 본 적 없는 값 · 오래된 값으로 성공이나 실패를 내지 않는다.
 */
export type LinkState = "idle" | "starting" | "silent" | "live" | "stale" | "unlinked" | "fake" | "ended";
export type LinkInfo = {
  state: LinkState;
  note?: string;
  error?: boolean;
  stopped?: boolean;
  /** 비상 정지로 끝났는지 · 그때 보드의 답 (끈 핀 수 · 끄지 못한 핀. 답이 없으면 null) */
  safeAsked?: boolean;
  safe?: SafeReply;
  /** 실행이 통신 오류로 끝났다 (보드가 멈췄는지 모른다) */
  lost?: boolean;
};

export type Bridge = {
  states: DeviceStateStore;
  real: RealDeviceAdapter | null;
  link: LinkInfo;
  /** 매 화면: 가상 모드면 관찰하고, 실제 모드면 끊겼는지 본다 */
  frame(s: ViewerState, dt: number): void;
  /** 가상 실행을 새로 시작했다 */
  beginVirtual(): void;
};

export function useHardwareBridge(store: StoreApi<ViewerState>, devices: Device[] | null, mode: RunMode): Bridge {
  const states = useMemo(() => new DeviceStateStore(), []);
  const real = useMemo(() => (devices ? new RealDeviceAdapter(devices, states) : null), [devices, states]);
  const virtual = useMemo(() => (devices ? new VirtualDeviceAdapter(devices, states) : null), [devices, states]);
  const [link, setLink] = useState<LinkInfo>({ state: "idle" });
  const linkRef = useRef(link);
  linkRef.current = link;
  const runs = useRef(0);
  /** 실행을 시작한 때 (첫 줄을 얼마나 기다렸는지 본다) */
  const startedAt = useRef(0);
  /** 끊겼다 돌아온 뒤 값이 든 줄을 기다리는 중 */
  const waitFresh = useRef(false);

  // 모드를 바꾸면 지난 모드의 값은 버린다
  useEffect(() => {
    states.clear();
    real?.forget();
    setLink({ state: "idle" });
  }, [mode, states, real]);

  useEffect(() => {
    if (mode !== "real" || !real) return;
    return listenWorldLink({
      onStart(info) {
        real.begin(info.session, info.resumed === true);
        const s = store.getState();
        s.sim?.reset();
        // 새 실행이면 새 판이다 (돌던 실행에 다시 붙은 것이면 장면을 그대로 둔다)
        if (s.world && !info.resumed) s.world.run += 1;
        // 지난 실행에서 잰 값을 버린다 — 이번 코드가 재지 않는 센서에 지난 값이 「지금 잰 값」 처럼 남지 않게
        if (s.sim && !info.resumed) Object.assign(s.sim.inputs, defaultInputs());
        startedAt.current = performance.now();
        waitFresh.current = false;
        // 첫 값이 올 때까지 장면과 미션은 쉰다 (지난 실행의 모습 · 본 적 없는 값으로 판정하지 않게)
        s.set({ running: false, readings: [], serial: [] });
        setLink(info.fake ? { state: "fake" } : info.linked ? { state: "starting" } : { state: "unlinked", ...(info.note ? { note: info.note } : {}) });
      },
      onLine(line) {
        const s = store.getState();
        real.accept(line, performance.now(), s.sim?.inputs ?? null);
        // 받은 줄(이 실행의 새 차례)일 때만 살아 있는 것으로 친다. 다른 세션 · 지난 차례의 줄은 아무것도 바꾸지 않는다
        if (!real.took) return;
        // 명령이 사라진 서보(신호가 꺼졌다 · 서보 신호가 아니다)는 시뮬레이션의 출력에서도 지운다 — 지난 각도로 미션을 판정하지 않게
        if (s.sim) for (const pin of real.dropped) delete s.sim.outputs.servo[pin];
        // 값이 하나라도 온 뒤부터 장면과 미션이 돌고, 「값이 오고 있다」 로 친다.
        // 살아 있다는 빈 줄만 오는 동안(핀을 하나도 만들지 않는 코드)에는 기다리는 상태로 남아, 3초 뒤 「값이 오지 않아요」 가 나온다
        if (real.values === 0) return;
        // 끊겼다가 다시 온 줄: 그 사이에 놓친 줄이 있으면(차례가 건너뛰었다) 지난 값이 지금 값인지 알 수 없다.
        // 값이 든 줄(바뀐 값 · 주기적으로 오는 전체 값)이 올 때까지 장면과 미션을 세워 둔다
        if (linkRef.current.state === "stale" && real.skipped && !real.fresh) { waitFresh.current = true; return; }
        if (waitFresh.current && !real.fresh) return;
        waitFresh.current = false;
        if (!s.running) s.set({ running: true });
        if (linkRef.current.state !== "live") setLink({ state: "live" });
      },
      onEnd(result) {
        real.end();
        store.getState().set({ running: false });
        // 가짜 보드 · 값을 받을 수 없는 코드는 끝난 뒤에도 그 까닭을 남긴다 (「끝났어요」 만 남으면 왜 안 움직였는지 알 수 없다)
        setLink((cur) => (cur.state === "fake" || cur.state === "unlinked"
          ? { ...cur, safeAsked: result.safeAsked, safe: result.safe, lost: result.lost === true }
          : { state: "ended", error: result.error, stopped: result.stopped, safeAsked: result.safeAsked, safe: result.safe, lost: result.lost === true }));
      },
    });
  }, [mode, real, store]);

  const frame = useCallback((s: ViewerState, dt: number) => {
    const now = performance.now();
    if (s.world?.real) {
      const cur = linkRef.current.state;
      if (cur === "live" && states.stale(now, WORLD_LINK_STALE_MS)) {
        // 끊겼다: 장면과 미션을 세운다 (마지막으로 본 값으로 시간을 더 세지 않는다). 새 줄이 오면 다시 돈다
        if (s.running) s.set({ running: false });
        setLink({ state: "stale" });
      } else if (cur === "starting" && now - startedAt.current > WORLD_LINK_SILENT_MS) setLink({ state: "silent" });
      return;
    }
    if (s.sim && s.running && virtual) virtual.observe(s.sim, dt, now);
  }, [states, virtual]);

  const beginVirtual = useCallback(() => { runs.current += 1; virtual?.begin(`virtual${runs.current}`); }, [virtual]);

  return useMemo(() => ({ states, real, link, frame, beginVirtual }), [states, real, link, frame, beginVirtual]);
}
