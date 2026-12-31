import type { Device } from "../sim/circuit";
import type { Inputs, Outputs } from "../sim/engine";
import type { LessonId } from "./lessons";
import type { Mission } from "./mission";
import { response } from "./response";
import type { EverydayId } from "./everyday";

export type FieldId = Exclude<LessonId, EverydayId | "16-tilt-pir" | "19-joystick">;
type Signal = ReturnType<typeof response>;
type Trial = {
  title: string;
  task: string;
  explain: string;
  marks: string[];
  observe: (v: Signal, o: Outputs, i: Inputs | null) => string | undefined;
  ordered?: boolean;
};
const fan = (v: Signal) => (v.fan ? "송풍" : v.screen ? "정지" : undefined);
const primary = (v: Signal) => ["빨강", "초록", "파랑"].find((_, k) => v.rgb[k] && v.rgb.every((x, j) => j === k || !x));
const trial = (
  title: string,
  task: string,
  explain: string,
  marks: string[],
  observe: Trial["observe"],
  ordered = false,
): Trial => ({ title, task, explain, marks, observe, ordered });

export const fields: Record<FieldId, Trial> = {
  "08-access-control": trial(
    "야간 연구소 보안실",
    "등록 카드로 문을 열고 1초 뒤 낯선 카드를 대 보세요.",
    "출입증 번호가 일치하면 서보와 표시등이 함께 작동해요. 카드를 떼는 것만으로는 이 문이 닫히지 않아요.",
    ["열림·점등", "닫힘·소등"],
    (v) => (v.angle === 180 && v.leds[0] ? "열림·점등" : v.angle === 0 && v.leds[0] === 0 ? "닫힘·소등" : undefined),
    true,
  ),
  "09-oled-access": trial(
    "과학관 예약 입장실",
    "미등록 카드로 거절 안내를 본 뒤 카드를 떼세요. 대기 화면에서 등록 카드를 대고 열리면 떼세요.",
    "같은 리더기에서 인증 결과를 화면과 모터로 나눠 보내요. 입장 시간을 숫자로 알려 주면 방문객이 닫힐 때를 알 수 있어요.",
    ["거절", "입장", "자동 닫힘"],
    (v) =>
      v.screen?.includes("DENIED")
        ? "거절"
        : v.angle === 180 && v.screen?.includes("OPEN")
          ? "입장"
          : v.angle === 0 && v.screen?.includes("Tag")
            ? "자동 닫힘"
            : undefined,
    true,
  ),
  "31-safe-fan": trial(
    "키즈 카페 바람 놀이터",
    "가상 손을 멀리 두고 A로 켜세요. B로 바람을 키운 뒤 화면 속 손을 5cm로 옮겨요.",
    "예제는 거리를 정수로 바꿔 3~7cm일 때 모터를 멈춰요. 바람 리본은 모터 출력의 표현이에요. 실제 팬에 손을 대지 마세요.",
    ["송풍", "접근 정지"],
    (v, o, i) =>
      v.fan
        ? "송풍"
        : Object.values(i?.distance ?? {}).some((d) => d >= 3 && d < 8) || o.serial.at(-1)?.match(/^[3-7] 0$/)
          ? "접근 정지"
          : undefined,
    true,
  ),
  "32-smart-cane": trial(
    "도서관 앞 야간 보행로",
    "지팡이를 벽에서 30cm 안으로 끌고 주변을 어둡게 해 보세요.",
    "벽이 가까울수록 880Hz 경고음 사이가 짧아져요. 어두울 때는 별도의 LED가 깜빡여 주변에도 위치를 알려요.",
    ["거리 경보", "야간등"],
    (v) => (v.hz === 880 ? "거리 경보" : v.leds[0] ? "야간등" : undefined),
  ),
  "33-room-climate": trial(
    "실내 체육관 공기 관리실",
    "시원한 날과 후텁지근한 날을 번갈아 만들고 DI와 팬을 비교해요.",
    "같은 온도라도 습도가 높으면 불쾌지수 DI가 달라져요. 예제는 DI 75 이상에서 환풍기를 켜요.",
    ["정지", "송풍"],
    fan,
  ),
  "34-street-lamp": trial(
    "강변 야간 산책길",
    "한낮과 한밤의 가로등 출력을 비교해요.",
    "조도 센서의 아날로그 값을 네 단계로 나눠 어두울수록 LED가 오래 켜지게 해요. 밝은 낮에는 전력을 아낄 수 있어요.",
    ["낮", "밤"],
    (v) => (v.leds[0] === 0 ? "낮" : (v.leds[0] ?? 0) > 0.9 ? "밤" : undefined),
  ),
  "35-random-hammer": trial(
    "과학 축제 확률 뽑기",
    "가상 손을 20cm 안에 놓고 도전 버튼을 눌러 망치가 멈춘 각도를 읽어요.",
    "접근과 누름이 모두 있어야 추첨해요. 세 수 중 하나만 당첨이라 90°로, 나머지는 50°로 움직여요. 세 번마다 꼭 한 번 당첨되지는 않아요.",
    ["추첨"],
    (v) => (v.angle === 90 || v.angle === 50 ? "추첨" : undefined),
  ),
  "36-memory-game": trial(
    "기억 훈련 아케이드",
    "시작을 누르고 불빛이 꺼지면 A·B·C 순서를 그대로 입력해요.",
    "터치 패드가 손가락에 따른 전기적 변화를 감지해요. 입력을 순서대로 저장해 문제와 비교하면 기억력 훈련기를 만들 수 있어요.",
    ["한 판 정답"],
    (v) => (v.screen?.includes("OK") ? "한 판 정답" : undefined),
  ),
  "37-mood-light": trial(
    "별빛 캠핑 조명",
    "폰에서 세 원색을 바꾸고 텐트에 비치는 빛을 비교해요.",
    "폰의 색상 요청을 보드가 읽어 RGB 세 채널을 따로 조절해요. 텐트 안에서도 캠핑등을 바꿀 수 있어요.",
    ["빨강", "초록", "파랑"],
    primary,
  ),
  "39-sensor-board": trial(
    "도서관 열람실 상황판",
    "1쪽에서 밝기와 소리를 보고 2쪽으로 넘겨 사람 감지를 확인해요.",
    "작은 화면을 여러 쪽으로 나누면 한 장치에서 조도와 소음, 온습도와 움직임을 번갈아 살필 수 있어요.",
    ["환경", "사람 감지"],
    (v) => (v.screen?.includes("L:") ? "환경" : v.screen?.includes("PIR: 1") ? "사람 감지" : undefined),
  ),
  "40-crosswalk": trial(
    "어린이 공원 건널목",
    "파란 옷을 입은 사람을 센서 10cm 안으로 옮기세요. 모자를 쓴 사람이 건넌 뒤 다시 멀리 보내세요.",
    "가까워지면 초록불과 부저가 통행을 알리고 서보가 차단기를 들어요. 신호와 차단기가 함께 움직이는 모형이에요.",
    ["통행", "대기"],
    (v) => (v.angle === 90 && v.rgb[1] ? "통행" : v.angle === 0 && v.rgb[0] ? "대기" : undefined),
    true,
  ),
  "41-bomb-game": trial(
    "우주 정거장 낙하물 훈련",
    "좌우 버튼으로 아래쪽 대원을 움직여 양쪽 끝 칸까지 가 보세요. 끝나면 실행을 다시 시작해요.",
    "버튼이 캐릭터의 열을 바꿔요. 낙하물과 대원의 행과 열이 모두 같으면 충돌이에요. 훈련용 화면도 이렇게 좌표를 비교해요.",
    ["왼쪽 끝", "오른쪽 끝"],
    (_, o) => (o.oled?.[4]?.startsWith("@") ? "왼쪽 끝" : o.oled?.[4]?.endsWith("@") ? "오른쪽 끝" : undefined),
  ),
  "42-runner-game": trial(
    "옥상 장애물 훈련장",
    "버튼으로 출발하고 벽돌 앞에서 다시 눌러 뛰어올랐다 착지해요.",
    "누르는 순간을 기억해 짧은 입력도 점프로 바꿔요. 손잡이로 화면 갱신 간격을 바꾸면 반응 훈련 난이도가 달라져요.",
    ["점프", "착지"],
    (_, o) =>
      o.oled?.[0]?.startsWith("SCORE")
        ? o.oled[4]?.includes("@")
          ? "착지"
          : o.oled.slice(2, 4).some((r) => r.includes("@"))
            ? "점프"
            : undefined
        : undefined,
    true,
  ),
  "43-chick": trial(
    "병아리 돌봄 일지",
    "시작을 누르고 더운 집과 쾌적한 집에서 병아리가 사람을 만났을 때를 비교해요.",
    "예제 속 병아리는 20~28°C와 습도 40~70%를 모두 만족해야 사람 감지에 웃어요. 여러 조건을 조합한 가상 반려동물이에요.",
    ["불편", "웃음"],
    (v) => (v.screen?.includes("BAD") ? "불편" : v.screen?.includes("SMILE") ? "웃음" : undefined),
  ),
  "44-smart-plant": trial(
    "옥상 텃밭 물 관리소",
    "마른 흙에서 빈 물통을 먼저 시험한 뒤 물을 채우고 급수를 관찰해요.",
    "수위 값이 500 미만이면 급수를 막아요. 물이 충분하고 흙 값이 1500 미만이면 릴레이를 1초 켜요. 물통과 흙의 변화는 모의 실험이에요.",
    ["물 부족", "펌프 작동"],
    (v) => (v.pump ? "펌프 작동" : v.screen?.includes("NO WATER") ? "물 부족" : undefined),
    true,
  ),
  "45-secret-safe": trial(
    "박물관 유물 보관실",
    "등록 카드로 인증한 뒤 1·3·2를 눌러 잠금쇠를 열어요.",
    "카드와 비밀번호를 차례로 확인해요. 번호가 세 번 틀리면 예제는 10초 동안 입력을 막아요.",
    ["카드 확인", "개방"],
    (v) => (v.angle === 90 ? "개방" : v.screen?.includes("CODE") ? "카드 확인" : undefined),
    true,
  ),
  "46-parking-spots": trial(
    "여객선 터미널 주차장",
    "빨간 차를 벽 가까이 옮기고 파란 차도 주차해 빈자리 수를 바꿔요.",
    "첫 칸은 초음파 거리 10cm 미만, 둘째 칸은 장애물 감지로 주차 여부를 판단해요. 두 칸이 다 차면 입구 등이 빨개져요.",
    ["2칸", "1칸", "만차"],
    (v) =>
      v.digits?.trim() === "0" && v.rgb[0]
        ? "만차"
        : v.digits?.trim() === "1"
          ? "1칸"
          : v.digits?.trim() === "2"
            ? "2칸"
            : undefined,
  ),
  "47-reaction-timer": trial(
    "스프린트 출발 연습장",
    "불이 켜진 다음 같은 번호를 눌러 첫 기록을 세워요. 다섯 번 하면 평균과 최고 기록이 나와요.",
    "불을 켠 시각과 누른 시각의 차이가 반응 시간이에요. 출발 신호를 예측해 먼저 누르면 기록에 넣지 않아요.",
    ["유효 기록"],
    (v) => (/^\d+$/.test(v.digits?.trim() ?? "") ? "유효 기록" : undefined),
  ),
  "48-rhythm-game": trial(
    "야외 박자 연습 무대",
    "PRESS 번호를 보고 불빛이 맨 아래 도착할 때 해당 번호를 한 번 눌러요.",
    "번호와 타이밍을 함께 검사해요. 맞으면 소리가 나고 다음 화면에서 점수가 올라요. 전자 악기 연습에도 쓰는 방식이에요.",
    ["박자 성공"],
    (v) => (/SCORE [1-9]/.test(v.screen ?? "") ? "박자 성공" : undefined),
  ),
  "50-climate-keeper": trial(
    "햇살 교실 온도 기록실",
    "27°C와 29°C를 각각 2초 이상 유지하고 최고 온도와 팬을 비교해요.",
    "2초마다 최근 열 번의 측정값을 기록해요. 팬은 기록의 최고값이 아니라 현재 온도가 28°C 이상일 때 돌아요.",
    ["정지", "송풍"],
    fan,
  ),
  "51-color-card-light": trial(
    "사진관 컬러 배경지",
    "색 카드를 하나씩 카메라 앞에 놓고 배경 조명을 바꿔요.",
    "카메라가 알아본 색 이름을 보드가 받아 RGB 출력을 바꿔요. 카드를 치우면 조명도 꺼져요.",
    ["빨강", "초록", "파랑"],
    primary,
  ),
  "52-arm-signal": trial(
    "공항 지상 유도 훈련장",
    "오른손, 왼손, 양손을 머리 위로 들어 세 가지 신호를 만들어요.",
    "손과 머리의 높이를 비교해요. 두 손 조건을 먼저 검사해야 양손을 들었을 때 노란불이 켜져요. 신호색은 수업용 약속이고, 신호를 따라 움직이는 비행기는 가상 연출이에요.",
    ["오른손", "왼손", "양손"],
    (_, o) => (o.pins[13] ? "오른손" : o.pins[14] ? "양손" : o.pins[16] ? "왼손" : undefined),
  ),
  "53-air-instrument": trial(
    "과학관 공중 오르간",
    "손을 아래로 내렸다가 낮은 음과 높은 음을 각각 연주해요.",
    "더 높은 손의 높이를 여덟 구간으로 나눠 부저 주파수를 정해요. 높이가 20 미만이면 소리가 멈추는 비접촉 악기예요.",
    ["낮은 음", "높은 음"],
    (v) => (v.hz >= 392 ? "높은 음" : v.hz ? "낮은 음" : undefined),
  ),
  "54-hand-vote": trial(
    "어린이 의회 표결장",
    "오른손을 든 채 숫자를 보고 내린 다음 왼손으로 반대 표를 던져요.",
    "손이 올라가는 순간에만 한 표를 더해요. 손을 계속 들어도 중복 집계되지 않아요. 왼쪽 숫자가 찬성, 오른쪽이 반대예요.",
    ["양쪽 득표"],
    (v) => (v.digits?.split(":").length === 2 && v.digits.split(":").every((n) => Number(n) > 0) ? "양쪽 득표" : undefined),
  ),
  "55-mirror-arm": trial(
    "원격 작업 로봇 부두",
    "손을 낮게, 높게 옮기고 조금만 움직였을 때 로봇이 따라오는지 살펴봐요.",
    "손 높이를 0~180°로 바꿔요. 마지막 명령과 15° 이상 차이 날 때만 서보에 보내 작은 떨림을 줄여요.",
    ["아래", "위"],
    (v) => (v.angle === undefined ? undefined : v.angle >= 135 ? "위" : v.angle <= 45 ? "아래" : undefined),
  ),
  "56-sorting-gate": trial(
    "재활용 선별 컨베이어",
    "캔과 종이, 플라스틱을 하나씩 보여 주고 어느 쪽으로 길이 열리는지 봐요.",
    "분류한 물건 이름을 서보 각도와 표시등 색으로 바꿔요. 종이와 대기는 모두 90°라 파란불까지 살펴야 해요.",
    ["캔", "종이", "플라스틱"],
    (v) =>
      v.angle === 0 && v.rgb[0]
        ? "캔"
        : v.angle === 90 && v.rgb[2]
          ? "종이"
          : v.angle === 180 && v.rgb[1]
            ? "플라스틱"
            : undefined,
  ),
  "57-comfort-ai": trial(
    "도서관 자동 환경 관리실",
    "밝고 더운 날과 어둡고 시원한 날을 번갈아 만들고 팬과 조명을 비교해요.",
    "학습 예시와 온도·습도·밝기를 비교해 이름을 붙여요. 덥다면 팬을 돌리고 어두우면 흰 조명을 켜요.",
    ["냉방", "조명"],
    (v) => (v.fan ? "냉방" : v.rgb.every(Boolean) ? "조명" : undefined),
  ),
  "58-clap-whistle": trial(
    "응원단 소리 점수판",
    "박수로 점수를 올리고 휘파람으로 점수판을 비워요.",
    "인식한 소리 이름이 바뀔 때만 반응해요. 박수는 LED를 하나씩 더 켜고 휘파람은 점수를 지우며 다른 높이의 음을 내요.",
    ["박수", "초기화"],
    (v) => (v.leds.some(Boolean) ? "박수" : v.hz === 1047 ? "초기화" : undefined),
    true,
  ),
  "61-parcel-box": trial(
    "아파트 무인 택배실",
    "상자를 눌러 폰에 도착이 뜨면 열기 요청을 보내고 다시 잠길 때까지 기다려요.",
    "장애물 센서는 상자를 감지하고 폰은 상태를 주기적으로 읽어요. 열기 요청을 받으면 서보가 3초 동안 잠금쇠를 풀어요.",
    ["도착", "열림", "재잠금"],
    (v) =>
      v.angle === 90
        ? "열림"
        : v.angle === 0 && v.web === "OPEN"
          ? "재잠금"
          : v.web?.includes("도착") || v.rgb[2]
            ? "도착"
            : v.angle === 0
              ? "재잠금"
              : undefined,
    true,
  ),
};
export function isField(id: string): id is FieldId {
  return Object.hasOwn(fields, id);
}
export function fieldMission(id: FieldId, devices: readonly Device[]): Mission {
  const t = fields[id];
  return {
    id,
    title: t.title,
    goal: t.task,
    success: t.marks.join(t.ordered ? " → " : " · "),
    hints: [t.explain, "완성 예시에서 출력이 바뀔 때까지 각 조건을 유지해 보세요."],
    explain: t.explain,
    check(o, memo) {
      const seen = (memo.seen ??= new Set<string>()) as Set<string>;
      if (o.running && o.outputs) {
        const mark = t.observe(response(devices, o.outputs), o.outputs, o.inputs);
        if (mark && (!t.ordered || t.marks[seen.size] === mark)) seen.add(mark);
      }
      return {
        progress: seen.size / t.marks.length,
        done: seen.size === t.marks.length,
        now: t.marks.map((m) => (seen.has(m) ? "✓ " : "○ ") + m).join("  "),
      };
    },
  };
}
