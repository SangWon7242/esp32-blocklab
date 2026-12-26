import { num, type Facts, type Mission, type MissionStatus, type Observation } from "@/track/world/mission";
import { PASS_FAR, PASS_NEAR } from "./people";

/*
 * 자동문 미션: 장면이 알린 사실만 보고 판정한다.
 * 가상 센서에서는 손님 · 행인이 스스로 오고, 실제 보드에서는 센서 앞의 사람이 손님(문 앞까지 다가옴)도 행인(멀찍이 지나감)도 된다 —
 * 글은 두 경우 모두에 맞게 적고, 어떻게 하면 되는지는 「지금 상태」 줄에서 모드에 맞춰 알려 준다.
 * 들어간 사람은 가리지 않고 센다 (entered): 스스로 온 손님이든 끌어 온 방문객이든 문으로 들어갔으면 한 명이다 — 끌어도 되고 기다려도 된다.
 */

/** 미션을 시작한 뒤로 그 숫자가 늘어난 만큼. 시작할 때의 숫자를 memo 에 적어 둔다 (새 판이라 숫자가 줄었으면 거기서 다시 센다) */
export function grown(memo: Record<string, unknown>, facts: Readonly<Facts>, key: string): number {
  const v = num(facts, key), base = memo[key];
  if (typeof base !== "number" || v < base) { memo[key] = v; return 0; }
  return v - base;
}

const REAL_GUEST = "실제 센서 앞으로 다가가면 손님 한 명이 와요. 물러났다가 다시 다가가면 다음 손님이에요.";
const REAL_PASS = `실제 센서에서 ${PASS_NEAR / 100}m 넘게 떨어져 지나가면 행인, 문 앞까지 다가가면 손님이에요.`;
const REAL_BAND = `센서가 ${PASS_NEAR / 100}m 넘는 곳에서 누군가를 보고 있어요. 센서 앞이 ${PASS_FAR / 100}m 넘게 비면 행인 한 명이 지나간 거예요.`;
const NO_OPEN = "문 앞에서 기다리던 손님에게 문이 열리지 않았어요.";

/** 문 앞에 아무도 없다고 보는 거리(cm) · 그때 문이 열려 있어도 봐주는 시간(초). 손님이 지나간 뒤 잠깐 열려 있는 것은 괜찮다 */
const EMPTY_CM = 150, EMPTY_OPEN_SEC = 6;
const NEVER_SHUT = "문 앞에 아무도 없는데 문이 오래 열려 있어요. 사람이 없을 때는 닫혀 있다가, 가까이 오면 열려야 해요.";
/**
 * 「사람이 올 때만 여는」 문인지: 늘 열어 두기만 하는 코드는 거리를 보지 않고도 손님이 들어가므로 따로 가려낸다.
 * 문이 열린 채 문 앞이 비어 있던 시간을 모은다 (문이 다 닫히면 처음부터). 그 시간이 길면 닫지 않는 문이다 —
 * 손님이 잇달아 와서 문 앞이 잠깐씩 차도 모은 시간은 지워지지 않는다. 문 앞에 사람이 서 있는 동안은 세지 않는다
 * (서 있는 사람에게 계속 열어 주는 것은 맞는 동작이다).
 * 미션은 문이 다시 닫힌 것까지 봐야 끝난다 (shut). 실패면 그 까닭을 돌려준다
 */
function alwaysOpen(o: Observation, memo: Record<string, unknown>, progress: number): { failed?: MissionStatus; shut: boolean } {
  const open = num(o.facts, "doorOpen"), cm = num(o.facts, "visitorCm", 400), shut = open < 0.1;
  let empty = (memo.emptyOpen as number | undefined) ?? 0;
  if (shut) empty = 0;
  else if (open > 0.5 && cm > EMPTY_CM) empty += o.dt;
  memo.emptyOpen = empty;
  return empty > EMPTY_OPEN_SEC ? { failed: { progress, failed: NEVER_SHUT }, shut } : { shut };
}

export const missions: Mission[] = [
  {
    id: "one-in", title: "손님 한 명 들여보내기",
    goal: "문 앞에 사람이 서면 문이 열려서 한 명이 가게 안으로 들어가고, 지나간 뒤에는 문이 다시 닫히게 해요.",
    success: "문 앞에 선 사람이 열린 문으로 가게 안에 들어가고, 그 뒤에 문이 닫혀요.",
    hints: [
      "손님이 문 앞까지 걸어오기를 기다리거나, 표시가 떠 있는 방문객을 끌어서 문 앞에 데려가요. 실제 보드라면 센서 앞으로 직접 다가가요. 바닥의 숫자는 센서에서 떨어진 거리(cm)예요.",
      "아래의 센서 거리가 얼마보다 작아질 때 서보 명령 각도가 바뀌는지 살펴봐요.",
      "문이 열리지 않으면, 코드에서 거리를 비교하는 숫자와 서보에 내리는 각도를 확인해요.",
    ],
    explain: "초음파 센서가 잰 거리가 기준보다 작아지자 코드가 서보에 여는 각도를 명령했어요. 그래서 문이 열렸고 문 앞에 선 사람이 들어갈 수 있었어요. 사람이 지나간 뒤에는 닫는 각도를 명령해 문이 다시 닫혔어요.",
    check: (o, memo) => {
      const f = o.facts, bumped = grown(memo, f, "bumped"), came = grown(memo, f, "entered");
      if (bumped > 0) return { progress: 0, failed: "문이 닫히다가 들어가던 사람과 부딪혔어요. 문을 열어 두는 시간을 살펴봐요." };
      const door = alwaysOpen(o, memo, came > 0 ? 0.9 : 0);
      if (door.failed) return door.failed;
      // 들어간 뒤 문이 다시 닫혀야 끝난다 (열어 두기만 하는 문은 자동문이 아니다)
      if (came > 0) return door.shut ? { progress: 1, done: true } : { progress: 0.9, now: "한 명이 들어갔어요. 이제 문이 다시 닫히는지 봐요." };
      const cm = num(f, "visitorCm", 400), open = num(f, "doorOpen");
      const near = Math.max(0, Math.min(1, (300 - cm) / 290));
      return {
        progress: open > 0.5 ? 0.8 : near * 0.6,
        now: open > 0.5 ? "문이 열렸어요. 문 가까이에 있는 사람이 들어가요." : cm < 20 ? "문 앞에 사람이 있는데 아직 닫혀 있어요." : cm >= 399 ? "센서 앞에 아무도 없어요." : `센서 앞 사람까지 ${Math.round(cm)}cm 예요.`,
      };
    },
  },
  {
    id: "three-safe", title: "손님 세 명 안전하게",
    goal: "손님이 한 명씩 문 앞에 와서 기다려요. 세 명이 이어서 부딪히지 않고 들어가게 해요.",
    success: "손님 세 명이 이어서 들어가고, 문에 부딪히거나 기다리다 포기한 손님이 없어요. 문 앞이 비면 문이 닫혀요.",
    hints: [
      "손님은 문 바로 앞에 서서 기다려요. 그 자리에서 센서 거리가 몇 cm 인지 아래에서 확인해요.",
      "문이 열린 뒤 손님이 다 지나갈 때까지 열려 있나요? 열어 두는 시간을 살펴봐요.",
      "문을 닫은 뒤 다음 손님을 알아보기까지 너무 오래 쉬면 손님이 기다리다 포기해요.",
    ],
    explain: "거리가 기준보다 가까워지면 문을 열고, 손님이 지나갈 만큼 충분히 기다렸다가 닫았어요. 여는 조건과 기다리는 시간이 알맞아서 모두 안전하게 들어갔어요.",
    check: (o, memo) => {
      const f = o.facts, came = grown(memo, f, "entered"), bumped = grown(memo, f, "bumped"), gaveUp = grown(memo, f, "gaveUp");
      if (bumped > 0) return { progress: came / 3, failed: "문이 닫히다가 손님과 부딪혔어요. 문을 열어 두는 시간이 충분한지 살펴봐요." };
      if (gaveUp > 0) return { progress: came / 3, failed: `${NO_OPEN} 손님이 서는 자리의 거리를 확인해요.` };
      const door = alwaysOpen(o, memo, Math.min(came / 3, 0.95));
      if (door.failed) return door.failed;
      if (came >= 3) return door.shut ? { progress: 1, done: true } : { progress: 0.95, now: "세 명이 들어갔어요. 이제 문이 다시 닫히는지 봐요." };
      return { progress: came / 3, now: f.real === true && came === 0 ? REAL_GUEST : `손님 ${came}명이 들어갔어요. (3명까지)` };
    },
  },
  {
    id: "no-false-open", title: "지나가는 사람에게는 열리지 않게",
    goal: "문 앞을 지나가기만 하는 사람에게는 문이 열리지 않고, 들어오려는 손님에게만 열리게 해요.",
    success: "행인이 세 번 지나가는 동안 문이 닫혀 있고, 손님 세 명이 들어가요.",
    hints: [
      "행인이 지나갈 때 센서 거리가 몇 cm 까지 내려가는지 아래에서 지켜봐요.",
      "문 앞에서 기다리는 손님의 거리와 지나가는 행인의 거리는 얼마나 다른가요?",
      "문을 여는 거리 기준이 그 두 거리 사이에 있어야 해요.",
    ],
    explain: "행인은 센서에서 1m 넘게 떨어져 지나가고, 손님은 문 바로 앞에 서요. 문을 여는 기준을 그 사이의 가까운 거리로 잡았기 때문에 손님에게만 문이 열렸어요.",
    check: (o, memo) => {
      const f = o.facts, came = Math.min(grown(memo, f, "entered"), 3), by = Math.min(grown(memo, f, "passed"), 3);
      const falseOpen = grown(memo, f, "falseOpen"), heldOpen = grown(memo, f, "heldOpen"), gaveUp = grown(memo, f, "gaveUp");
      const progress = (came + by) / 6;
      if (falseOpen > 0) return { progress, failed: "지나가는 사람에게 문이 열렸어요. 문을 여는 거리 기준이 너무 멀지 않은지 살펴봐요." };
      if (heldOpen > 0) return { progress, failed: "지나가는 사람만 있는데 문이 열려 있었어요. 손님이 들어간 뒤에 문이 닫히는지 살펴봐요." };
      if (gaveUp > 0) return { progress, failed: `${NO_OPEN} 기준이 너무 가깝지 않은지 살펴봐요.` };
      if (came >= 3 && by >= 3) return { progress: 1, done: true };
      if (f.real === true) {
        if (f.passing === true) return { progress, now: REAL_BAND };
        if (came + by === 0) return { progress, now: REAL_PASS };
      }
      return { progress, now: `들어간 손님 ${came}명 · 문이 닫힌 채 지나간 행인 ${by}명 (3명씩)` };
    },
  },
];
