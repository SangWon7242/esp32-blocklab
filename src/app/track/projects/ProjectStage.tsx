import { useState } from "react";
import { ProjectSim } from "./ProjectSim";
import { ProjectPinTable } from "./ProjectWiring";

/**
 * 자율 프로젝트의 작업대: 3D 시뮬레이션 (회로 — 내가 고른 모듈이 보드에 이어진 모습 · 현장 — 생활 속 모형).
 * 핀 연결표는 옆 「배선」 탭에 있다. 3D 를 그리지 못하는 기기에서는 작업대에 연결표를 보여 준다.
 */
export function ProjectStage({ chapterId }: { chapterId: string }) {
  const [supported, setSupported] = useState(true);
  return (
    <div className="lg:absolute lg:inset-0" data-testid="project-stage">
      {supported ? (
        <div className="absolute inset-0" data-testid="project-sim">
          <ProjectSim chapterId={chapterId} stage onUnsupported={() => setSupported(false)} />
        </div>
      ) : (
        <div className="p-4 lg:absolute lg:inset-0 lg:overflow-auto lg:p-8">
          <div className="mx-auto max-w-2xl rounded-xl border bg-white p-5 text-neutral-900 shadow-sm">
            <h2 className="text-md font-semibold">핀 연결표</h2>
            <ProjectPinTable chapterId={chapterId} className="mt-2" />
          </div>
        </div>
      )}
    </div>
  );
}
