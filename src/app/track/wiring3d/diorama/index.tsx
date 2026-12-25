import { useMemo, type ReactNode } from "react";
import { Part } from "../kit";
import type { Layout } from "../layout";
import { useViewer } from "../store";
import { Entrance, ENTRANCE_ROOM } from "./entrance";
import { ALARM_ROOM, AlarmRoom, BOARD_ROOM, CHICK_ROOM, ChickPen, CLIMATE_ROOM, ClimateRoom, CONSOLE_ROOM, DeskFan, FAN_ROOM, GameConsole, HAMMER_ROOM, HammerGame, MOOD_ROOM, MoodLamp, SensorBoard } from "./rooms";
import { CANE_ROOM, SmartCane } from "./cane";
import { PLANT_ROOM, SmartPlant } from "./garden";
import { SAFE_ROOM, SecretSafe } from "./safe";
import { PARKING_ROOM, ParkingLot } from "./parking";
import { CROSSWALK_ROOM, Crosswalk, LAMP_ROOM, StreetLamp } from "./street";
import { AI_DESK_ROOM, AiDesk } from "./aidesk";
import { AirStage, ArmSignal, SIGNAL_ROOM, STAGE_ROOM } from "./bodylab";
import { REACTION_ROOM, ReactionBoard } from "./reaction";
import { AutoBlind, BLIND_ROOM } from "./blind";
import { ClimateKeeper, KEEPER_ROOM } from "./climate2";
import { PARCEL_ROOM, ParcelBox } from "./parcel";
import { MIRROR_ROOM, MirrorRoom, SORTER_ROOM, SorterRoom, VOTE_ROOM, VoteRoom } from "./aiwork";
import { CLAP_ROOM, ClapStage, COMFORT_ROOM, ComfortRoom } from "./numberlab";
import { RHYTHM_ROOM, RhythmArcade } from "./rhythm";
import { ProjectSite, projectFrameFor, projectRoomFor } from "./project";

/*
 * 현장 모형 (융합 · 피지컬 AI 트랙): 회로 옆에 「실제로 설치하면 이런 모습」을 작게 줄여 놓는다.
 * 회로와 같은 신호로 움직인다 — 서보가 돌면 문 · 차단기가, LED 가 켜지면 가로등 · 경고등이, RGB 가 바뀌면 무드등이.
 * 챕터 번호마다 하나. 자리 크기(room)는 레이아웃이 회로 오른쪽에 비워 둔다.
 */

type Spec = { room: { w: number; d: number }; name: string; text: string; view: (L: Layout) => ReactNode };

const SPECS: Record<string, Spec> = {
  "08": { room: ENTRANCE_ROOM, name: "현장 모형 · 출입문", text: "실제로 설치하면 이런 모습이에요. 등록된 카드를 리더기에 대면 서보 모터가 문을 열고, 문 위 초록 등(26번 LED)이 켜져요.", view: () => <Entrance mode="card" /> },
  "09": { room: ENTRANCE_ROOM, name: "현장 모형 · 출입문", text: "실제로 설치하면 이런 모습이에요. 카드를 대면 벽의 안내 화면(OLED)에 결과가 나오고, 등록된 카드면 서보 모터가 문을 열어요.", view: () => <Entrance mode="oled" /> },
  "10": { room: ENTRANCE_ROOM, name: "현장 모형 · 자동문", text: "실제로 설치하면 이런 모습이에요. 문 위의 초음파 센서가 사람과의 거리를 재고, 가까이 오면 서보 모터가 문을 열었다가 닫아요.", view: () => <Entrance mode="auto" /> },
  "31": { room: FAN_ROOM, name: "현장 모형 · 안전 선풍기", text: "책상 위 선풍기예요. A 버튼으로 켜고 B 버튼으로 세기를 바꾸고, 손이 날개 가까이 오면(초음파) 멈춰요.", view: () => <DeskFan /> },
  "32": { room: CANE_ROOM, name: "현장 모형 · 스마트 지팡이", text: "흰 지팡이 아래쪽에 단 초음파 센서가 앞의 벽까지 거리를 재요. 실행하고 지팡이를 벽 쪽으로 끌어 보세요. 30cm 안에 들어가면 손잡이의 부저가 삐 울리고, 가까울수록 빨라져요.", view: (L) => <SmartCane L={L} /> },
  "33": { room: CLIMATE_ROOM, name: "현장 모형 · 교실", text: "교실 벽에 단 온습도 알리미예요. 불쾌지수를 화면에 보이고 상태 등 색을 바꾸며, 덥고 습하면 선풍기를 돌려요.", view: () => <ClimateRoom /> },
  "34": { room: LAMP_ROOM, name: "현장 모형 · 가로등", text: "기둥의 빛 센서가 주변 밝기를 재고, 어두울수록 가로등을 밝게 켜요. 빛 조절판을 움직여 밤낮을 바꿔 보세요.", view: () => <StreetLamp /> },
  "35": { room: HAMMER_ROOM, name: "현장 모형 · 뿅망치 게임", text: "손을 대고 버튼을 누르면 3번에 1번 서보 모터가 망치를 내려쳐요(WIN). 빗나가면 옆으로 떨어져요.", view: () => <HammerGame /> },
  "36": { room: CONSOLE_ROOM, name: "현장 모형 · 기억력 게임기", text: "화면의 순서를 기억했다가 터치 패드 A · B · C 로 똑같이 누르는 게임기예요.", view: () => <GameConsole pads="touch" /> },
  "37": { room: MOOD_ROOM, name: "현장 모형 · 무드등", text: "침대 머리맡의 무드등이에요. 폰 앱이나 손잡이로 고른 색으로 RGB LED 가 빛나요.", view: () => <MoodLamp /> },
  "38": { room: ALARM_ROOM, name: "현장 모형 · 교실 재난 알리미", text: "불꽃 · 기울기 · 온도로 재난을 알아채면 부저가 울리고 경광등이 돌아요.", view: () => <AlarmRoom /> },
  "39": { room: BOARD_ROOM, name: "현장 모형 · 교실 상황판", text: "교실 게시판의 상황판이에요. 빛 · 소리 · 온습도 · 움직임을 화면에 보여 줘요.", view: () => <SensorBoard /> },
  "40": { room: CROSSWALK_ROOM, name: "현장 모형 · 횡단보도", text: "사람이 다가오면(초음파) 보행자 신호가 초록으로 바뀌고 차단기가 올라가며 삐 소리가 나요.", view: () => <Crosswalk /> },
  "41": { room: CONSOLE_ROOM, name: "현장 모형 · 폭탄 피하기 게임기", text: "A · B 버튼으로 떨어지는 폭탄을 피하는 게임기예요.", view: () => <GameConsole pads="bomb" /> },
  "42": { room: CONSOLE_ROOM, name: "현장 모형 · 달리기 게임기", text: "버튼을 눌러 점프하며 벽돌을 넘고, 손잡이로 빠르기를 바꾸는 게임기예요.", view: () => <GameConsole pads="runner" /> },
  "48": { room: RHYTHM_ROOM, name: "현장 모형 · 리듬 게임 오락기", text: "불빛 음표가 LED 길을 따라 떨어져요. OLED 에 뜬 번호의 버튼을, 음표가 맨 아래 칸에 닿는 순간 눌러 보세요. 맞히면 그 음이 울리고 콤보가 이어져요.", view: () => <RhythmArcade /> },
  "43": { room: CHICK_ROOM, name: "현장 모형 · 병아리 집", text: "병아리 집의 온습도가 알맞고 사람이 와서 놀아 주면 병아리가 웃으며 뛰어요.", view: () => <ChickPen /> },
  "51": { room: AI_DESK_ROOM, name: "현장 모형 · AI 눈 책상", text: "노트북 웹캠이 AI 의 눈이에요. 색깔 카드를 누르면 웹캠 앞으로 들어 올리고, AI 가 알아본 카드를 보드에 on_card 로 보내요. 실행 중이면 무드등이 그 색으로 켜져요.", view: () => <AiDesk /> },
  "52": { room: SIGNAL_ROOM, name: "현장 모형 · 팔 신호 건널목", text: "노트북 웹캠(AI 눈)이 사람의 머리와 두 손 높이를 재서 보드에 on_body 로 보내요. 실행을 누르고 사람의 팔을 눌러 들어 보세요. 오른손은 빨강, 왼손은 초록, 두 손은 노랑이에요.", view: () => <ArmSignal /> },
  "53": { room: STAGE_ROOM, name: "현장 모형 · 허공 악기 무대", text: "노트북 웹캠(AI 눈)이 손 높이를 재서 보드에 on_hand 로 보내요. 실행을 누르고 사람을 위아래로 끌어 보세요. 손이 높을수록 스피커에서 높은 음이 나요.", view: () => <AirStage /> },
  "50": { room: KEEPER_ROOM, name: "현장 모형 · 교실 쾌적 지킴이", text: "교실 벽의 OLED 에 온도 기록이 그래프로 그려지고, 28도가 넘으면 벽걸이 선풍기가 돌아요. 책상 위 폰에는 기록 막대가 보여요. 창문을 누르면 햇빛이 들어 교실이 더워져요.", view: () => <ClimateKeeper /> },
  "54": { room: VOTE_ROOM, name: "현장 모형 · 손 들기 투표 교실", text: "노트북 웹캠(AI 눈)이 머리와 두 손 높이를 재서 보드에 on_body 로 보내요. 실행을 누르고 사람의 팔을 눌러 들었다 내려 보세요. 오른손은 찬성, 왼손은 반대 — 든 채로는 한 표만 세요.", view: () => <VoteRoom /> },
  "55": { room: MIRROR_ROOM, name: "현장 모형 · 따라 하는 로봇 팔", text: "노트북 웹캠(AI 눈)이 손 높이를 재서 보드에 on_hand 로 보내요. 실행을 누르고 사람을 위아래로 끌어 보세요. 서보가 돌리는 로봇 팔이 손 높이를 따라 움직여요.", view: () => <MirrorRoom /> },
  "56": { room: SORTER_ROOM, name: "현장 모형 · 쓰레기 분류기", text: "노트북 웹캠(AI 눈)이 물건을 알아보고 보드에 on_card 로 보내요. 실행을 누르고 물건을 눌러 웹캠 아래에 놓아 보세요. 서보가 갈림길 판을 그 물건의 통 쪽으로 돌리고, 등이 그 색으로 빛나요.", view: () => <SorterRoom /> },
  "57": { room: COMFORT_ROOM, name: "현장 모형 · 쾌적한 교실", text: "노트북이 보드에서 온도 · 습도 · 빛 숫자를 받아, 가르친 AI 가 「쾌적 · 덥다 · 어둡다」 를 정해 on_label 로 보내요. 실행을 누르고 조절판으로 온도를 올리거나 빛을 줄여 보세요. 더우면 선풍기가 돌고, 어두우면 하얀 조명이 켜져요.", view: () => <ComfortRoom /> },
  "58": { room: CLAP_ROOM, name: "현장 모형 · 박수 점수판", text: "노트북 마이크(AI 의 귀)가 소리를 듣고 on_label 로 보내요. 실행을 누르고 손을 누르면 박수, 휘파람을 누르면 휘파람이에요. 박수마다 LED 막대가 한 칸씩 올라가요.", view: () => <ClapStage /> },
  "44": { room: PLANT_ROOM, name: "현장 모형 · 스마트 화분", text: "베란다 화분대예요. 흙에 꽂은 센서가 흙이 마른 걸 알아채면 릴레이가 붙고, 물통 안 펌프가 호스로 물을 줘요. 해를 누르고 있으면 흙이 마르고, 물통을 누르면 물을 비우거나 채워요.", view: () => <SmartPlant /> },
  "45": { room: SAFE_ROOM, name: "현장 모형 · 비밀 금고", text: "책상 위 작은 금고예요. 파란 등록 카드를 리더기로 끌어다 댄 뒤 버튼 1 · 3 · 2 를 차례로 누르면 서보 모터가 노란 잠금쇠를 세워 문이 열려요. 세 번 틀리면 금고 위 부저가 깜빡이며 10초 동안 잠겨요.", view: () => <SecretSafe /> },
  "47": { room: REACTION_ROOM, name: "현장 모형 · 반응속도 측정기", text: "상자에 담은 측정판이에요. 불이 켜지면 같은 번호 버튼을 눌러요. 먼저 누르면 반칙이고 부저가 울려요. 다섯 번 재면 평균과 가장 빠른 기록을 번갈아 보여 줘요. 실행을 누르고 불이 켜진 번호의 버튼을 눌러 보세요.", view: () => <ReactionBoard /> },
  "49": { room: BLIND_ROOM, name: "현장 모형 · 자동 블라인드", text: "창가에 단 자동 블라인드예요. 창틀 바깥의 빛 센서가 밝기를 재면 블라인드 통 끝의 서보가 블라인드를 닫거나(밝음) 반만 열거나(중간) 활짝 열어요(어두움). 도구 줄의 빛 밀대를 내리면(어두워지면) 반 열림 → 열림이 되고, 빛 센서를 눌러 손으로 가려도 열려요. 버튼을 누르면 수동 모드가 되어 손잡이를 돌린 만큼 움직여요.", view: () => <AutoBlind /> },
  "46": { room: PARKING_ROOM, name: "현장 모형 · 두 칸 주차장", text: "두 칸짜리 장난감 주차장이에요. 빨간 차를 1번 칸 벽(초음파 센서) 쪽으로 끌고, 파란 차를 눌러 2번 칸(장애물 감지 센서)에 넣어 보세요. 입구 안내판에 빈자리 수가 뜨고, 빈자리가 있으면 초록 · 꽉 차면 빨강이 켜져요.", view: () => <ParkingLot /> },
  "61": { room: PARCEL_ROOM, name: "현장 모형 · 택배함 알리미", text: "현관 앞 택배함이에요. 택배 상자를 누르면 택배함에 들어가 안쪽 벽의 장애물 감지 센서가 알아채요. 실행하고 폰 화면을 보면 2초 안에 「택배 도착」으로 바뀌고 앞면 등이 파랑이 돼요. 폰의 open=yes 를 누르면 잠금쇠가 풀려 뚜껑이 들렸다가 3초 뒤 다시 잠겨요.", view: () => <ParcelBox /> },
};

const num = (chapterId: string | null | undefined) => (chapterId ? /^(\d+)-/.exec(chapterId)?.[1] : undefined);

/** 레이아웃이 비워 둘 현장 모형 자리 (없으면 undefined) */
/** 자율 프로젝트("mix-…"): 고른 부품으로 짠 현장 모형 */
function projectSpec(chapterId: string | null | undefined): Spec | undefined {
  const room = projectRoomFor(chapterId);
  if (!room || !chapterId) return undefined;
  return { room, name: "프로젝트 모형", text: "알아채는 부품을 직접 만져 보세요. 「완성 예시 실행」 을 누르면 움직이는 부품이 따라 움직여요.", view: () => <ProjectSite chapterId={chapterId} /> };
}

export function dioramaRoom(chapterId: string | null | undefined): { w: number; d: number } | undefined {
  const n = num(chapterId);
  return n ? SPECS[n]?.room : projectRoomFor(chapterId);
}

/** 자율 프로젝트의 현장 보기를 화면에 담는 틀 (높이 · 바라볼 높이). 다른 챕터는 없음 — 진짜 장소처럼 보이는 빛도 이 틀이 있을 때만 쓴다 */
export const siteFrame = projectFrameFor;

/** 초음파 센서 앞에서 끄는 물체 */
export type SonarTarget = "car" | "person" | "hand" | "wall" | "none";
export function sonarTargetFor(chapterId: string | null | undefined): SonarTarget {
  switch (num(chapterId)) {
    case "10": case "40": return "person";
    case "31": case "35": return "hand";
    case "32": return "wall";
    default: return "car";
  }
}

export function Diorama({ L }: { L: Layout }) {
  const chapterId = useViewer((s) => s.chapterId);
  const step = useViewer((s) => s.step);
  const n = num(chapterId);
  const project = useMemo(() => (n ? undefined : projectSpec(chapterId)), [n, chapterId]);
  const spec = n ? SPECS[n] : project;
  if (!spec || !L.diorama || step !== null) return null;
  const { at } = L.diorama;
  return (
    <group position={[at.x, at.y, at.z]}>
      <Part id="diorama" label={spec.name} text={spec.text} lift={false}>
        {spec.view(L)}
      </Part>
    </group>
  );
}
