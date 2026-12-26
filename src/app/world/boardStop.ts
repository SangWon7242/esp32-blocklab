import { useCallback, useEffect, useState } from "react";
import type { Runner } from "../lab/runner";
import type { StopState } from "./boardLine";

/*
 * 보드 멈춤 · 비상 정지를 누른 뒤의 흐름 (전용 월드와 옛 무대가 함께 쓴다).
 * 보드가 돌고 있으면 어느 화면에서든 멈출 수 있어야 한다 — 월드가 편집기의 멈춤 단추를 가리기 때문이다.
 */
export function useBoardStop(runner: Runner | null) {
  const [stop, setStop] = useState<StopState>(null);
  // 실행 준비(라이브러리 올리기 · 관찰자 놓기) · 끝난 뒤 정리 중에도 「돌고 있다」 로 본다 — 그때도 멈출 수 있어야 하고,
  // 비상 정지의 답(끈 핀 수)이 올 때까지 「끝났다」 로 넘어가지 않는다
  const boardRunning = runner?.status === "running" || runner?.starting === true || runner?.cleaning === true;
  // 멈춤을 누른 뒤: 실행이 끝나면 done 으로, 4초가 지나도 돌고 있으면 「답이 늦다」 로
  useEffect(() => {
    if (!stop || stop.phase === "done" || stop.phase === "unsent") return;
    if (!boardRunning) { setStop({ kind: stop.kind, phase: "done" }); return; }
    if (stop.phase !== "asked") return;
    const id = window.setTimeout(() => setStop((cur) => (cur?.phase === "asked" ? { kind: cur.kind, phase: "late" } : cur)), 4000);
    return () => window.clearTimeout(id);
  }, [stop, boardRunning]);

  const stopBoard = useCallback((kind: "stop" | "safe") => {
    if (!runner) return;
    // 비상 정지를 이미 눌렀으면 그냥 멈춤으로 낮추지 않는다
    setStop((cur) => ({ kind: cur?.kind === "safe" && cur.phase !== "done" && cur.phase !== "unsent" ? "safe" : kind, phase: "asked" }));
    // 신호를 보내지 못했으면(연결이 끊겼다) 「보냈다」 고 적지 않는다
    void (kind === "safe" ? runner.emergencyStop() : runner.stop()).then((sent) => {
      if (!sent) setStop((cur) => (cur && cur.phase !== "done" ? { kind: cur.kind, phase: "unsent" } : cur));
    });
  }, [runner]);
  const clearStop = useCallback(() => setStop(null), []);
  return { stop, boardRunning, stopBoard, clearStop };
}
