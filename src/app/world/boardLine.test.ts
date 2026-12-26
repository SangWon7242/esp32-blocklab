import { describe, expect, it } from "vitest";
import { boardLine, type StopState } from "./boardLine";
import type { LinkInfo } from "./bridge";

/*
 * 보드 안내 한 줄: 확인하지 못한 것을 「됐다」 고 말하지 않는다.
 *   멈춤 신호를 보냄 ≠ 보드가 멈춤 ≠ 출력 신호를 끔 ≠ 장치가 실제로 멈춤
 */

const live: LinkInfo = { state: "live" };
const asked = (kind: "stop" | "safe", phase: "asked" | "late" | "done" | "unsent" = "asked"): StopState => ({ kind, phase });

describe("보드 안내 한 줄", () => {
  it("멈춤을 눌렀지만 보드가 아직 도는 동안: 신호를 보냈다고만 말한다", () => {
    expect(boardLine(live, asked("stop"), true, true)).toEqual({ text: "멈춤 신호를 보냈어요. 보드의 답을 기다려요", urgent: true });
    expect(boardLine(live, asked("safe"), true, true)!.text).toContain("비상 정지: 멈춤 신호를 보냈어요");
    // 답이 늦으면 다른 길(USB)을 알린다
    expect(boardLine(live, asked("safe", "late"), true, true)!.text).toContain("USB 를 뽑아요");
  });

  it("비상 정지 뒤: 보드가 답한 그대로 — 끈 핀 수 · 끄지 못한 핀 · 답 없음", () => {
    const ended = (extra: Partial<LinkInfo>): LinkInfo => ({ state: "ended", stopped: true, safeAsked: true, ...extra });
    const all = boardLine(ended({ safe: { done: 3, failed: [] } }), asked("safe", "done"), false, true)!;
    expect(all.text).toContain("핀 3개의 신호를 껐다고 답했어요");
    expect(all.text).toContain("눈으로 확인");
    const part = boardLine(ended({ safe: { done: 2, failed: [4, 26] } }), asked("safe", "done"), false, true)!;
    expect(part.text).toContain("4 · 26번 핀은 끄지 못했어요");
    expect(part.text).toContain("USB 를 뽑아요");
    const none = boardLine(ended({ safe: null }), asked("safe", "done"), false, true)!;
    expect(none.text).toContain("확인하지 못했어요");
    expect(none.text).not.toContain("껐다고");
    expect([all.urgent, part.urgent, none.urgent]).toEqual([true, true, true]);
  });

  it("월드를 열기 전에 시작한 실행 · 가짜 보드: 비상 정지 뒤에도 출력을 껐다고 말하지 않는다", () => {
    // 이 실행에 대해 보드가 답한 적이 없다 (safeAsked 없음) — 지난 실행의 답이 남아 있어도 쓰지 않는다
    const stale: LinkInfo = { state: "ended", safe: { done: 5, failed: [] } };
    expect(boardLine(stale, asked("safe", "done"), false, true)!.text).toContain("확인하지 못했어요");
    expect(boardLine({ state: "fake", safeAsked: true, safe: null }, asked("safe", "done"), false, true)!.text).toContain("확인하지 못했어요");
  });

  it("이어지지 않은 채 도는 보드: 어느 모드에서든 알리고, 비상 정지가 멈춤 신호만 보낸다고 말한다", () => {
    for (const real of [true, false]) {
      const r = boardLine({ state: "idle" }, null, true, real)!;
      expect(r.urgent).toBe(true);
      expect(r.text).toContain("이어지지 않은 채");
      expect(r.text).toContain("멈춤 신호만");
    }
    const note = boardLine({ state: "unlinked", note: "이 코드는 Timer(3) 을 써요." }, null, true, true)!;
    expect(note.text).toContain("Timer(3)");
    expect(note.text).toContain("멈춤 신호만");
  });

  it("값이 오지 않거나 끊기면 미션 판정을 쉰다고 알린다 (조작 안내보다 먼저)", () => {
    expect(boardLine({ state: "silent" }, null, true, true)).toMatchObject({ urgent: true });
    expect(boardLine({ state: "silent" }, null, true, true)!.text).toContain("값이 오지 않아요");
    expect(boardLine({ state: "stale" }, null, true, true)!.text).toContain("끊겼어요");
  });

  it("값이 잘 오는 동안 · 가상 모드에서 보드가 쉬는 동안은 아무 말도 하지 않는다", () => {
    expect(boardLine(live, null, true, true)).toBeNull();
    expect(boardLine({ state: "idle" }, null, false, false)).toBeNull();
    // 실제 보드 모드의 평소 안내는 급하지 않다 (장면의 조작 안내가 있으면 그것이 먼저)
    expect(boardLine({ state: "idle" }, null, false, true)).toMatchObject({ urgent: false });
    expect(boardLine({ state: "ended", stopped: true }, null, false, true)).toEqual({ text: "보드가 멈췄다고 답했어요", urgent: false });
  });

  it("멈춤 신호를 보내지 못했으면 보냈다고 말하지 않는다", () => {
    const t = boardLine(live, asked("safe", "unsent"), true, true)!;
    expect(t.text).toContain("멈춤 신호를 보내지 못했어요");
    expect(t.text).toContain("USB 를 뽑아요");
  });

  it("연결이 끊겨 실행이 끝났으면 「멈췄다」 고 말하지 않는다", () => {
    for (const kind of ["stop", "safe"] as const) {
      const t = boardLine({ state: "ended", stopped: false, error: true, lost: true }, asked(kind, "done"), false, true)!;
      expect(t.text).toContain("멈췄는지 확인하지 못했어요");
      expect(t.text).not.toContain("보드가 멈췄어요");
    }
    // 월드가 듣지 않던 실행(편집기만 안다)도 같다
    expect(boardLine({ state: "idle" }, asked("stop", "done"), false, false, { lost: true })!.text).toContain("멈췄는지 확인하지 못했어요");
    // 멈춤을 누르지 않았어도, 실제 보드 모드에서는 끝난 까닭을 그대로 적는다
    expect(boardLine({ state: "ended", stopped: false, error: true, lost: true }, null, false, true)!.text).toContain("확인하지 못했어요");
  });

  it("관찰자가 붙은 실행이면 (월드가 듣고 있지 않아도) 「멈춤 신호만」 이라고 말하지 않고, 편집기가 받은 답을 적는다", () => {
    expect(boardLine({ state: "idle" }, null, true, false, { linked: true })).toBeNull();
    expect(boardLine({ state: "idle" }, null, true, false)!.text).toContain("멈춤 신호만");
    const t = boardLine({ state: "idle" }, asked("safe", "done"), false, false, { linked: false, safe: { done: 2, failed: [] } })!;
    expect(t.text).toContain("핀 2개의 신호를 껐다고 답했어요");
  });

  it("전용 월드가 없는 화면: 멈춤 신호만 보낼 수 있다고 알린다", () => {
    const t = boardLine({ state: "idle" }, null, true, false, { legacy: true })!;
    expect(t.text).toContain("이 화면에서는 멈춤 신호만");
    expect(t.text).not.toContain("다시 실행하면 이어져요");
  });

  it("연결이 끊겨 끝난 실행은 멈춤을 누르지 않았어도, 월드와 이어지지 않았어도 알린다", () => {
    for (const link of [{ state: "unlinked", note: "타이머 3번을 써요" }, { state: "idle" }, { state: "fake" }] as LinkInfo[]) {
      for (const real of [true, false]) expect(boardLine(link, null, false, real, { lost: true })!.text, `${link.state} ${real}`).toContain("멈췄는지 확인하지 못했어요");
    }
    expect(boardLine({ state: "idle" }, null, false, false, { lost: true, legacy: true })!.text).toContain("USB 를 뽑아요");
    // 멈춤 신호를 보내지 못한 뒤 연결이 끊겨 끝났어도 「확인하지 못했다」 가 먼저다
    expect(boardLine({ state: "ended" }, { kind: "stop", phase: "unsent" } as never, false, true, { lost: true })!.text).toContain("멈췄는지 확인하지 못했어요");
    // 다음 실행이 돌기 시작하면 지난 실행의 경고는 내린다
    expect(boardLine({ state: "live" }, null, true, true, { lost: true, linked: true })).toBeNull();
  });

  it("관찰 코드가 놓친 핀이 있었으면 「다 껐다」 고 말하지 않는다", () => {
    const t = boardLine({ state: "ended", stopped: true, safeAsked: true, safe: { done: 2, failed: [], missed: true } }, asked("safe", "done"), false, true)!;
    expect(t.text).toContain("놓친 핀");
    expect(t.text).toContain("USB 를 뽑아요");
  });
});
