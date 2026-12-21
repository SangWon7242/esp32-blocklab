import { every, once, printChange, type Behavior } from "../engine";

/**
 * 60장 저항은 왜 필요할까 — 14번 버튼을 누르고 있는 동안 26번 LED 를 켜고, 핀 값이 바뀔 때마다 출력 창에 찍는다.
 * 배선도가 둘이라 (1부 wiring-pulldown: 10kΩ 풀다운이라 누르면 1 / 2부 wiring-pullup: 안쪽 풀업이라 누르면 0)
 * 시작할 때 손을 뗀 값을 기억해 두고, 그 값과 다르면 「누름」으로 본다.
 *   - 풀다운 그림: step2_pulldown.py 와 같다 (값이 1 이면 켜기)
 *   - 풀업 그림: 미션 mission_pullup_led.py 와 같다 (값이 0 이면 켜기)
 * 떠 있는 핀(10kΩ 를 뺀 ①)은 시뮬레이션이 흉내 내지 않는다 — 3D 장면에는 늘 저항 또는 풀업이 있다.
 */
const behavior: Behavior = (b) => {
  if (once(b)) b.state.rest = b.read(14);
  every(b, 0.2, () => {
    const v = b.read(14);
    printChange(b, "button", String(v));
    b.write(26, v !== b.state.rest);
  });
};
export default behavior;
