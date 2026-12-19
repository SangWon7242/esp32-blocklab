import { createContext, useContext } from "react";

/*
 * 실시간 함께 보기 · 고치기 (lib-v1.38.0). 블록랩은 전달 길(채널)을 모른다 — 호스트(허브)가 HostProps.live 로
 * 「내보내기(publish)」와 「받기(subscribe)」를 넘기고, 블록랩은 단계 편집기(TrackEditor)에서 그것을 부른다.
 *
 *   학생 편집기 → publish(LiveEditorState)       글자를 칠 때마다 · 블록을 옮길 때마다 · 실행이 끝날 때. 호스트가 알아서 솎아 보낸다
 *   선생님      → subscribe 로 LiveCommand        짚어 주기(줄 강조 + 메모) · 함께 고치기(편집기 잠금 + 코드 바꿔 넣기) · 지금 상태 다시 보내기
 *
 * 명령은 chapterId · stepId · slot(디버깅 증상 · 고장 찾기 문제 번호, 나머지는 0)이 지금 편집기와 같을 때만 듣는다.
 */

export type LiveSource = "blocks" | "code";

/** 학생 편집기의 지금 모습 */
export type LiveEditorState = {
  chapterId: string;
  stepId: string;
  /** 한 단계에 편집기가 여럿인 단계(디버깅 증상 · 고장 찾기 문제)의 번호. 나머지는 0 */
  slot: number;
  source: LiveSource;
  code: string;
  /** 마지막 실행의 보드 출력(뒤쪽 4000자까지)과 오류(Traceback). 실행 전이면 빈 글 · null */
  output: string;
  error: string | null;
};

export type LiveTarget = { chapterId: string; stepId: string; slot: number };

/** 선생님이 짚어 준 줄(1부터, 학생 코드 칸 줄 기준)과 메모 */
export type LiveMark = { start: number; end: number; note: string };

export type LiveCommand =
  /** 지금 상태를 한 번 더 보내 달라 (선생님이 막 보기 시작했다) */
  | { type: "sync" }
  /** 짚어 주기. mark 가 null 이면 지운다 */
  | ({ type: "mark"; mark: LiveMark | null } & LiveTarget)
  /** 함께 고치기 시작 · 끝. 켜져 있으면 학생 편집기는 잠기고 선생님 코드만 들어온다 */
  | { type: "drive"; on: boolean }
  /** 함께 고치기 중 선생님 코드 (편집기 전체를 바꾼다. 블록 모드면 블록도 함께 바뀐다) */
  | ({ type: "replace"; code: string } & LiveTarget);

export type LiveHost = {
  publish(state: LiveEditorState): void;
  /** 명령을 듣는다. 떼는 함수를 돌려준다 */
  subscribe(listener: (command: LiveCommand) => void): () => void;
  /** 편집기가 닫혔다(다른 단계로 갔다) */
  leave?(target: LiveTarget): void;
};

/** 단계 화면(StepBody)이 편집기에 지금 챕터 · 단계를 알려 준다 */
export const LiveStepContext = createContext<{ chapterId: string; stepId: string } | null>(null);
export const useLiveStep = () => useContext(LiveStepContext);

/** 출력은 뒤쪽만 보낸다 */
export const LIVE_OUTPUT_MAX = 4000;
export const tailOutput = (text: string) => (text.length > LIVE_OUTPUT_MAX ? text.slice(-LIVE_OUTPUT_MAX) : text);

export const sameTarget = (a: LiveTarget, b: LiveTarget) => a.chapterId === b.chapterId && a.stepId === b.stepId && a.slot === b.slot;
