import { useCallback } from "react";
import { useNavigate, useParams } from "react-router";
import { WorldShell } from "./WorldShell";

/** 개발 · 시험용 주소 `#/world/<챕터 id>`: 그 챕터의 체험 월드만 바로 연다 (수업 화면 없이) */
export function WorldDemoPage() {
  const { chapter = "" } = useParams();
  const navigate = useNavigate();
  const exit = useCallback(() => navigate(`/track/${chapter}`), [navigate, chapter]);
  return <WorldShell chapterId={chapter} onExit={exit} />;
}
