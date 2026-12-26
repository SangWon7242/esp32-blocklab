import { flag, holdFor, num, type Mission } from "@/track/world/mission";

/*
 * 등대 항구의 미션. 장면이 알린 사실만 본다:
 *   lit — 등대 불이 켜져 있는지 (장면이 정한 하나의 켜짐 · 꺼짐. 배 · 횟수 · 값 칸과 같은 사실이다)
 *   lamp — 밝기 0~1 (글에 적을 때만 쓴다 — 켜졌는지는 lit 로만 가린다)
 *   blinks — 이번 판에서 꺼졌다가 켜진 횟수 · onSec · offSec — 방금 끝난 켜짐 · 꺼짐의 길이 · phaseSec — 지금 박자가 이어진 시간
 * 수업 코드의 박자(2초 · 1초)는 여기서만 판정한다.
 */

export const sec = (v: number) => `${v.toFixed(1)}초`;
/** 잰 시간이 약속(goal)과 얼마나 다른지 한마디 */
const judge = (v: number, goal: number) => (Math.abs(v - goal) <= 0.4 ? "맞아요" : v > goal ? "길어요" : "짧아요");

export const missions: Mission[] = [
  {
    id: "lamp-on", title: "등대 불 켜기",
    goal: "등대에 불을 켜서 배가 항구를 찾게 해 주세요.",
    success: "등대 불이 1초 넘게 켜져 있어요.",
    hints: ["LED 가 이어진 핀에 어떤 값을 내보내면 불이 켜질까요?", "핀에 값을 내보내는 줄이 실행되는지 살펴봐요. 불이 켜지면 배의 등이 초록으로 바뀌어요."],
    explain: "코드가 LED 핀에 1(켜짐)을 내보내서 등대 불이 들어왔어요. 배는 그 불빛을 보고 항구 쪽으로 움직여요.",
    check: (o, memo) => {
      const on = flag(o.facts, "lit");
      const p = holdFor("on", memo, on, o.dt, 1);
      return { progress: p, done: p >= 1, now: on ? "등대에 불이 들어왔어요" : num(o.facts, "lamp") > 0.03 ? "불빛이 아직 흐려요" : "등대가 아직 어두워요" };
    },
  },
  {
    id: "blink", title: "깜빡이는 신호",
    goal: "등대 불을 켰다 껐다 해서 세 번 깜빡이게 해 주세요.",
    success: "등대 불이 세 번 깜빡였어요.",
    hints: ["한 번 켜기만 하면 깜빡이지 않아요. 켠 다음에 무엇을 해야 할까요?", "켜기 → 기다리기 → 끄기 → 기다리기가 계속 되풀이되는지 봐요.", "기다리는 시간이 없으면 너무 빨라서 눈에 보이지 않아요."],
    explain: "켜기와 끄기 사이에 기다리는 시간을 두고 되풀이했기 때문에 불이 깜빡였어요. 꺼졌다가 다시 켜질 때마다 한 번으로 세요.",
    check: (o, memo) => {
      // 미션을 시작한 뒤에 꺼졌다가 켜진 것만 센다 — 시작할 때 이미 켜져 있던 불은 깜빡인 것이 아니다.
      // 장면이 센 횟수(값 칸의 「깜빡인 횟수」)가 그 뒤로 얼마나 늘었는지 본다 (새 판이라 횟수가 줄었으면 거기서부터 다시)
      const blinks = num(o.facts, "blinks"), base = memo.base as number | undefined;
      if (base === undefined || blinks < base) memo.base = blinks;
      const n = blinks - (memo.base as number);
      return { progress: n / 3, done: n >= 3, now: n ? `${n}번 깜빡였어요` : "아직 한 번도 깜빡이지 않았어요" };
    },
  },
  {
    id: "signal", title: "약속한 신호 보내기",
    goal: "이 항구의 약속은 「2초 켜고 1초 끄기」 예요. 이 신호를 세 번 이어서 보내요. 배를 누르면 다음 배가 신호를 보고 들어와요.",
    success: "켜짐 2초 · 꺼짐 1초 신호가 세 번 이어졌어요.",
    hints: ["아래에 적힌 「켜짐 몇 초 · 꺼짐 몇 초」 는 방금 잰 시간이에요. 약속과 어디가 다른가요?", "켠 뒤에 기다리는 시간과 끈 뒤에 기다리는 시간을 따로 맞춰요.", "한 번이라도 틀리면 처음부터 다시 세요. 같은 박자가 계속 되풀이되는지 봐요."],
    explain: "켠 뒤 2초, 끈 뒤 1초를 기다리게 해서 약속한 박자가 됐어요. 기다리는 시간을 바꾸면 신호의 박자가 달라져요.",
    check: (o, memo) => {
      const blinks = num(o.facts, "blinks"), on = num(o.facts, "onSec"), off = num(o.facts, "offSec");
      let streak = (memo.streak as number | undefined) ?? 0;
      const last = memo.last as number | undefined;
      if (last === undefined || blinks < last) memo.last = blinks;
      else if (blinks > last) {
        // 다시 켜지는 순간: 방금 끝난 켜짐 · 꺼짐 한 쌍을 본다
        memo.last = blinks;
        if (on > 0 && off > 0) {
          streak = Math.abs(on - 2) <= 0.4 && Math.abs(off - 1) <= 0.4 ? streak + 1 : 0;
          memo.seen = true;
        }
      }
      memo.streak = streak;
      const lit = flag(o.facts, "lit"), phase = num(o.facts, "phaseSec");
      let now = "신호를 기다리고 있어요. 등대를 켰다 껐다 해 봐요";
      if (phase > 3.6) now = lit ? "불이 계속 켜져 있어요. 꺼지는 시간도 있어야 신호가 돼요" : "불이 계속 꺼져 있어요. 배가 길을 잃어요";
      else if (memo.seen === true) now = `켜짐 ${sec(on)}(${judge(on, 2)}) · 꺼짐 ${sec(off)}(${judge(off, 1)}) · 이어서 ${Math.min(streak, 3)}/3번`;
      return { progress: streak / 3, done: streak >= 3, now };
    },
  },
];
