import { cycle, type Behavior } from "../engine";
import { setColor } from "./program";

/** 5장 RGB LED — 추가 미션 「무지개」(extra2_rainbow.py): 빨강(27) · 초록(25) · 파랑(26) 세 PWM 으로 빨주노초파남보 일곱 색을 0.5초씩 끝없이 바꾼다 */
const RAINBOW: [number, number, number][] = [[100, 0, 0], [100, 50, 0], [100, 100, 0], [0, 100, 0], [0, 0, 100], [29, 0, 51], [58, 0, 83]];

const behavior: Behavior = (b) => {
  // set_color: 밝기 0~100(%) 에 10 을 곱해 duty 로 (r * 10)
  cycle(b, RAINBOW.map((rgb) => [() => setColor(b, [27, 25, 26], rgb), 0.5]));
};
export default behavior;
