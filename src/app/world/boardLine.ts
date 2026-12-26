import type { SafeReply } from "@/device/worldLink";
import type { LinkInfo } from "./bridge";

/*
 * 실제 보드에 대해 화면 아래 가운데에 적을 한 줄을 고른다 (화면 부품과 떨어진 순수한 판단 — boardLine.test.ts 가 검증한다).
 */

/**
 * 멈춤을 누른 뒤의 흐름: asked 신호를 보냈다 → late 답이 늦다 → done 실행이 끝났다.
 * unsent 는 멈춤 신호를 보내지 못한 것이다 (연결이 끊겼다) — 보드는 그대로 돌고 있을 수 있다.
 */
export type StopState = { kind: "stop" | "safe"; phase: "asked" | "late" | "done" | "unsent" } | null;
/** 관찰자가 붙어 있는 실행인지 (비상 정지가 출력 신호까지 끌 수 있는지) */
export const OBSERVED: LinkInfo["state"][] = ["starting", "silent", "live", "stale"];
const UNPLUG = "장치가 계속 움직이면 USB 를 뽑아요";

export type BoardFacts = {
  /** 지난 실행이 통신 오류로 끝났다 (보드가 멈췄는지 모른다) */
  lost?: boolean;
  /** 지금 실행에 관찰자가 붙어 있다 (월드가 듣고 있지 않아도 — 닫았다 다시 연 경우) */
  linked?: boolean;
  /** 비상 정지 뒤 보드의 답 (편집기가 받은 것). undefined 면 link 의 것을 본다 */
  safe?: SafeReply;
  /** 전용 월드가 없는 화면 (실제 보드 모드가 없다) */
  legacy?: boolean;
};

/**
 * 보드에 대해 아래 가운데에 적을 한 줄. urgent 면 장면의 조작 안내보다 먼저 보인다.
 * 가려 적는 것: 멈춤 신호를 보낸 것 ≠ 보드가 멈춘 것 ≠ 출력 신호를 끈 것 ≠ 모터 · 릴레이가 실제로 멈춘 것 (마지막은 보드도 모른다).
 * 연결이 끊겨 실행이 끝난 것은 「멈췄다」 가 아니다 — 확인하지 못했다고 적는다.
 */
export function boardLine(link: LinkInfo, stop: StopState, boardRunning: boolean, real: boolean, o: BoardFacts = {}): { text: string; urgent: boolean } | null {
  const say = (text: string, urgent = true) => ({ text, urgent });
  const lost = o.lost === true || link.lost === true;
  // 연결이 끊겨 끝난 실행: 멈춤을 눌렀든 아니든(보내지 못했든), 어느 모드든, 월드와 이어져 있었든 아니든 먼저 알린다 (다음 실행을 시작할 때까지)
  if (lost && !boardRunning) return say(`보드가 멈췄는지 확인하지 못했어요 (연결이 끊겼거나 답이 없어요). ${UNPLUG}`);
  if (stop?.phase === "unsent") return say(`멈춤 신호를 보내지 못했어요 (보드와 연결이 끊겼어요). ${UNPLUG}`);
  if (stop && boardRunning) {
    if (stop.phase === "late") return say(`멈춤 신호를 보냈지만 보드가 아직 답하지 않아요. 다시 누르거나, ${UNPLUG}`);
    return say(stop.kind === "safe" ? "비상 정지: 멈춤 신호를 보냈어요. 보드의 답을 기다려요" : "멈춤 신호를 보냈어요. 보드의 답을 기다려요");
  }
  if (stop?.kind === "safe" && stop.phase === "done") {
    const safe = o.safe !== undefined ? o.safe : link.safeAsked ? link.safe : null;
    if (!safe) return say(`보드가 멈췄어요. 출력을 껐는지는 확인하지 못했어요. ${UNPLUG}`);
    if (safe.missed) return say(`보드가 멈췄고 핀 ${safe.done}개의 신호를 껐다고 답했어요. 관찰 코드가 놓친 핀이 있어 그 핀은 끄지 못했을 수 있어요${safe.failed.length ? ` (${safe.failed.join(" · ")}번 핀도 끄지 못했어요)` : ""}. ${UNPLUG}`);
    if (safe.failed.length) return say(`보드가 멈췄고 핀 ${safe.done}개의 신호를 껐어요. ${safe.failed.join(" · ")}번 핀은 끄지 못했어요. ${UNPLUG}`);
    return say(safe.done ? `보드가 멈췄고, 핀 ${safe.done}개의 신호를 껐다고 답했어요. 장치가 실제로 멈췄는지 눈으로 확인해요` : "보드가 멈췄어요. 관찰 코드가 적어 둔 출력 핀은 없었다고 답했어요");
  }
  if (boardRunning && !o.linked && !OBSERVED.includes(link.state) && link.state !== "fake") {
    if (o.legacy) return say("보드에서 코드가 돌고 있어요. 이 화면에서는 멈춤 신호만 보낼 수 있어요 (출력 신호를 끄는 비상 정지는 전용 월드의 「실제 보드」 에서 실행했을 때만 돼요)");
    // 월드가 값을 받지 못하는 실행 (월드를 열기 전에 시작했거나, 관찰자를 붙일 수 없는 코드)
    const why = real && link.state === "unlinked" ? link.note ?? "이 코드는 월드가 값을 받아 볼 수 없어요." : "보드가 월드와 이어지지 않은 채 돌고 있어요. 멈추고 「실제 보드」 에서 다시 실행하면 이어져요.";
    return say(`${why} 지금은 비상 정지를 눌러도 멈춤 신호만 보내요`);
  }
  if (!real) return null;
  if (link.state === "ended") {
    if (link.stopped) return say("보드가 멈췄다고 답했어요", false);
    return say(link.error ? "보드에서 오류가 나서 멈췄어요. 편집기의 콘솔을 봐요" : "보드의 실행이 끝났어요. 장면은 쉬는 모습으로 돌아가요 (보드의 핀은 코드가 남긴 그대로예요)", false);
  }
  if (link.state === "starting") return say("보드가 값을 보내기를 기다려요", false);
  if (link.state === "silent") return say("보드에서 값이 오지 않아요. 코드가 아직 핀 · 센서를 쓰지 않았거나, 타이머 3번을 쓰거나, USB 연결이 끊겼을 수 있어요. 미션 판정은 값이 올 때까지 쉬어요");
  if (link.state === "stale") return say("보드의 값이 끊겼어요. 지금 보이는 것은 마지막으로 본 모습이고, 미션 판정은 쉬고 있어요");
  if (link.state === "unlinked") return say(link.note ?? "이 코드는 월드가 값을 받아 볼 수 없어요", false);
  if (link.state === "fake") return say("가짜 보드에서는 실제 값이 오지 않아요. 「내 코드」 로 바꿔 봐요", false);
  if (link.state === "idle") return say("「보드에서 실행」 을 누르면 실제 장치가 움직이고, 월드가 그대로 따라가요", false);
  return null;
}
