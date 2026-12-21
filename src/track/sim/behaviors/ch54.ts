import { once, type Behavior, type Board } from "../engine";

/**
 * 54장 피지컬 AI P4 「손 들기 투표」 — 미션 1 mission1_no.py: 몸 인식 AI 가 머리 · 두 손 높이를 보낼 때마다 on_body(head, left, right).
 * 오른손을 **새로 들 때만** 찬성(yes) 하나, 왼손을 새로 들 때만 반대(no) 하나를 센다 (들고 있는 동안에는 더 세지 않는다).
 * 숫자 화면(TM1637, CLK 18 · DIO 19)에 tm.numbers(yes, no, True) → "찬성:반대".
 */
type S = { last?: string; yes: number; no: number; rightUp: boolean; leftUp: boolean };

const two = (n: number) => String(n).padStart(2, "0");
const show = (b: Board, s: S) => b.tm(`${two(s.yes)}:${two(s.no)}`); // tm.numbers(yes, no, True)

function onBody(b: Board, s: S, head: number, left: number, right: number) {
  if (right > head) {
    if (!s.rightUp) s.yes += 1;
    s.rightUp = true;
  } else s.rightUp = false;
  if (left > head) {
    if (!s.leftUp) s.no += 1;
    s.leftUp = true;
  } else s.leftUp = false;
  show(b, s);
}

const behavior: Behavior = (b) => {
  const s = b.state as S;
  if (once(b)) {
    s.yes = 0;
    s.no = 0;
    s.rightUp = false;
    s.leftUp = false;
    show(b, s);
    b.print("AI 눈을 기다려요");
  }
  // AI 는 높이가 바뀔 때만 보드에 알린다
  const { head, left, right } = b.body();
  const key = `${head},${left},${right}`;
  if (key !== s.last) {
    s.last = key;
    onBody(b, s, head, left, right);
  }
};
export default behavior;
