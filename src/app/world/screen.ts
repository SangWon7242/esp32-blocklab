import { useEffect, useRef } from "react";

/*
 * 전체 화면은 문서에 하나뿐이라 여기(모듈)에서 한 번만 쥔다. 월드 화면을 쓰는 곳이 잠깐 사라졌다 바로 다시 생겨도
 * (개발 모드의 두 번 실행 · 다른 수업의 월드로 바로 넘어갈 때) 풀었다 다시 걸지 않는다 —
 * 다시 거는 요청은 「누른 직후」 가 아니라 거절되고, 스스로 푼 것을 「학생이 ESC 로 풀었다」 로 읽으면 월드가 저절로 닫힌다.
 */
/** 월드 화면을 쓰는 곳의 수 */
let users = 0;
/** 지금의 전체 화면은 우리가 켠 것이다 (학생이 먼저 켜 둔 것은 나갈 때 풀지 않는다) */
let ours = false;
/** 우리가 전체 화면을 풀고 있는 중이다 (그 끝에 오는 fullscreenchange 를 ESC 로 읽지 않게) */
let leaving = false;
/** 전체 화면을 청하고 답을 기다리는 중 */
let asking = false;

function leave() {
  if (!ours || !document.fullscreenElement) { ours = false; return; }
  ours = false;
  leaving = true;
  void (document.exitFullscreen?.() ?? Promise.resolve()).catch(() => undefined).finally(() => { leaving = false; });
}
function enter() {
  if (asking || document.fullscreenElement || !document.documentElement.requestFullscreen) return;
  asking = true;
  void document.documentElement.requestFullscreen().then(() => { ours = true; }).catch(() => undefined).finally(() => {
    asking = false;
    // 허락이 떨어지기 전에 월드를 닫았으면 바로 푼다 (월드 없이 전체 화면만 남지 않게)
    if (users === 0) leave();
  });
}

/**
 * 월드 화면: ESC 로 나가고, 문서 전체를 전체 화면으로 올린다.
 * 월드 층만이 아니라 문서 전체를 올리는 까닭 — 허브의 안내(선생님 도움 · 함께 고치기 동의)가 월드 위에 그대로 보여야 한다.
 * 전체 화면은 누른 직후에만 허락된다. 허락되지 않으면(주소로 바로 연 경우) 창 안을 꽉 채운 채로 둔다.
 * onExit 은 그때그때의 것을 부른다 (넘겨받은 함수가 바뀌어도 전체 화면을 건드리지 않는다).
 */
export function useWorldScreen(onExit: () => void) {
  const exit = useRef(onExit);
  exit.current = onExit;
  useEffect(() => {
    // 전체 화면이면 브라우저가 ESC 를 먼저 받아 전체 화면을 풀고(아래 fullscreenchange), 아니면 이 키로 닫는다
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) exit.current(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    users += 1;
    // 이미 전체 화면이었으면(학생이 먼저 켜 둔 것) 그대로 쓰고, 나갈 때도 풀지 않는다. 우리가 켠 것만 우리가 푼다
    const already = Boolean(document.fullscreenElement) && !ours && !leaving;
    enter();
    // 전체 화면을 ESC 로 풀면 월드도 닫는다 (우리가 푸는 중이면 아니다)
    const change = () => {
      if (document.fullscreenElement || leaving || !(ours || already)) return;
      // 같은 사건을 듣는 다른 월드 화면도 닫을 수 있게, 「우리 것」 표시는 모두 듣고 난 뒤에 지운다
      queueMicrotask(() => { ours = false; });
      exit.current();
    };
    document.addEventListener("fullscreenchange", change);
    return () => {
      users -= 1;
      document.removeEventListener("fullscreenchange", change);
      // 바로 다시 생기는 경우를 기다렸다가, 정말 아무도 없으면 푼다
      window.setTimeout(() => { if (users === 0) leave(); }, 0);
    };
  }, []);
}
