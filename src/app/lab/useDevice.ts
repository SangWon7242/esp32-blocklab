import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { DeviceError, type DeviceStatus, type RunError } from "@/device";
import { DEMO_MS, DEMO_TICK_MS, TELEMETRY_STOP, TelemetryFilter, telemetryPrologue, telemetrySession, type TelemetrySession } from "@/device/telemetry";
import {
  appendDeviceRow, appendDeviceText, EMPTY_DEVICE_CONSOLE, tracebackRow, type DeviceConsole, type DeviceKind, type DeviceRow,
} from "./deviceConsole";
import { saveToBoard, syncLibs, type DeviceProgram } from "./saveToBoard";
import { leaveDevice, sharedDevices } from "./sharedDevice";
import { canRequestFirmwareInstall, requestFirmwareInstall } from "../firmware/firmwareRequest";

export type { DeviceProgram };
export { createDevice } from "./sharedDevice";

/** 실행 결과 (onRunEnd). ok 는 오류도 멈춤도 없이 끝났을 때만 true. error 는 보드 Traceback (lib-v1.1.0) */
export type RunEndResult = { ok: boolean; stopped: boolean; error?: RunError };

/** 화면에 보이는 보드 상태. 저장 흐름(라이브러리 확인·올리기·main.py·다시 시작) 내내 "saving" 이다 */
export type DeviceDisplayStatus = DeviceStatus;

export type UseDeviceOptions = {
  /** ?device=fake 면 보드 없이 미리 정한 출력을 내는 가짜 장치 */
  fake: boolean;
  /**
   * 실행·저장 직전에 부른다. 아직 debounce 중인 코드를 먼저 반영하고 그 코드를 돌려준다.
   * null 이면 보내지 않는다 (코드 모드 문법 오류: 부르는 쪽이 안내한다)
   */
  getProgram(): DeviceProgram | null;
  /** 보드 Traceback 이 줄을 가리킬 때. code 는 그 실행에 쓴 코드 (그사이 코드가 바뀌었으면 강조하지 않게) */
  onErrorLine(code: string, line: number): void;
  /** 보드 행이 생길 일을 시작할 때 (하단 콘솔을 펼친다) */
  showConsole(): void;
  /**
   * 실행이 끝날 때 (트랙: 실행 단계 완료, outputIncludes 판정용 출력). 멈춤·오류도 알린다.
   * code 는 그 실행에 보낸 코드 (lib-v1.1.0, 코치 편집기의 실행 증거)
   */
  onRunEnd?(result: RunEndResult, output: string, code: string): void;
};

/** stdout 을 화면에 붙이는 것은 한 프레임에 한 번. 숨은 탭처럼 프레임이 오지 않아도 이만큼 쌓이면 바로 붙인다 */
const MAX_PENDING_STDOUT = 64 * 1024;

/**
 * 보드 연결·실행·저장·멈춤과 콘솔의 보드 행.
 * - 실행: "실행을 시작했어요" → 보드 출력 → "실행이 끝났어요" / "실행을 멈췄어요" / Traceback 행(영어 그대로) + 오류 줄 강조
 * - 저장: 쓰인 블록의 라이브러리 중 보드에 없는 것만 올리고 → main.py → 소프트 리셋(main.py 가 바로 돈다)
 * - 오류는 토스트 + 콘솔 system 행. 보드를 고르지 않은 것(cancelled)은 조용히 넘어간다.
 * - 장치는 화면 사이에서 함께 쓴다(sharedDevice). 트랙 단계를 넘겨 편집기가 다시 마운트돼도 연결이 이어진다.
 *   언마운트할 때 이 편집기의 실행은 멈추고(연결은 유지), 저장은 끝날 때까지 둔다. 콘솔 행은 화면마다 새로 시작한다.
 */
export function useDevice({ fake, getProgram, onErrorLine, showConsole, onRunEnd }: UseDeviceOptions) {
  // 장치(가짜/진짜)는 마운트 때 정해진다
  const [{ device, deviceFake }] = useState(() => ({ device: sharedDevices().get(fake), deviceFake: fake }));
  const [status, setStatus] = useState<DeviceStatus>(device.status);
  const [consoleState, setConsoleState] = useState<DeviceConsole>(EMPTY_DEVICE_CONSOLE);
  /** 실행·저장 흐름이 진행 중인지 (저장은 여러 단계라 장치 상태가 사이사이 connected 로 돌아온다) */
  const [task, setTask] = useState<"run" | "save" | null>(null);
  const taskRef = useRef<"run" | "save" | null>(null);
  /** 실행·저장 동안 공유 장치를 붙잡아 둔다 (편집기가 먼저 언마운트돼도 저장 중에 쉬는 시간 끊김이 오지 않게) */
  const taskHold = useRef<(() => void) | null>(null);
  /** 언마운트 뒤에 끝난 실행은 화면(오류 줄·완료 판정)에 알리지 않는다 */
  const mounted = useRef(true);

  const optsRef = useRef({ getProgram, onErrorLine, showConsole, onRunEnd });
  optsRef.current = { getProgram, onErrorLine, showConsole, onRunEnd };
  /** 지금 실행의 stdout (끝날 때 onRunEnd 로 넘긴다) */
  const runOutput = useRef("");
  /** 실물 따라가기를 듣는 실행 동안만 (자율 프로젝트의 모형이 화면에 있을 때) */
  const teleRef = useRef<{ filter: TelemetryFilter; session: TelemetrySession } | null>(null);
  /** 가짜 보드 시연을 멈춘다 (멈춤 단추) */
  const demoStop = useRef(false);

  /**
   * 보드 stdout 은 작은 조각으로 아주 자주 오므로(sleep 없는 print 반복) 조각마다 다시 그리지 않고 모았다가
   * requestAnimationFrame 마다 한 번 붙인다. 다른 행(system·stderr)을 붙이기 전·실행이 끝날 때는 바로 붙여 순서를 지킨다.
   */
  const pendingStdout = useRef("");
  const frameRef = useRef<number | null>(null);
  const flushStdout = useCallback(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    const text = pendingStdout.current;
    if (!text) return;
    pendingStdout.current = "";
    setConsoleState((c) => appendDeviceText(c, "stdout", text));
  }, []);
  const push = useCallback((kind: DeviceKind, text: string) => {
    if (kind === "stdout") {
      pendingStdout.current += text;
      if (pendingStdout.current.length >= MAX_PENDING_STDOUT) flushStdout();
      else if (frameRef.current === null) frameRef.current = requestAnimationFrame(() => { frameRef.current = null; flushStdout(); });
      return;
    }
    flushStdout();
    setConsoleState((c) => appendDeviceText(c, kind, text));
  }, [flushStdout]);
  const pushRow = useCallback((row: DeviceRow) => {
    flushStdout();
    setConsoleState((c) => appendDeviceRow(c, row));
  }, [flushStdout]);

  useEffect(() => {
    mounted.current = true;
    const release = sharedDevices().hold(deviceFake);
    const offStatus = device.onStatus(setStatus);
    const offOutput = device.onOutput((e) => {
      let text = e.text;
      // 실물 따라가기: 보드가 보낸 값 줄은 모형에 넘기고 콘솔 · 실행 출력에는 넣지 않는다
      const tele = teleRef.current;
      if (e.kind === "stdout" && tele) {
        const r = tele.filter.push(text);
        for (const frame of r.frames) tele.session.onFrame(frame);
        text = r.text;
        if (!text) return;
      }
      if (e.kind === "stdout" && taskRef.current === "run") runOutput.current += text;
      push(e.kind, text);
      // 장치 쪽 안내는 지금은 "보드 연결이 끊겼어요" 뿐이다 (뽑힘)
      if (e.kind === "system") toast.error(e.text);
    });
    setStatus(device.status);
    return () => {
      offStatus();
      offOutput();
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
      mounted.current = false;
      // 연결은 다음 화면이 이어 쓴다. 이 편집기의 실행만 멈추고 저장은 끝날 때까지 둔다.
      // 쓰는 곳이 하나도 없이 60초가 지나면 공유 장치가 포트를 놓아 준다 (다른 탭·PyCharm 이 쓸 수 있게)
      leaveDevice(device, taskRef.current, release);
    };
  }, [device, deviceFake, push]);

  const report = useCallback((e: unknown) => {
    if (e instanceof DeviceError && e.code === "cancelled") return;
    // 뽑힘은 장치가 이미 "보드 연결이 끊겼어요" 행을 냈다 (실행·저장이 그 때문에 실패해도 두 번 알리지 않는다)
    if (e instanceof DeviceError && e.code === "disconnected" && device.status === "disconnected") return;
    const message = e instanceof Error ? e.message : String(e);
    // MicroPython 이 없는 보드: 알림에서 바로 펌웨어 설치 창을 연다
    if (e instanceof DeviceError && e.code === "no-response" && canRequestFirmwareInstall()) {
      toast.error(message, { duration: 15_000, action: { label: "펌웨어 설치", onClick: () => { requestFirmwareInstall(); } } });
    } else {
      toast.error(message);
    }
    push("system", message);
  }, [device, push]);

  /** 실행·저장을 시작할 수 있으면 보낼 프로그램을 돌려주고 task 를 잡는다 */
  const begin = (t: "run" | "save"): DeviceProgram | null => {
    if (taskRef.current || device.status !== "connected") return null;
    const program = optsRef.current.getProgram();
    if (!program) return null;
    taskRef.current = t;
    taskHold.current = sharedDevices().hold(deviceFake);
    setTask(t);
    return program;
  };
  const end = () => {
    flushStdout();
    taskRef.current = null;
    taskHold.current?.();
    taskHold.current = null;
    setTask(null);
  };

  const connect = useCallback(async () => {
    try {
      await device.connect();
      optsRef.current.showConsole();
      push("system", "보드에 연결했어요");
    } catch (e) {
      report(e);
    }
  }, [device, push, report]);

  const disconnect = useCallback(async () => {
    try {
      await device.disconnect();
      push("system", "보드 연결을 끊었어요");
    } catch (e) {
      report(e);
    }
  }, [device, push, report]);

  const run = useCallback(async () => {
    const program = begin("run");
    if (!program) return;
    const { code } = program;
    try {
      optsRef.current.showConsole();
      // 실행은 main.py 를 쓰지 않지만 라이브러리는 있어야 import 가 된다 (없거나 옛 판이면 먼저 올린다)
      await syncLibs(device, program, (text) => push("system", text));
      push("system", "실행을 시작했어요");
      runOutput.current = "";
      // 실물 따라가기: 모형이 듣고 있으면 보드가 값을 보내 주도록 준비 코드를 먼저 조용히 실행한다 (학생 코드는 그대로 — 줄 번호가 밀리지 않는다)
      const live = telemetrySession();
      const session = live && live.exprs.length ? live : null;
      if (session && !deviceFake) {
        teleRef.current = { filter: new TelemetryFilter(), session };
        await device.run(telemetryPrologue(session.exprs), { quiet: true }).catch(() => undefined);
      }
      const result = await device.run(code);
      flushStdout();
      // 가짜 보드: 진짜 부품이 없으므로, 부품을 움직인 것처럼 값을 지어내 모형이 따라가는 모습을 잠깐 보여 준다
      if (session?.demo && deviceFake && result.ok && !result.stopped) {
        push("system", "가짜 보드예요. 진짜 부품을 움직인 것처럼 값을 보내 볼게요");
        demoStop.current = false;
        const started = performance.now();
        while (!demoStop.current && mounted.current && performance.now() - started < DEMO_MS) {
          session.onFrame(session.demo((performance.now() - started) / 1000));
          await new Promise((r) => setTimeout(r, DEMO_TICK_MS));
        }
        session.onEnd?.();
      }
      if (result.stopped) push("system", "실행을 멈췄어요");
      else if (result.ok || !result.error) push("system", "실행이 끝났어요");
      else {
        pushRow(tracebackRow(result.error));
        if (result.error.line !== null && mounted.current) optsRef.current.onErrorLine(code, result.error.line);
      }
      if (mounted.current) optsRef.current.onRunEnd?.(
        { ok: result.ok && !result.stopped, stopped: result.stopped === true, ...(result.error ? { error: result.error } : {}) },
        runOutput.current,
        code,
      );
    } catch (e) {
      report(e);
    } finally {
      const tele = teleRef.current;
      if (tele) {
        // 값 보내기를 끈다 (다음 명령의 출력에 섞이지 않게). 보드가 뽑혔으면 조용히 넘어간다
        await device.run(TELEMETRY_STOP, { quiet: true }).catch(() => undefined);
        teleRef.current = null;
        const rest = tele.filter.flush();
        if (rest) push("stdout", rest);
        tele.session.onEnd?.();
      }
      end();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [device, deviceFake, flushStdout, push, pushRow, report]);

  const save = useCallback(async () => {
    const program = begin("save");
    if (!program) return;
    try {
      optsRef.current.showConsole();
      await saveToBoard(device, program, (text) => push("system", text));
      toast.success("보드에 저장했어요");
    } catch (e) {
      report(e);
    } finally {
      end();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [device, push, report]);

  const stop = useCallback(async () => {
    demoStop.current = true;
    try {
      await device.stop();
    } catch (e) {
      report(e);
    }
  }, [device, report]);

  /** 보드 행을 지운다 (id 는 이어서 늘어나 React key 가 겹치지 않는다) */
  const clear = useCallback(() => {
    flushStdout();
    setConsoleState((c) => ({ ...EMPTY_DEVICE_CONSOLE, nextId: c.nextId }));
  }, [flushStdout]);

  const shown: DeviceDisplayStatus = task === "save" ? "saving" : status;
  const idle = status === "connected" && task === null;
  return {
    status: shown,
    rows: consoleState.rows,
    /** 연결/끊기 버튼을 누를 수 있는지 (연결 중·저장 중에는 안 된다. 실행 중 끊기는 멈춤으로 끝난다) */
    canToggleConnection: status !== "connecting" && task !== "save",
    canRun: idle,
    canSave: idle,
    /** 저장 중에는 멈추면 파일이 반쯤 써지므로 막는다. 연결만 된 상태에서도 저장한 main.py 를 멈출 수 있다 */
    canStop: (status === "connected" || status === "running") && task !== "save",
    connect,
    disconnect,
    run,
    save,
    stop,
    clear,
  };
}
