/*
 * 피지컬 AI 「AI 눈」의 몸 인식 (lib-v1.15.0). MediaPipe Pose Landmarker lite(Apache-2.0)가 웹캠 영상에서 몸의 점 33개를 찾고,
 * 여기서는 머리(코 0) · 왼손(왼 손목 15) · 오른손(오른 손목 16) 셋만 쓴다. 손 · 머리 높이를 0(화면 아래)~100(화면 위) 숫자로 바꿔
 * 보드에 보낸다. 왼쪽 · 오른쪽은 사람 몸 기준(거울처럼 보이는 화면에서도 내 왼손이 「왼손」).
 *
 * 모델 · wasm 주소: 호스트가 setMediapipePath 로 폴더를 주면 그 아래 wasm/ · pose_landmarker_lite.task (허브는 /maker-day/mediapipe/).
 * 주지 않으면 공식 저장소(jsDelivr 의 같은 판 wasm, Google 모델 저장소)에서 받는다 — 체험판.
 * 높이 계산은 순수 함수(React · DOM 없음)라 시험에서 바로 부른다.
 */

/** @mediapipe/tasks-vision 판 (package.json 과 같아야 wasm 이 맞는다) */
export const MEDIAPIPE_VERSION = "1.2.3";

let mediapipePath: string | null = null;

/** 호스트: wasm/ 폴더와 pose_landmarker_lite.task 가 있는 주소 (끝 / 는 없어도 붙인다). null 이면 공식 저장소 */
export function setMediapipePath(path: string | null | undefined): void {
  mediapipePath = path ? (path.endsWith("/") ? path : `${path}/`) : null;
}

export function mediapipeAssets(): { wasm: string; model: string } {
  if (mediapipePath) return { wasm: `${mediapipePath}wasm`, model: `${mediapipePath}pose_landmarker_lite.task` };
  return {
    wasm: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`,
    model: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
  };
}

/** 화면 비율 좌표(0~1, 위가 0) + 보이는지 */
export type BodyPoint = { x: number; y: number; visible: boolean };
export type BodyPoints = { head: BodyPoint; left: BodyPoint; right: BodyPoint };

/** 머리 · 왼손 · 오른손 높이 (0 화면 아래 ~ 100 화면 위). 안 보이면 0 */
export type BodyHeights = { head: number; left: number; right: number };

const VISIBLE = 0.5;

/** 점 하나의 높이 (0~100, 안 보이면 0) */
export function heightOf(p: BodyPoint): number {
  if (!p.visible) return 0;
  return Math.max(0, Math.min(100, Math.round((1 - p.y) * 100)));
}

export function heightsOf(points: BodyPoints | null): BodyHeights {
  if (!points) return { head: 0, left: 0, right: 0 };
  return { head: heightOf(points.head), left: heightOf(points.left), right: heightOf(points.right) };
}

/** 더 높이 든 손의 높이 (허공 악기). 두 손 다 안 보이면 0 */
export const handHeight = (h: BodyHeights) => Math.max(h.left, h.right);

/** MediaPipe 랜드마크 배열 → 머리 · 왼손 · 오른손 */
export function pickPoints(landmarks: ReadonlyArray<{ x: number; y: number; visibility?: number }> | undefined): BodyPoints | null {
  if (!landmarks || landmarks.length < 17) return null;
  const at = (i: number): BodyPoint => {
    const p = landmarks[i];
    return { x: p.x, y: p.y, visible: (p.visibility ?? 1) >= VISIBLE && p.y >= 0 && p.y <= 1 };
  };
  return { head: at(0), left: at(15), right: at(16) };
}

/** 값이 이만큼 바뀌어야 다시 보낸다 (손이 조금 떨릴 때마다 보드를 부르지 않게) */
export const SEND_STEP = 3;

/** 지난번 보낸 값과 견주어 보낼지 (하나라도 step 이상 바뀌면) */
export function changedEnough(prev: readonly number[] | null, next: readonly number[], step = SEND_STEP): boolean {
  if (!prev || prev.length !== next.length) return true;
  return next.some((v, i) => Math.abs(v - prev[i]) >= step);
}

export interface PoseDetector {
  detect(video: HTMLVideoElement, timestampMs: number): BodyPoints | null;
  close(): void;
}

/** MediaPipe 몸 인식기를 연다 (처음 한 번 wasm · 모델을 받는다). GPU 로 안 뜨면 CPU 로 */
export async function openPoseDetector(): Promise<PoseDetector> {
  const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
  const { wasm, model } = mediapipeAssets();
  const vision = await FilesetResolver.forVisionTasks(wasm);
  const create = (delegate: "GPU" | "CPU") =>
    PoseLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: model, delegate },
      runningMode: "VIDEO",
      numPoses: 1,
    });
  const landmarker = await create("GPU").catch(() => create("CPU"));
  return {
    detect(video, ts) {
      return pickPoints(landmarker.detectForVideo(video, ts).landmarks[0]);
    },
    close: () => landmarker.close(),
  };
}
