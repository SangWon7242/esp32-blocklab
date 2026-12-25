/*
 * ESP32 블록랩 라이브러리 입구 (계획 13 인터페이스 계약). `npm run build:lib` → dist-lib/index.js + style.css.
 * 호스트(dlab-learning-hub)는 BlocklabProvider 로 감싸고 *View 를 그린다. 순수 API(loadChapters·judge·codeToBlocks…)는
 * 서버(Node)에서도 import 만으로 쓸 수 있다 — 화면은 lazy 조각이어서 import 때 DOM 을 건드리지 않는다.
 * 다만 React 클라이언트 코드(Provider·SubmitCard)도 함께 내보내므로 Next 라우트 핸들러(react-server)는 "./core" 입구(@blocklab/core)를 쓴다 (lib-v1.0.2).
 */
import "../index.css";

/* 호스트 어댑터 */
export {
  BlocklabProvider,
  HostLink,
  MISSING_HOST_MESSAGE,
  useHost,
  useReadOnly,
  withQuery,
  type AiClient,
  type HostMode,
  type HostProps,
  type HostSlots,
  type HostUser,
  type NavigateOptions,
  type PhoneHost,
  type PhoneLink,
  type Navigator,
  type SettingsSource,
} from "@/host/HostContext";
/* Blockly media 주소 (기본 "/blocklab/media/"). Provider 밖에서 loadBlockTools·ProjectPreview 를 쓸 때 먼저 부른다 */
export { DEFAULT_BLOCKLY_MEDIA_PATH, blocklyMediaPath, setBlocklyMediaPath } from "@/host/mediaPath";

/* 화면 */
export { ChapterView, LabView, StepView, TrackListView, type ChapterViewProps, type LabInitialProgram, type LabViewProps, type StepViewProps, type TrackListViewProps } from "./views";
/* 자율 프로젝트 (lib-v1.43.0): 부품 고르는 화면 */
export { ProjectPickerView, type ProjectPickerViewProps } from "./views";
export { ProjectPhoneView, type ProjectPhoneViewProps } from "./views";
/* 코치 편집기 (lib-v1.1.0, 계획 14): 허브 코치 화면의 만들기 배치가 그린다 */
export { CoachEditorView, type CoachEditorViewProps, type CoachProgram, type CoachProposal, type CoachRunEvent } from "./views";
/* 3D 조립 안내 무대 (lib-v1.6.0): 허브 행사 화면(메이커 데이)이 보드 · 모듈 · 선을 차례대로 짧은 영상처럼 보여 준다 */
export { AssemblyStage, type AssemblyCue, type AssemblyStageProps, type Scene3D } from "./views";
/* 행사용 AI 카드 코딩 편집기 (lib-v1.7.0): 허브 행사 화면(메이커 데이 색깔 카드 AI)의 코딩 단계. 순수 도우미(aiCardStarterCode·AI_CARD_IDS·checkAiCardCode)는 core 에 */
export { AiCardEditor, type AiCardEditorProps } from "./views";
// 실시간 함께 보기 · 고치기 (lib-v1.38.0)
export { LiveEditorMirror, type LiveEditorMirrorProps } from "./views";
export type { LiveCommand, LiveEditorState, LiveHost, LiveMark, LiveSource, LiveTarget } from "@/host/live";
/* 제출·열람 화면 — Blockly·CodeMirror 를 바로 불러오지 않으므로 lazy 없이 내보낸다 (ProjectPreview 의 블록 그림은 useEffect 안 동적 import) */
export { ChapterReviewView } from "@/app/review/ChapterReviewView";
export { CodeView, ProjectPreview } from "@/app/review/ProjectPreview";
export { SubmitCard, SubmitCardView, canSubmitChapter, SUBMIT_TEXT, type SubmitStatus } from "@/app/track/SubmitCard";

/*
 * 수업 보드 고르기: ESP32 Plus 확장 보드(기본) | 기본 보드(DevKit 38핀) | 확장 보드(DevKit 38핀). 보는 사람 편의 설정이라 이 브라우저 localStorage
 * (esp32-blocklab:board)에만 둔다. 챕터·단계 화면이 스스로 BoardSelect 를 그리고 배선 그림·설명·준비물을 바꾼다 —
 * 호스트가 자기 화면(설정 등)에 같은 칸을 더 두고 싶을 때 쓴다. import 때 window 를 건드리지 않는다
 */
export { BoardSelect } from "@/app/board/BoardSelect";
export { BOARD_IDS, BOARD_LABELS, setBoardChoice, useBoardChoice, type BoardId } from "@/app/board/boardChoice";

/*
 * Blockly 가 필요한 도구 (canonicalLines·blocksToCode·renderBlockSvg). 순수 경로에 실으면 Node import 가 Blockly 를 끌고 오므로
 * 브라우저에서만 이 함수로 불러온다: `const { canonicalLines } = await loadBlockTools()`.
 */
export const loadBlockTools = (): Promise<typeof import("./blockTools")> => import("./blockTools");
export type BlockTools = typeof import("./blockTools");

/* 순수 API 전부 (콘텐츠·판정·진행·스냅숏·NOTE_* 문장·AI 프롬프트·LIB_VERSION). 서버는 "./core" 입구를 바로 쓴다 */
export * from "./core";
/* localStorage 를 쓰는 진행 저장소 (브라우저 전용이라 core 에는 없다) */
export { LocalProgressStore } from "@/track/progress";

/* 보드 연결(Web Serial raw REPL). 허브의 행사 화면(메이커 데이)이 블록랩 화면 없이 보드만 쓴다 (lib-v1.5.0) */
export {
  DEVICE_ERROR_MESSAGES,
  DeviceError,
  FakeDevice,
  WebSerialDevice,
  type Device,
  type DeviceErrorCode,
  type DeviceStatus,
  type RunResult,
} from "@/device";
