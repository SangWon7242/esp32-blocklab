import { once, type Behavior, type Board } from "../engine";

/**
 * 52장 피지컬 AI P2 「팔 신호등」 — 미션 2 mission2_both.py: 몸 인식 AI 가 머리 · 두 손 높이를 보낼 때마다 on_body(head, left, right).
 * 두 손 다 머리보다 높으면 노랑(14), 오른손만이면 빨강(13), 왼손만이면 초록(16), 아니면 모두 끈다.
 */
const RED = 13, YELLOW = 14, GREEN = 16;

function onBody(b: Board, head: number, left: number, right: number) {
  b.print(`머리 ${head} 왼손 ${left} 오른손 ${right}`);
  b.write(RED, 0);
  b.write(YELLOW, 0);
  b.write(GREEN, 0);
  if (left > head && right > head) b.write(YELLOW, 1);
  else if (right > head) b.write(RED, 1);
  else if (left > head) b.write(GREEN, 1);
}

const behavior: Behavior = (b) => {
  const s = b.state as { last?: string };
  if (once(b)) {
    b.write(RED, 0);
    b.write(YELLOW, 0);
    b.write(GREEN, 0);
    b.print("AI 눈을 기다려요");
  }
  // AI 는 높이가 바뀔 때만 보드에 알린다
  const { head, left, right } = b.body();
  const key = `${head},${left},${right}`;
  if (key !== s.last) {
    s.last = key;
    onBody(b, head, left, right);
  }
};
export default behavior;
