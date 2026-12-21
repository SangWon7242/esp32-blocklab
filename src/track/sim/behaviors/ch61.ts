import type { Behavior } from "../engine";
import { parseUrl, program, setColor } from "./program";

/**
 * F24 택배함 알리미 — mission_parcel.py (통합 미션 정답): 폰 요청이 올 때마다 17번 장애물 감지 센서를 확인해
 * 택배가 있으면(0) 「택배 도착」 · 파랑, 없으면 「비어 있음」 · 초록(RGB 27 · 25 · 26). 질의 open=yes 면 새로고침 0 인
 * OPEN 페이지로 먼저 답하고 서보(4)를 90도로 풀었다가 3초 뒤 0도로 잠근다. 아니면 2초 새로고침 페이지로 답한다.
 * 폰은 처음에 / 를 열고, 새로고침 2 페이지를 보는 동안에는 2초마다 같은 주소를 다시 연다(meta refresh). OPEN 페이지는 다시 열지 않는다.
 */
const IP = "192.168.0.5";
const PINS: [number, number, number] = [27, 25, 26];
const OPEN_BUTTON = [{ label: "open=yes", path: "/cmd?open=yes" }];
const HOME_BUTTON = [{ label: "home=1", path: "/cmd?home=1" }];

const behavior: Behavior = program(function* (b) {
  yield 1; // wifi_connect: 공유기에 붙을 때까지 기다린다
  b.print(`IP: ${IP}`);
  b.servo(4, 0);
  b.print(IP);
  let last = "/"; // 폰이 지금 보고 있는 주소
  let refresh = true; // 그 페이지가 새로고침되는지
  let next = b.t; // 다음 새로고침 때 (처음에는 폰이 바로 / 를 연다)
  for (;;) {
    // conn, path, query = web_accept(server): 버튼 요청 또는 새로고침을 기다린다
    let url: string | null = null;
    while (url === null) {
      url = b.request();
      if (url === null && refresh && b.t >= next) url = last;
      if (url === null) yield 0.05;
    }
    const near = b.read(17) === 0;
    const state = near ? "택배 도착" : "비어 있음";
    setColor(b, PINS, near ? [0, 0, 100] : [0, 100, 0]);
    last = url;
    if ((parseUrl(url).query.open ?? "") === "yes") {
      b.page("Parcel Box", HOME_BUTTON, ["OPEN"]);
      refresh = false;
      b.servo(4, 90);
      yield 3;
      b.servo(4, 0);
    } else {
      b.page("Parcel Box", OPEN_BUTTON, [state]);
      refresh = true;
      next = b.t + 2;
    }
  }
});
export default behavior;
