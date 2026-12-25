import { lazy, Suspense, type ReactNode } from "react";
import type { CoachEditorViewProps } from "@/app/coach/types";
import { cn } from "@/lib/utils";
import type { TrackId } from "@/track/schema";
import type { AssemblyStageProps } from "@/app/track/wiring3d/AssemblyStage";
import type { AiCardEditorProps } from "@/app/aicard/AiCardEditor";

/*
 * 라이브러리 화면 (계획 13 인터페이스 계약). 화면 컴포넌트는 Blockly·CodeMirror 를 끌고 오므로 lazy 로 받아,
 * dist-lib/index.js 를 Node(허브 서버)에서 import 해 순수 API(judge·loadChapters…)만 써도 DOM 을 건드리지 않는다.
 * 호스트 쪽에서도 화면을 처음 열 때만 그 조각을 받는다.
 * 화면 뿌리(트랙·챕터·단계·자유 코딩)는 bg-background(기본 흰색)를 칠한다 (lib-v1.0.5) — `.blocklab` 루트가 display:contents 라
 * 칠하지 않으면 호스트 body 색(허브 #fffaf1 크림색)이 비친다. 호스트가 --host-background 를 주면 그 색.
 */

const TrackPage = lazy(() => import("@/app/track/TrackPage").then((m) => ({ default: m.TrackPage })));
const ChapterPage = lazy(() => import("@/app/track/ChapterPage").then((m) => ({ default: m.ChapterPage })));
const StepPage = lazy(() => import("@/app/track/StepPage").then((m) => ({ default: m.StepPage })));
const ProjectPickerPage = lazy(() => import("@/app/track/projects/ProjectPickerPage").then((m) => ({ default: m.ProjectPickerPage })));
const ProjectPhonePage = lazy(() => import("@/app/track/projects/ProjectPhoneView").then((m) => ({ default: m.ProjectPhoneView })));
const LabPage = lazy(() => import("@/app/lab/LabPage").then((m) => ({ default: m.LabPage })));
const CoachEditor = lazy(() => import("@/app/coach/CoachEditor").then((m) => ({ default: m.CoachEditor })));
const AiCardEditorImpl = lazy(() => import("@/app/aicard/AiCardEditor").then((m) => ({ default: m.AiCardEditor })));
const LiveEditorMirrorImpl = lazy(() => import("@/app/live/LiveEditorMirror").then((m) => ({ default: m.LiveEditorMirror })));
const AssemblyStageImpl = lazy(() => import("@/app/track/wiring3d/AssemblyStage").then((m) => ({ default: m.AssemblyStage })));

export type { CoachEditorViewProps, CoachProgram, CoachProposal, CoachRunEvent } from "@/app/coach/types";
export type { AssemblyStageProps } from "@/app/track/wiring3d/AssemblyStage";
export type { AiCardEditorProps } from "@/app/aicard/AiCardEditor";
export type { LiveEditorMirrorProps } from "@/app/live/LiveEditorMirror";
export type { AssemblyCue } from "@/app/track/wiring3d/assemblyCue";
export type { Scene3D } from "@/track/wiring3d";

export type TrackListViewProps = {
  /** 호스트가 주소(?track=)에서 읽은 탭. 없거나 모르는 값이면 마지막으로 본 탭(없으면 센서 트랙) */
  track?: string | null;
  /** 탭을 바꾸면 호스트가 주소에 남긴다. 없으면 화면 안에서만 바뀐다 */
  onTrackChange?(track: TrackId): void;
};
export type ChapterViewProps = { chapterId: string };
export type StepViewProps = { chapterId: string; stepId: string };
export type LabViewProps = {
  /** 블록 사전의 "편집기에서 열어 보기": 그 블록의 예시 프로그램을 싣는다 */
  exampleType?: string | null;
  /** 콘텐츠 코드 "<챕터 id>/<파일>" 로 시작한다 (편집기 단계의 "정답 코드 열기") */
  codeRef?: string | null;
  /** 예시를 실은 뒤 호스트가 주소에서 example 을 지울 수 있게 알린다 */
  onExampleLoaded?(): void;
  /**
   * 호스트가 불러온 작품 (lib-v1.0.3). 처음 열 때 한 번만 싣는다 — exampleType·codeRef 보다 먼저.
   * blocksJson 이 있으면 작업판 JSON 으로, 없으면 code 를 블록으로 바꿔 싣는다. title 은 「작품으로 저장」의 기본 제목.
   * code 를 블록으로 바꾸지 못하면(문법 오류) blocksJson 은 쓰지 않고 코드 모드로 열어 친 글을 그대로 둔다 (lib-v1.0.4).
   * 「작품으로 저장」은 코드 모드에서 code 가 블록과 맞지 않으면 blocksJson 을 null 로 넘긴다 (lib-v1.0.4)
   * 값이 바뀌어도 다시 싣지 않는다(학생 편집을 덮지 않게). 다른 작품을 열려면 LabView 의 key 를 바꾼다
   */
  initialProgram?: LabInitialProgram | null;
};

/** LabViewProps.initialProgram 의 꼴 */
export type LabInitialProgram = { code: string; blocksJson?: unknown; title?: string };

function Loading({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="p-8 text-muted-foreground">불러오는 중…</div>}>{children}</Suspense>;
}

/** 챕터 목록 (트랙 탭). track·onTrackChange 를 주면 탭을 호스트 주소와 맞출 수 있다 */
export function TrackListView(props: TrackListViewProps = {}) {
  return (
    <Loading>
      <TrackPage {...props} />
    </Loading>
  );
}

/** 챕터 화면 (표지·준비물·원리·단계 격자) */
export function ChapterView(props: ChapterViewProps) {
  return (
    <Loading>
      <ChapterPage {...props} />
    </Loading>
  );
}

/** 단계 화면 (안내·활동·판정) */
export function StepView(props: StepViewProps) {
  return (
    <Loading>
      <StepPage {...props} />
    </Loading>
  );
}

export type ProjectPickerViewProps = {
  /** 호스트가 주소(?parts=a,b)에서 읽은 부품. 없으면 마지막으로 고른 부품 */
  parts?: string | null;
  /** 고른 부품이 바뀌면 호스트가 주소에 남긴다 */
  onPartsChange?(parts: string): void;
};

/** 자율 프로젝트 (lib-v1.43.0): 부품을 2~3개 고르면 그 부품으로 만드는 프로젝트를 보여 준다. 프로젝트는 ChapterView · StepView 로 열린다 (id 는 mix-…) */
export function ProjectPickerView(props: ProjectPickerViewProps = {}) {
  return (
    <Loading>
      <ProjectPickerPage {...props} />
    </Loading>
  );
}

export type { ProjectPhoneViewProps } from "@/app/track/projects/ProjectPhoneView";

/**
 * 폰으로 조작하기의 폰 쪽 화면 (lib-v1.43.0). BlocklabProvider 없이 그린다 — 로그인하지 않은 폰이 여는 화면이다.
 * 호스트는 send 로 받은 것을 그 프로젝트를 띄운 화면(HostProps.phone 의 subscribe)으로 넘겨 주기만 한다.
 */
export function ProjectPhoneView(props: import("@/app/track/projects/ProjectPhoneView").ProjectPhoneViewProps) {
  return (
    <Suspense fallback={null}>
      <ProjectPhonePage {...props} />
    </Suspense>
  );
}

/** 자유 코딩 (Blockly 편집기 + 보드) */
export function LabView(props: LabViewProps = {}) {
  return (
    <Loading>
      <LabPage {...props} />
    </Loading>
  );
}

/**
 * 코치 편집기 (lib-v1.1.0, 계획 14). 자유 코딩과 같은 편집기·보드 연결에 작품 저장·예제 단추는 없고,
 * 프로그램 변경(1초 디바운스)·제안 차이 상자(적용/닫기)·실행 증거·줄 강조를 호스트와 주고받는다.
 * BlocklabProvider 안에서 쓰고(settings.fakeBoard 를 따른다), 부모가 높이를 준다(h-full 사슬).
 */
export function CoachEditorView(props: CoachEditorViewProps) {
  return (
    <Loading>
      <CoachEditor {...props} />
    </Loading>
  );
}

/**
 * 3D 조립 안내 무대 (lib-v1.6.0). 허브 행사 화면이 「보드 놓기 → 모듈 놓기 → 선 하나씩 → 다 보기」를 짧은 영상처럼 보여 준다.
 * 차례(step)·다시 보기(replayKey)는 호스트가 정하고, 움직임이 끝나면 onMotionEnd 를 부른다. 단추 · 설명 판은 없다.
 * three · R3F 를 끌고 오므로 lazy 조각이다 (import 때 DOM 을 건드리지 않는다). 부모가 높이를 준다 (무대가 꽉 채운다).
 */
export function AssemblyStage(props: AssemblyStageProps) {
  return (
    <Suspense fallback={<div className={cn("h-full w-full bg-[#f8f4ec]", props.className)} aria-busy="true" />}>
      <AssemblyStageImpl {...props} />
    </Suspense>
  );
}

/**
 * 행사용 AI 카드 코딩 편집기 (lib-v1.7.0). 메이커 데이 「색깔 카드 AI」의 코딩 단계: 아이가 블록으로 `def on_card(card): …` 를 만든다.
 * 노트북 AI 가 카드를 알아보면 호스트가 보드에서 on_card("red" | … | "none") 을 부른다. 생성 코드에는 RGB 준비·set_color 정의가 없다
 * (호스트가 연결 때 올린다). Blockly·CodeMirror 를 끌고 오므로 lazy 조각이다. BlocklabProvider 안에서 쓰고, 부모가 크기를 준다 (꽉 채운다).
 */
export function AiCardEditor(props: AiCardEditorProps) {
  return (
    <Suspense fallback={<div className={cn("flex h-full w-full items-center justify-center bg-background text-muted-foreground", props.className)} aria-busy="true">불러오는 중…</div>}>
      <AiCardEditorImpl {...props} />
    </Suspense>
  );
}

/** 실시간 함께 보기 (lib-v1.38.0): 선생님 화면에서 학생 편집기를 비춘다. BlocklabProvider 안에서 그린다 */
export function LiveEditorMirror(props: import("@/app/live/LiveEditorMirror").LiveEditorMirrorProps) {
  return (
    <Loading>
      <LiveEditorMirrorImpl {...props} />
    </Loading>
  );
}
