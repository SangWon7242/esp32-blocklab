import { once, type Behavior, type Board } from "../engine";
import { idiv } from "./program";

/**
 * 53장 피지컬 AI P3 「허공 악기」 — 미션 2 mission2_names.py: 몸 인식 AI 가 더 높이 든 손의 높이를 보낼 때마다 on_hand(height).
 * 20 아래면 조용히, 아니면 높이를 도레미 여덟 칸으로 나눠 그 음(25번 수동 부저)을 내고 음 이름을 찍는다.
 */
const BUZZER = 25;
const NOTES = [262, 294, 330, 349, 392, 440, 494, 523];
const NAMES = ["도", "레", "미", "파", "솔", "라", "시", "높은 도"];

function onHand(b: Board, height: number) {
  b.print(`손 높이 ${height}`);
  if (height < 20) {
    b.tone(BUZZER, 0);
    return;
  }
  const step = Math.min(idiv(height - 20, 10), 7);
  b.tone(BUZZER, NOTES[step]);
  b.print(NAMES[step]);
}

const behavior: Behavior = (b) => {
  const s = b.state as { last?: number };
  if (once(b)) {
    b.tone(BUZZER, 0);
    b.print("AI 눈을 기다려요");
  }
  const { left, right } = b.body();
  const height = Math.max(left, right);
  if (height !== s.last) {
    s.last = height;
    onHand(b, height);
  }
};
export default behavior;
