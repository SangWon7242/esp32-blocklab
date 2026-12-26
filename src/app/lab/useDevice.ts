import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { DeviceError, type DeviceStatus, type RunError } from "@/device";
import { DEMO_MS, DEMO_TICK_MS, TELEMETRY_STOP, TelemetryFilter, telemetryPrologue, telemetrySession, type TelemetrySession } from "@/device/telemetry";
import { newWorldSession, worldLinkEmit, WorldLinkFilter, worldLinkWanted, type SafeReply } from "@/device/worldLink";
import { setRunner } from "./runner";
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
/**
 * 비상 정지 뒤 콘솔에 적을 한 줄 (보드가 답한 그대로 — 끄지 못한 것은 못 했다고 적는다).
 * lost: 실행이 통신 오류로 끝났다 — 그때는 보드가 멈췄는지도 알 수 없다
 */
export function safeText(safe: SafeReply, lost = false): string {
  if (lost) return "보드가 멈췄는지 확인하지 못했어요 (연결이 끊겼거나 답이 없어요). 장치가 움직이면 USB 를 뽑아요";
  if (!safe) return "보드를 멈췄지만, 출력을 껐는지는 확인하지 못했어요. 장치가 계속 움직이면 USB 를 뽑아요";
  if (safe.missed) return `보드가 멈췄고 핀 ${safe.done}개의 신호를 껐다고 답했어요. 관찰 코드가 놓친 핀이 있어 그 핀은 끄지 못했을 수 있어요${safe.failed.length ? ` (${safe.failed.join(" · ")}번 핀도 끄지 못했다고 답했어요)` : ""}. 장치가 움직이면 USB 를 뽑아요`;
  if (safe.failed.length) return `보드가 핀 ${safe.done}개의 신호를 껐고, ${safe.failed.join(" · ")}번 핀은 끄지 못했다고 답했어요. 장치가 계속 움직이면 USB 를 뽑아요`;
  return safe.done ? `보드가 핀 ${safe.done}개의 신호를 껐다고 답했어요` : "보드가 멈췄어요. 관찰 코드가 적어 둔 출력 핀은 없었다고 답했어요";
}

/** 관찰자를 치웠다는 답을 받지 못한 보드 (다음 실행 전에 한 번 더 치운다 — machine 대리가 남은 채 다음 코드가 돌지 않게) */
const dirtyBoards = new WeakSet<object>();

/** 실행의 단계: 준비(라이브러리 · 관찰자 놓기) → 학생 코드 → 정리(마지막 값 · 안전 상태 · 관찰자 치우기) */
type RunPhase = "prep" | "exec" | "clean" | null;

export function useDevice({ fake, getProgram, onErrorLine, showConsole, onRunEnd }: UseDeviceOptions) {
  // 장치(가짜/진짜)는 마운트 때 정해진다
  const [{ device, deviceFake }] = useState(() => ({ device: sharedDevices().get(fake), deviceFake: fake }));
  const [status, setStatus] = useState<DeviceStatus>(device.status);
  const [consoleState, setConsoleState] = useState<DeviceConsole>(EMPTY_DEVICE_CONSOLE);
  /** 실행·저장 흐름이 진행 중인지 (저장은 여러 단계라 장치 상태가 사이사이 connected 로 돌아온다) */
  const [task, setTask] = useState<"run" | "save" | null>(null);
  const taskRef = useRef<"run" | "save" | null>(null);
  const [phase, setPhaseState] = useState<RunPhase>(null);
  const phaseRef = useRef<RunPhase>(null);
  const setPhase = (next: RunPhase) => { phaseRef.current = next; setPhaseState(next); };
  /** 지난 실행이 통신 오류로 끝났는지 (보드가 멈췄는지 모른다) · 지금 실행에 관찰자가 붙어 있는지 */
  const [lost, setLost] = useState(false);
  const [linked, setLinked] = useState(false);
  /** 지난 실행을 비상 정지로 끝냈을 때 보드의 답 (누르지 않았으면 undefined) */
  const [lastSafe, setLastSafe] = useState<SafeReply | undefined>(undefined);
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
  /** 체험 월드가 듣는 실행 동안만 (실제 보드 연동): 보드가 보낸 핀 · 센서 줄을 걸러 월드에 넘긴다 */
  const worldRef = useRef<{ filter: WorldLinkFilter; session: string } | null>(null);
  /** 비상 정지로 멈춘 실행인지 (끝날 때 출력을 안전 상태로 돌린다) */
  const safeStop = useRef(false);
  /** 이 실행에 멈춤을 눌렀는지. 준비(라이브러리 올리기 · 관찰자 놓기) 도중에 눌렀으면 학생 코드를 보내지 않는다 */
  const cancelRun = useRef(false);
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
      // 체험 월드: 보드가 보낸 핀 · 센서 줄은 월드에 넘기고 콘솔 · 실행 출력에는 넣지 않는다 (지난 실행의 줄은 버린다)
      const world = worldRef.current;
      if (e.kind === "stdout" && world) {
        const r = world.filter.push(text);
        for (const line of r.lines) if (line.session === world.session) worldLinkEmit.line(line);
        text = r.text;
        if (!text) return;
      }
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
      // 준비(라이브러리 올리기 · 관찰자 놓기) 중에 화면을 떠났으면 학생 코드를 보내지 않는다
      cancelRun.current = true;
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
    setPhase(null);
    setLinked(false);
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
    let worldStarted = false;
    let runResult = { stopped: false, error: true };
    /** 학생 코드를 보드에 보냈는지 · 그 실행이 통신 오류로 끝났는지 (그러면 보드가 멈췄는지 모른다) */
    let sent = false, broken = false;
    // 보드에 보내는 관찰 코드는 월드와 이어 실행할 때만 받아 온다 (편집기의 처음 묶음에 싣지 않는다)
    let board: typeof import("@/device/worldLinkBoard") | null = null;
    /** 관찰자를 치우고, 치웠다고 보드가 답했는지 적어 둔다 */
    const clearObserver = async (b: NonNullable<typeof board>, filter: WorldLinkFilter) => {
      const token = newWorldSession();
      filter.expectReady(token);
      await device.run(b.worldOff(token), { quiet: true }).catch(() => undefined);
      filter.closeReady();
      if (filter.ready === true) dirtyBoards.delete(device); else dirtyBoards.add(device);
      return filter.ready === true;
    };
    safeStop.current = false;
    cancelRun.current = false;
    setPhase("prep");
    setLost(false);
    setLastSafe(undefined);
    try {
      optsRef.current.showConsole();
      // 실행은 main.py 를 쓰지 않지만 라이브러리는 있어야 import 가 된다 (없거나 옛 판이면 먼저 올린다)
      await syncLibs(device, program, (text) => push("system", text));
      // 지난 실행의 관찰자를 치웠다는 답을 못 받았으면 먼저 한 번 더 치운다
      if (!deviceFake && dirtyBoards.has(device) && !cancelRun.current) {
        board = await import("@/device/worldLinkBoard");
        const filter = new WorldLinkFilter();
        worldRef.current = { filter, session: "" };
        const ok = await clearObserver(board, filter);
        worldRef.current = null;
        const rest = filter.flush();
        if (rest) push("stdout", rest);
        // 치웠다는 답을 못 받았으면 실행하지 않는다 — 남아 있는 관찰 코드가 새 실행의 핀 · 타이머에 끼어들 수 있다
        if (!ok) {
          push("system", "지난 실행의 관찰 코드를 보드에서 치우지 못했어요. 이번 코드는 보내지 않았어요. 보드의 RESET 단추를 누른 뒤 다시 연결하고 실행해요");
          return;
        }
      }
      push("system", "실행을 시작했어요");
      runOutput.current = "";
      const wantWorld = worldLinkWanted() && !cancelRun.current;
      // 실물 따라가기: 모형이 듣고 있으면 보드가 값을 보내 주도록 준비 코드를 먼저 조용히 실행한다 (학생 코드는 그대로 — 줄 번호가 밀리지 않는다).
      // 체험 월드가 듣는 실행에서는 놓지 않는다 — 둘 다 같은 타이머(3)를 써서 뒤에 놓은 것이 앞의 것을 밀어낸다 (월드가 화면을 덮고 있어 모형은 보이지 않는다)
      const live = telemetrySession();
      const session = live && live.exprs.length ? live : null;
      if (session && !deviceFake && !wantWorld) {
        teleRef.current = { filter: new TelemetryFilter(), session };
        await device.run(telemetryPrologue(session.exprs), { quiet: true }).catch(() => undefined);
      }
      // 체험 월드(실제 보드 연동): 듣는 월드가 있으면 보드 관찰자를 먼저 조용히 실행한다. 학생 코드는 그대로 보낸다
      if (wantWorld) {
        const session = newWorldSession();
        let linked = false, note: string | undefined;
        if (!deviceFake) {
          board = board ?? await import("@/device/worldLinkBoard");
          const pro = board.worldPrologue(session, code);
          if (pro.code === null) note = pro.reason;
          else {
            const filter = new WorldLinkFilter();
            worldRef.current = { filter, session };
            filter.expectReady(session);
            // 여기서부터 보드가 바뀐다 (치웠다는 답을 받을 때까지 「치워야 하는 보드」 다)
            dirtyBoards.add(device);
            const made = await device.run(pro.code, { quiet: true }).catch(() => null);
            filter.closeReady();
            // 보드가 「놓았다」 고 답했을 때만 이어진 것으로 본다. 아니면 반쯤 놓인 것을 치우고, 코드는 그대로 실행한다
            linked = made?.ok === true && filter.ready === true && !cancelRun.current;
            if (!linked) {
              const cleared = await clearObserver(board, filter);
              worldRef.current = null;
              // 반쯤 놓인 관찰 코드를 치웠다는 답도 못 받았으면 실행하지 않는다 — 남은 관찰 코드가 학생 코드의 핀 · 타이머에 끼어들 수 있다
              if (!cleared && !cancelRun.current) {
                push("system", "보드에 올리던 관찰 코드를 치우지 못했어요. 이번 코드는 보내지 않았어요. 보드의 RESET 단추를 누른 뒤 다시 연결하고 실행해요");
                return;
              }
              if (!cancelRun.current) note = "보드에 관찰 코드를 올리지 못했어요. 코드는 그대로 실행하지만, 월드는 값을 받지 못해요.";
            }
          }
        }
        worldLinkEmit.start({ session, fake: deviceFake, linked, ...(note ? { note } : {}) });
        if (note) push("system", note);
        worldStarted = true;
        setLinked(linked);
      }
      // 준비하는 동안 멈춤을 눌렀으면(또는 화면을 떠났으면) 학생 코드를 보내지 않는다 (멈춘 뒤에 장치가 움직이기 시작하면 안 된다)
      if (cancelRun.current) {
        runResult = { stopped: true, error: false };
        push("system", "실행을 멈췄어요");
        if (mounted.current) optsRef.current.onRunEnd?.({ ok: false, stopped: true }, "", code);
        return;
      }
      setPhase("exec");
      sent = true;
      const result = await device.run(code);
      // 줄을 끝내지 않고 찍은 글이 거르개에 잡혀 있으면 실행 결과에 넣는다 (값 줄의 앞머리일 수 있는 조각은 그대로 둔다)
      const held = worldRef.current?.filter.settle();
      if (held) { runOutput.current += held; push("stdout", held); }
      flushStdout();
      runResult = { stopped: result.stopped === true, error: Boolean(result.error) };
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
      // 학생 코드를 보낸 뒤의 통신 오류(뽑힘 · 답 없음): 보드가 멈췄는지 알 수 없다
      broken = sent;
      report(e);
    } finally {
      // 여기서부터는 정리다: 멈춤 신호를 다시 보내지 않는다 (stop 참고)
      setPhase("clean");
      const tele = teleRef.current;
      if (tele) {
        // 값 보내기를 끈다 (다음 명령의 출력에 섞이지 않게). 보드가 뽑혔으면 조용히 넘어간다
        await device.run(TELEMETRY_STOP, { quiet: true }).catch(() => undefined);
        teleRef.current = null;
        const rest = tele.filter.flush();
        if (rest) push("stdout", rest);
        tele.session.onEnd?.();
      }
      const world = worldRef.current;
      let safeAsked = safeStop.current;
      let safe: SafeReply = null;
      if (world && board) {
        const b = board;
        // 마지막 값을 한 번 받고, 비상 정지였으면 출력을 안전 상태로 돌린 다음, 관찰자를 치운다 (타이머 · machine 대리).
        await device.run(b.worldFinal(), { quiet: true }).catch(() => undefined);
        // 비상 정지의 답은 지금 만든 번호로만 받는다 — 학생 코드가 실행 중에 찍은 글은 답이 아니다.
        // 마지막 값을 받는 사이에 누른 비상 정지도 여기서 받는다 (관찰자를 치우면 핀 장부가 사라진다)
        safeAsked = safeStop.current;
        if (safeAsked) {
          const token = newWorldSession();
          world.filter.expectSafe(token);
          await device.run(b.worldSafe(token), { quiet: true }).catch(() => undefined);
          safe = world.filter.safe ?? null;
        }
        await clearObserver(b, world.filter);
        worldRef.current = null;
        const rest = world.filter.flush();
        if (rest) push("stdout", rest);
      }
      // 관찰자를 치우는 사이에 누른 비상 정지: 실행은 이미 끝났고 끌 핀을 알 수 없다 — 확인하지 못했다고 적는다
      safeAsked = safeAsked || safeStop.current;
      if (safeAsked) { push("system", safeText(safe, broken)); setLastSafe(safe); }
      if (worldStarted) worldLinkEmit.end({ ...runResult, safeAsked, safe, ...(broken ? { lost: true } : {}) });
      safeStop.current = false;
      if (broken) setLost(true);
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

  /** 멈춤 신호를 보낸다. 돌려주는 것: 보냈는지 (보내지 못했으면 false — 보드는 그대로 돌고 있을 수 있다) */
  const stop = useCallback(async (): Promise<boolean> => {
    demoStop.current = true;
    cancelRun.current = true;
    // 정리(마지막 값 · 안전 상태 · 관찰자 치우기) 중에는 멈춤 신호를 다시 보내지 않는다 — 학생 코드는 이미 끝났고,
    // 신호를 또 보내면 출력을 안전 상태로 돌리는 일이 끊긴다 (비상 정지를 연달아 눌렀을 때)
    if (phaseRef.current === "clean") return true;
    try {
      await device.stop();
      return true;
    } catch (e) {
      report(e);
      return false;
    }
  }, [device, report]);

  /**
   * 비상 정지: 멈춤 신호를 보내고, 보드가 멈췄다고 답하면 관찰자가 아는 핀(PWM · 출력 핀)을 안전 상태로 돌린다.
   * 멈춤 신호를 보낸 것과 보드가 실제로 멈춘 것은 다르다 — 앞의 것은 바로, 뒤의 것은 실행이 끝났을 때(worldLink 의 onEnd) 알 수 있다.
   * 월드와 이어지지 않은 실행(관찰자가 없다)에서는 멈춤 신호만 보낼 수 있다 — 그때는 출력을 끄지 못했다고 알린다.
   */
  const emergencyStop = useCallback(async (): Promise<boolean> => {
    safeStop.current = true;
    return stop();
  }, [stop]);

  /** 보드 행을 지운다 (id 는 이어서 늘어나 React key 가 겹치지 않는다) */
  const clear = useCallback(() => {
    flushStdout();
    setConsoleState((c) => ({ ...EMPTY_DEVICE_CONSOLE, nextId: c.nextId }));
  }, [flushStdout]);

  const shown: DeviceDisplayStatus = task === "save" ? "saving" : status;
  const idle = status === "connected" && task === null;
  const canToggleConnection = status !== "connecting" && task !== "save";
  const canStop = (status === "connected" || status === "running") && task !== "save";
  // 체험 월드의 HUD 가 같은 단추를 누를 수 있게 내놓는다 (편집기가 내려가면 거둔다)
  const [owner] = useState(() => ({}));
  useEffect(() => {
    setRunner(owner, { status: shown, fake: deviceFake, starting: phase === "prep" || (phase === "exec" && status !== "running"), cleaning: phase === "clean", lost, linked, safe: lastSafe, canRun: idle, canStop, canToggleConnection, run: () => void run(), stop, emergencyStop, connect: () => void connect(), getCode: () => optsRef.current.getProgram()?.code });
  }, [owner, shown, deviceFake, phase, status, lost, linked, lastSafe, idle, canStop, canToggleConnection, run, stop, emergencyStop, connect]);
  useEffect(() => () => setRunner(owner, null), [owner]);
  return {
    status: shown,
    rows: consoleState.rows,
    /** 연결/끊기 버튼을 누를 수 있는지 (연결 중·저장 중에는 안 된다. 실행 중 끊기는 멈춤으로 끝난다) */
    canToggleConnection,
    canRun: idle,
    canSave: idle,
    /** 저장 중에는 멈추면 파일이 반쯤 써지므로 막는다. 연결만 된 상태에서도 저장한 main.py 를 멈출 수 있다 */
    canStop,
    connect,
    disconnect,
    run,
    save,
    stop,
    emergencyStop,
    clear,
  };
}
