import { once, type Behavior, type Board } from "../engine";
import { setColor } from "./program";

/**
 * 51장 피지컬 AI P1 「색깔 카드로 켜는 불」 — 미션 2 mission2_none.py: 노트북 AI 가 카드를 알아볼 때마다 보드에서
 * on_card(card) 가 불리고, RGB(27 · 25 · 26)가 그 카드 색으로 켜진다. 카드가 없으면(none) 끈다.
 * 보라(purple)는 이 코드가 모르는 카드라 LED 가 그대로다 (추가 미션에서 더한다).
 */
const RGB: [number, number, number] = [27, 25, 26];

function onCard(b: Board, card: string) {
  b.print(`AI 가 본 카드: ${card}`);
  if (card === "red") setColor(b, RGB, [255, 0, 0]);
  else if (card === "green") setColor(b, RGB, [0, 255, 0]);
  else if (card === "blue") setColor(b, RGB, [0, 0, 255]);
  else if (card === "yellow") setColor(b, RGB, [255, 200, 0]);
  else if (card === "none") setColor(b, RGB, [0, 0, 0]);
}

const behavior: Behavior = (b) => {
  const s = b.state as { last?: string };
  if (once(b)) {
    setColor(b, RGB, [0, 0, 0]);
    b.print("AI 눈을 기다려요");
  }
  // AI 는 카드가 바뀔 때만 보드에 알린다
  const card = b.aiCard();
  if (card !== s.last) {
    s.last = card;
    onCard(b, card);
  }
};
export default behavior;
