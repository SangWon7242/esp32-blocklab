import { every, type Behavior } from "../engine";

/**
 * 29장 센서 일기장 — 미션 mission2_max.py: 10초마다 13번 DHT11 의 온도를 리스트에 적고(최근 20개만),
 * 점이 둘 생기기 전에는 WAIT..., 그 뒤로는 OLED 에 꺾은선 그래프와 가장 높은 온도(MAX)를 보인다.
 * 시뮬레이션 OLED 는 글자 줄만 보여 줄 수 있어서 그래프 대신 MAX · 지금 온도 · 적은 개수를 글로 보인다 (21장과 같음)
 */
const behavior: Behavior = (b) => {
  every(b, 10, () => {
    const temps = ((b.state.temps as number[] | undefined) ?? []).slice();
    temps.push(Math.round(b.dht().temp)); // DHT11 은 정수로 준다
    if (temps.length > 20) temps.shift(); // pop(0)
    b.state.temps = temps;
    if (temps.length < 2) b.oled(["", "", "", "WAIT..."]);
    else b.oled([`MAX ${Math.max(...temps)}C`, `NOW ${temps[temps.length - 1]}C`, `REC ${temps.length}`]);
  });
};
export default behavior;
