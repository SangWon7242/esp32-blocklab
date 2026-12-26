import { countRises, flag, holdFor, num, type Mission } from "@/track/world/mission";

/*
 * 햇빛 드는 교실의 미션. 장면이 알린 사실만 본다:
 *   sun 바깥 밝기 · glare 책상 눈부심 · through 살이 열린 정도 (모두 0~1)
 *   servoSet 이번 실행에서 코드가 서보에 각도를 내렸는지 · blindDeg 그 각도 (내린 적이 없으면 쉬는 모습의 0)
 *   dial 손잡이 0~1 · buttonDown 버튼이 눌려 있는지 · hasPanel 버튼과 손잡이가 있는 배선인지
 * 해는 저절로 뜨고 진다 (day.ts). 저절로 밝아져 닫힌 것도, 학생이 해를 끌어 올려 닫힌 것도 똑같이 「코드가 닫았다」 다.
 * 블라인드는 쉬는 모습이 「닫힘」 이라, 서보에 아무 명령도 내리지 않은 코드도 눈부심은 0 이다 —
 * 그래서 「막았다」 는 판정에는 servoSet 을 함께 본다 (코드가 한 일만 성공으로 친다).
 */

export const pct = (v: number) => `${Math.round(v * 100)} %`;

const NO_SERVO = "코드가 아직 서보에 각도를 내리지 않았어요. 블라인드가 쉬는 모습 그대로예요";

/** 손으로 움직이는 모드라는 증거를 가르는 값 */
const MANUAL = {
  /** 손잡이 자리(0~1 → 0~180도)와 서보 각도가 이만큼(도) 안에 있으면 「손잡이를 따라갔다」 */
  near: 12,
  /** 따라간 채로 손잡이가 이만큼 넘게 움직여야 한다. near 두 배(24도)보다 넓어서, 한 각도에 멈춰 있는 서보로는 채울 수 없다 */
  span: 0.15,
  /** 따라가지 못한 채 이만큼(초) 지나면 지금까지의 증거를 버린다 (코드가 한 박자 늦게 따라오는 것은 봐준다) */
  miss: 1,
} as const;

export const missions: Mission[] = [
  {
    id: "block-glare", title: "눈부심 막기",
    goal: "해가 높이 떠서 햇빛이 셀 때 블라인드가 햇빛을 막아 책상이 눈부시지 않아야 해요. 한낮이 될 때까지 기다려도 되고, 하늘의 해를 끌어 올려도 돼요.",
    success: "센 햇빛에도 책상 눈부심이 20 % 아래로 2초 동안 이어져요.",
    hints: [
      "해는 저절로 뜨고 져요. 기다리기 싫으면 하늘의 해를 끌어서 맨 위까지 올려요. 아래 값에서 바깥 밝기가 80 % 를 넘는지 봐요.",
      "햇빛이 셀 때 빛 센서 값은 커지나요, 작아지나요? 아래의 빛 센서 값을 지켜봐요.",
      "그 값일 때 코드가 어느 갈래로 가는지, 그 갈래에서 서보에 내리는 각도가 닫는 각도인지 따져 봐요.",
    ],
    explain: "빛 센서 값이 「밝음」 쪽 기준을 넘자 코드가 서보에 닫는 각도를 내렸어요. 살이 서면 햇빛이 살에 막혀 책상까지 오지 못해요.",
    check: (o, memo) => {
      const sun = num(o.facts, "sun"), glare = num(o.facts, "glare"), set = flag(o.facts, "servoSet");
      const strong = sun > 0.8, ok = set && strong && glare < 0.2;
      const p = holdFor("block", memo, ok, o.dt, 2);
      return { progress: p, done: p >= 1, now: !set ? NO_SERVO : !strong ? `아직 햇빛이 약해요. 한낮을 기다리거나 해를 끌어 올려요 (바깥 밝기 ${pct(sun)})` : ok ? "블라인드가 센 햇빛을 막고 있어요" : `센 햇빛이 책상까지 들어와 눈이 부셔요 (눈부심 ${pct(glare)})` };
    },
  },
  {
    id: "open-when-dull", title: "흐린 날에는 밝게",
    goal: "한 번의 실행에서 두 가지를 보여 줘요. 먼저 센 햇빛을 막고, 그다음 해가 기울어 흐려졌을 때 블라인드가 열려 빛을 들여야 해요. 해가 뜨고 지기를 기다려도 되고, 끌어서 옮겨도 돼요.",
    success: "센 햇빛은 막고, 흐린 날에는 블라인드가 70 % 넘게 열려 2초 동안 이어져요.",
    hints: [
      "해가 맨 위에 있을 때 블라인드가 닫히는지 봐요. 그다음 해가 아래로 내려갈 때를 지켜봐요. 기다리기 싫으면 해를 끌어서 옮겨요.",
      "해가 내려가는 동안 빛 센서 값이 어떻게 바뀌는지 봐요. 코드의 기준 숫자를 지나가나요?",
      "어두울 때 가는 갈래에서 서보에 내리는 각도가 활짝 여는 각도인지 확인해요.",
    ],
    explain: "빛 센서 값 하나를 기준 숫자로 나눠 밝을 때와 어두울 때 서로 다른 각도를 내렸어요. 그래서 같은 코드가 맑은 날에는 닫고 흐린 날에는 열어요.",
    check: (o, memo) => {
      const sun = num(o.facts, "sun"), glare = num(o.facts, "glare"), through = num(o.facts, "through"), set = flag(o.facts, "servoSet");
      if (memo.blocked !== true) {
        const strong = sun > 0.8, p = holdFor("block", memo, set && strong && glare < 0.2, o.dt, 1);
        if (p >= 1) memo.blocked = true;
        return { progress: p * 0.5, now: !set ? NO_SERVO : !strong ? `먼저 센 햇빛이 필요해요. 한낮을 기다리거나 해를 끌어 올려요 (바깥 밝기 ${pct(sun)})` : glare < 0.2 ? "센 햇빛을 막고 있어요" : "센 햇빛이 책상까지 들어와요. 먼저 눈부심을 막아요" };
      }
      const weak = sun < 0.3, p = holdFor("open", memo, weak && through > 0.7, o.dt, 2);
      return {
        progress: 0.5 + p * 0.5, done: p >= 1,
        now: !weak ? `좋아요. 이제 해가 기울어 흐려질 때를 기다리거나 해를 끌어 내려요 (바깥 밝기 ${pct(sun)})` : through > 0.7 ? "흐린 날에 블라인드가 열려 빛이 들어와요" : `바깥이 어두운데 블라인드가 아직 덜 열렸어요 (${pct(through)}). 코드의 기준 숫자와 여는 각도를 살펴봐요`,
      };
    },
  },
  {
    id: "manual-half", title: "손으로 반쯤", needs: ["button", "pot"],
    goal: "조작판의 버튼을 눌러 손으로 움직이는 모드로 바꾸고, 손잡이를 돌려 블라인드를 반쯤(서보 80~100도) 열어요.",
    success: "버튼을 누른 뒤 서보가 손잡이를 따라 움직이고, 손잡이로 맞춘 서보 명령 각도가 80~100도에서 2초 동안 이어져요.",
    hints: [
      "창 사이 기둥에 있는 조작판의 빨간 버튼을 한 번 눌러요. 시점 버튼으로 조작판을 가까이 볼 수 있어요.",
      "파란 손잡이를 누른 채 옆으로 끌어 봐요. 블라인드가 따라 움직이면 수동 모드예요.",
      "손잡이를 돌려도 그대로라면 아직 자동 모드예요. 버튼을 누른 순간에만 모드가 바뀌는지 코드를 살펴봐요.",
    ],
    explain: "버튼을 누른 순간 코드가 모드를 바꿨고, 수동 모드에서는 손잡이 값(0~4095)을 각도(0~180)로 바꿔 서보에 내렸어요. 손잡이가 가운데면 각도도 가운데예요.",
    check: (o, memo) => {
      if (o.facts.hasPanel !== true) return { progress: 0, now: "이 프로젝트에는 버튼과 손잡이가 없어서 이 미션은 할 수 없어요" };
      const deg = num(o.facts, "blindDeg"), dial = num(o.facts, "dial");
      // 버튼을 누를 때마다 처음부터 다시 본다: 누르면 모드가 바뀌므로, 그 전에 본 손잡이 · 서보의 움직임은 지금 모드의 증거가 아니다
      const presses = countRises("press", memo, o.facts.buttonDown === true);
      if (memo.presses !== presses) { memo.presses = presses; memo.dial0 = dial; memo.turned = false; memo.lo = dial; memo.hi = dial; memo.miss = MANUAL.miss; }
      const pressed = presses > 0;
      // 서보 각도가 손잡이 자리와 맞는지. 맞은 채로 손잡이가 지나간 범위(lo~hi)가 「손잡이를 따라 움직였다」 는 증거다
      const near = flag(o.facts, "servoSet") && Math.abs(deg - dial * 180) <= MANUAL.near;
      let miss = (memo.miss as number | undefined) ?? MANUAL.miss, lo = (memo.lo as number | undefined) ?? dial, hi = (memo.hi as number | undefined) ?? dial;
      if (near) {
        // 한동안 어긋나 있었으면 지금 자리에서 새로 잰다
        if (miss >= MANUAL.miss) lo = hi = dial;
        miss = 0;
        lo = Math.min(lo, dial); hi = Math.max(hi, dial);
      } else miss = Math.min(MANUAL.miss, miss + o.dt);
      memo.miss = miss; memo.lo = lo; memo.hi = hi;
      if (Math.abs(dial - (memo.dial0 as number)) > 0.08) memo.turned = true;
      const follows = pressed && miss < MANUAL.miss && hi - lo >= MANUAL.span, half = deg >= 80 && deg <= 100;
      const p = holdFor("half", memo, follows && near && half, o.dt, 2);
      const now = !pressed ? "먼저 조작판의 버튼을 눌러요"
        : memo.turned !== true ? "이제 손잡이를 돌려 봐요"
        : !follows ? (near ? "블라인드가 손잡이를 따라와요. 손잡이를 조금 더 돌려 봐요" : "손잡이를 돌려도 블라인드가 손잡이만큼 움직이지 않아요. 버튼을 한 번 더 눌러 볼까요?")
        : half ? `반쯤 열렸어요 (${Math.round(deg)}도). 그대로 있어요` : deg < 80 ? `조금 더 열어요 (지금 ${Math.round(deg)}도)` : `조금 닫아요 (지금 ${Math.round(deg)}도)`;
      return { progress: follows ? 0.4 + p * 0.6 : pressed ? 0.2 : 0, done: p >= 1, now };
    },
  },
];
