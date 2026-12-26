import { useSyncExternalStore } from "react";
import type { SafeReply } from "@/device/worldLink";

/*
 * 지금 화면에 떠 있는 편집기의 실행 단추를 바깥에서 누를 수 있게 내놓는다.
 * 체험 월드는 편집기 위를 덮는 층이라 편집기의 실행 · 멈춤 단추가 가려진다 — 월드의 HUD 가 이것으로 같은 일을 한다.
 * 시리얼을 읽는 쪽은 여전히 편집기의 useDevice 하나뿐이다 (월드가 따로 읽지 않는다).
 */

export type Runner = {
  /** 보드 상태: disconnected · connecting · connected · running · saving */
  status: string;
  /** 가짜 보드(보드 없이 연습)인지 */
  fake: boolean;
  /** 실행을 눌렀고, 학생 코드를 보내기 전 준비(라이브러리 올리기 · 관찰자 놓기) 중인지. 이때도 멈출 수 있다. 실행이 끝난 뒤의 정리 중에는 false 다 */
  starting: boolean;
  /** 실행이 끝나 정리하는 중 (마지막 값 받기 · 비상 정지였으면 출력 끄기 · 관찰 코드 치우기). 이때 누른 비상 정지도 받는다 */
  cleaning: boolean;
  /** 지난 실행이 통신 오류로 끝났다 (뽑힘 · 답 없음): 보드가 멈췄는지 알 수 없다. 다음 실행을 시작하면 지워진다 */
  lost: boolean;
  /** 지금 실행에 월드의 관찰자가 붙어 있다 (비상 정지가 출력 신호까지 끌 수 있다) */
  linked: boolean;
  /** 지난 실행을 비상 정지로 끝냈을 때 보드의 답 (끈 핀 수 · 끄지 못한 핀. 답이 없었으면 null). 비상 정지가 아니었으면 undefined */
  safe: SafeReply | undefined;
  canRun: boolean;
  canStop: boolean;
  canToggleConnection: boolean;
  run(): void;
  /** 멈춤 신호를 보낸다. 보내지 못했으면 false */
  stop(): Promise<boolean>;
  /** 멈춘 뒤 출력을 안전 상태로 돌린다. 멈춤 신호를 보내지 못했으면 false */
  emergencyStop(): Promise<boolean>;
  connect(): void;
  /** 편집기의 지금 코드 (블록이면 만든 코드). 보낼 수 없는 코드(문법 오류)면 undefined */
  getCode(): string | undefined;
};

let current: { owner: object; runner: Runner } | null = null;
const subs = new Set<() => void>();
const notify = () => { for (const fn of [...subs]) fn(); };

/** 편집기(useDevice)가 자기 단추를 내놓는다. runner 가 null 이면 거둔다 (자기가 내놓은 것만) */
export function setRunner(owner: object, runner: Runner | null) {
  if (runner) current = { owner, runner };
  else if (current?.owner === owner) current = null;
  else return;
  notify();
}

const subscribe = (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn); }; };
const get = () => current?.runner ?? null;

/** 지금 편집기의 실행 단추 (편집기가 없는 화면이면 null) */
export function useRunner(): Runner | null {
  return useSyncExternalStore(subscribe, get, () => null);
}
