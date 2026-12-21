import { once, type Behavior, type Board } from "../engine";
import { setColor } from "./program";

/**
 * 56장 피지컬 AI P6 「쓰레기 분류기」 — 미션 2 mission2_none.py: 노트북 AI 가 아이가 사진으로 가르친 물건을 알아볼 때마다
 * on_card(card). 캔은 갈림길 서보(4번) 0도 + 빨강, 종이는 90도 + 파랑, 플라스틱은 180도 + 초록, 물건이 없으면 90도 + 끔.
 */
const SERVO = 4;
const RGB: [number, number, number] = [27, 25, 26];

const SORT: Record<string, { angle: number; rgb: [number, number, number] }> = {
  can: { angle: 0, rgb: [100, 0, 0] },
  paper: { angle: 90, rgb: [0, 0, 100] },
  plastic: { angle: 180, rgb: [0, 100, 0] },
  none: { angle: 90, rgb: [0, 0, 0] },
};

function onCard(b: Board, card: string) {
  b.print(`AI 가 본 물건: ${card}`);
  const to = SORT[card];
  if (!to) return;
  b.servo(SERVO, to.angle); // set_angle(servo, …)
  setColor(b, RGB, to.rgb);
}

const behavior: Behavior = (b) => {
  const s = b.state as { last?: string };
  if (once(b)) {
    b.servo(SERVO, 90);
    setColor(b, RGB, [0, 0, 0]);
    b.print("AI 눈을 기다려요");
  }
  const card = b.aiCard();
  if (card !== s.last) {
    s.last = card;
    onCard(b, card);
  }
};
export default behavior;
