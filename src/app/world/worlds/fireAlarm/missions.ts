import { flag, num, type Facts, type Mission } from "@/track/world/mission";

/*
 * 화재 경보 월드의 미션. 장면이 알린 사실(facts)만 보고 판정한다 — 반올림하지 않은 값으로 따지고, 글로 적을 때만 다듬는다.
 *   ignitions  — 지금(마지막) 불의 번호. 미션마다 「어느 불을 보고 있는지」 를 이 번호로 묶는다
 *   alarmDelay — 그 불이 붙고 알림이 켜지기까지의 초 (-1 = 아직)
 *   evacuated  — 그 불의 알림을 듣고 모이는 곳에 있는 사람 수 (먼저 나와 있던 사람은 세지 않는다)
 *   staleAlarm — 그 불이 붙기 전부터 알림이 켜져 있다 (불을 알아챈 것이 아니다)
 *   selfFire   — 불이 저절로도 난다 (완성 예시 · 내 코드). 학생이 붙인 불도 저절로 난 불도 똑같이 불 한 건으로 판정한다
 */

/** 미션을 시작한 뒤 새로 난 불만 본다 (먼저 타고 있던 불로는 판정하지 않는다) */
function freshFire(facts: Readonly<Facts>, memo: Record<string, unknown>): boolean {
  const n = num(facts, "ignitions");
  if (memo.base === undefined) memo.base = n;
  return n > (memo.base as number);
}
const WAIT_FIRE = "가스레인지(알코올램프)를 눌러 불을 붙여 봐요";
/** 불이 저절로도 날 때: 기다려도 되고 직접 붙여도 된다 */
const WAIT_SELF = "곧 불이 나요. 기다려도 되고, 가스레인지(알코올램프)를 눌러 바로 붙여도 돼요";
const waiting = (facts: Readonly<Facts>) => {
  const self = flag(facts, "selfFire");
  if (num(facts, "fire") > 0) return { progress: 0, now: self ? "지금 타는 불이 꺼진 뒤, 다음 불부터 봐요" : "지금 타는 불을 먼저 꺼요" };
  return { progress: 0, now: self ? WAIT_SELF : WAIT_FIRE };
};
const LIMIT = 3;
/** 기준을 넘긴 시간을 적을 때: 올림한다 (3.02초를 「3.0초」 로 적으면 기준 안인 것처럼 읽힌다) */
const over = (sec: number) => (Math.ceil(sec * 10) / 10).toFixed(1);
const STALE = "불이 붙기 전부터 알림이 켜져 있었어요. 불을 알아챈 것이 아니에요.";
/** 불이 꺼지는 순간 알림이 「켜져 있었다」 고 보는 틈(초). 삑삑 끊어 울리는 알림(2초마다 0.5초)도 켜져 있는 것으로 친다 */
const ALARM_GAP = 2.5;

export const missions: Mission[] = [
  {
    id: "alert-fast", title: "불이 나면 바로 알리기",
    goal: "불이 나면 3초 안에 알림(경보기 · 경광등 · 안내판 …)이 켜지는지 확인해요.",
    success: "불이 붙고 3초 안에 알림이 켜져요.",
    hints: ["불꽃 센서 값은 불꽃이 보이면 커져요. 불이 날 때 아래의 「불꽃 센서」 값이 어떻게 바뀌는지 봐요.", "코드가 센서 값을 얼마나 자주 읽나요? 쉬는 시간이 길면 그만큼 늦게 알아채요.", "기준 숫자가 불꽃이 보일 때의 값보다 크면, 불이 나도 조건이 참이 되지 않아요."],
    explain: "불꽃 센서 값이 기준보다 커지자 코드가 곧바로 출력 부품을 켰어요. 값을 자주 읽을수록 더 빨리 알릴 수 있어요.",
    check: (o, memo) => {
      if (!freshFire(o.facts, memo)) return waiting(o.facts);
      const delay = num(o.facts, "alarmDelay", -1), age = num(o.facts, "fireAge"), burning = num(o.facts, "fire") > 0;
      if (delay >= 0 && delay <= LIMIT) return { progress: 1, done: true };
      if (delay > LIMIT) return { progress: 0.3, failed: `알림이 ${over(delay)}초 뒤에 켜졌어요. 3초 안에 켜져야 해요.` };
      if (burning && age > LIMIT) {
        if (flag(o.facts, "alarm")) return { progress: 0.2, failed: STALE };
        // 안내판만 있는 프로젝트: 어떤 글자가 떠야 알림인지 알려 준다
        const word = o.facts.noticeWord;
        return { progress: 0.2, failed: `불이 붙고 3초가 지났는데 알림이 켜지지 않았어요.${typeof word === "string" && word ? ` 안내판에 ${word} 글자가 떠야 알림으로 봐요.` : ""}` };
      }
      if (!burning) return { progress: 0, failed: "알림이 켜지기 전에 불이 꺼졌어요. 알림이 켜질 때까지 기다려 봐요." };
      return { progress: 0.3 + 0.2 * Math.min(1, age / LIMIT), now: `불이 붙었어요 — ${age.toFixed(1)}초` };
    },
  },
  {
    id: "everyone-out", title: "모두 대피시키기",
    goal: "불이 다 번지기 전에, 그 건물 사람들이 모두 「모이는 곳」 에 닿게 해요.",
    success: "불이 다 번지기 전에 모두 모이는 곳에 모여요.",
    hints: ["사람들은 알림이 켜져야 불이 난 줄 알아요. 알림이 늦으면 대피도 늦어요.", "불이 다 번지는 데 20초쯤 걸려요. 모이는 곳까지 걸어가는 시간도 생각해요.", "알림이 켜졌다 바로 꺼지지는 않나요? 불이 타는 동안 계속 켜져 있어야 해요."],
    explain: "알림이 일찍 켜져서 사람들이 불이 작을 때 걸어 나올 수 있었어요. 경보는 불을 끄는 장치가 아니라 사람을 지키는 장치예요.",
    check: (o, memo) => {
      if (!freshFire(o.facts, memo)) return waiting(o.facts);
      // evacuated 는 이번 불의 알림을 듣고 모인 사람만이다 (지난 불 · 거짓 경보로 나와 있던 사람은 들어가지 않는다)
      const gone = num(o.facts, "evacuated"), all = Math.max(1, num(o.facts, "people")), fire = num(o.facts, "fire");
      if (flag(o.facts, "tooLate")) return { progress: gone / all, failed: "불이 다 번질 때까지 알림이 없었어요. 사람들이 늦게야 나왔어요." };
      if (gone >= all) return { progress: 1, done: true };
      if (flag(o.facts, "staleAlarm") && num(o.facts, "fireAge") > LIMIT) return { progress: 0, failed: `${STALE} 사람들도 이번 불 때문에 나온 것이 아니에요.` };
      if (fire >= 1) return { progress: gone / all, failed: `불이 다 번졌는데 ${all - gone}명이 아직 모이는 곳에 닿지 못했어요.` };
      if (fire <= 0 && !flag(o.facts, "alarm") && gone === 0 && num(o.facts, "alarmDelay", -1) < 0) return { progress: 0, failed: "알림이 켜지기 전에 불이 꺼져서 아무도 대피하지 않았어요." };
      const early = num(o.facts, "gathered") > gone ? " · 먼저 나와 있던 사람은 이번 알림을 들어야 세요" : "";
      return { progress: gone / all, now: `모이는 곳에 ${gone}명 / ${all}명 · 불 크기 ${Math.round(fire * 100)}%${early}` };
    },
  },
  {
    id: "all-clear", title: "불이 꺼지면 경보도 끄기",
    goal: "불 → 알림 → 불 끄기 → 알림 꺼짐까지 한 바퀴를 해 봐요. 불이 없는데 알림이 3초 넘게 켜져 있으면 안 돼요.",
    success: "불이 꺼지고 3초 안에 알림도 꺼져요.",
    hints: ["소화기를 누르거나 불을 눌러서 불을 꺼요. 그대로 두면 알림을 듣고 온 소방관이 꺼 줘요.", "조건이 거짓일 때(불꽃이 안 보일 때) 코드가 출력 부품을 끄고 있나요?", "한 번 켜면 다시 끄지 않는 코드는 거짓 경보가 돼요. 켜는 줄과 끄는 줄이 둘 다 있는지 봐요."],
    explain: "불꽃이 안 보이자 코드가 출력 부품을 껐어요. 불이 없는데 울리는 경보는 믿을 수 없게 되니, 끄는 것도 켜는 것만큼 중요해요.",
    check: (o, memo) => {
      const stale = num(o.facts, "falseAlarm");
      if (stale > LIMIT) return { progress: memo.stage === 2 ? 0.7 : 0, failed: memo.stage === 2 ? "불이 꺼졌는데 알림이 3초 넘게 계속 켜져 있어요." : "불이 없는데 알림이 3초 넘게 켜져 있어요 (거짓 경보)." };
      if (!freshFire(o.facts, memo)) return waiting(o.facts);
      // 한 바퀴는 불 하나로 센다: 불을 다시 붙였으면 그 불로 처음부터 본다 (앞 불의 「꺼졌다」 로 성공하지 않게)
      const fireNo = num(o.facts, "ignitions");
      if (memo.fire !== fireNo) { memo.fire = fireNo; memo.stage = 0; }
      const burning = num(o.facts, "fire") > 0, alarm = flag(o.facts, "alarm");
      if (!memo.stage) {
        if (burning && alarm && num(o.facts, "alarmDelay", -1) >= 0) memo.stage = 1;
        else if (flag(o.facts, "staleAlarm")) return { progress: 0, failed: `${STALE} 알림이 꺼진 뒤에 난 불로 다시 봐요.` };
        else if (!burning) return { progress: 0, failed: "알림이 켜지기 전에 불이 꺼졌어요. 알림이 켜진 뒤에 꺼 봐요." };
        else return { progress: 0.15, now: "불이 붙었어요. 알림이 켜지길 기다려요" };
      }
      // 불이 타는 동안 알림이 마지막으로 켜져 있던 때 (한 번 삑 하고 마는 코드를 가려낸다)
      if (burning && alarm) memo.alarmAt = o.t;
      if (memo.stage === 1) {
        if (burning) return { progress: 0.4, now: o.t - (memo.alarmAt as number) > ALARM_GAP ? "불이 타고 있는데 알림이 꺼졌어요. 불이 타는 동안에는 계속 알려야 해요" : "알림이 켜졌어요. 이제 불을 꺼요" };
        // 불이 꺼지는 순간까지 알리고 있었어야 한다 — 그래야 그 뒤에 「알림이 꺼졌다」 가 코드가 끈 것이다
        if (o.t - (memo.alarmAt as number) > ALARM_GAP) return { progress: 0.4, failed: "불이 꺼지기 전에 알림이 먼저 꺼져 있었어요. 불이 타는 동안에는 알림이 계속 켜져 있어야 해요." };
        memo.stage = 2;
      }
      // 성공은 지금 불도 알림도 꺼져 있을 때만
      if (burning) return { progress: 0.4, now: "불이 아직 타고 있어요. 불을 꺼요" };
      if (alarm) return { progress: 0.7, now: `불이 꺼졌어요. 알림이 꺼지길 기다려요 — ${stale.toFixed(1)}초` };
      return { progress: 1, done: true };
    },
  },
];
