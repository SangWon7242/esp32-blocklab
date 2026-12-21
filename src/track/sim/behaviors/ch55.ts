import { once, type Behavior, type Board } from "../engine";

/**
 * 55장 피지컬 AI P5 「따라 하는 로봇 팔」 — 미션 2 mission2_smooth.py: 몸 인식 AI 가 더 높이 든 손의 높이를 보낼 때마다 on_hand(height).
 * 각도 = (높이 − 20) × 3 을 0~180 으로 막고, 마지막으로 보낸 각도와 15도 이상 차이 날 때만 서보(4번)를 그 각도로 돌린다.
 */
const SERVO = 4;

type S = { last?: number; lastAngle: number };

function onHand(b: Board, s: S, height: number) {
  const angle = Math.max(0, Math.min(180, (height - 20) * 3));
  b.print(`각도 ${angle}`);
  if (Math.abs(angle - s.lastAngle) >= 15) {
    b.servo(SERVO, angle); // set_angle(servo, angle)
    s.lastAngle = angle;
  }
}

const behavior: Behavior = (b) => {
  const s = b.state as S;
  if (once(b)) {
    b.servo(SERVO, 0); // servo.duty_u16(1638) 준비 (0도)
    s.lastAngle = 0;
    b.print("AI 눈을 기다려요");
  }
  const { left, right } = b.body();
  const height = Math.max(left, right);
  if (height !== s.last) {
    s.last = height;
    onHand(b, s, height);
  }
};
export default behavior;
