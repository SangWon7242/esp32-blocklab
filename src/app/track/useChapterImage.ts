import { useEffect, useState } from "react";
import { jumperNotice } from "@/track/board";
import { chapterImage, loadChapterImage } from "@/track/images";

/**
 * 챕터 그림 원문. 이미 받아 둔 그림이면 바로, 아니면 받은 뒤 다시 그린다(그 사이에는 undefined).
 * 그림 원문은 그림마다 따로 떼어 묶여 있다(@/track/images).
 */
export function useChapterImage(chapterId: string, ref: string | undefined): string | undefined {
  const cached = chapterImage(chapterId, ref);
  const key = `${chapterId}\n${ref ?? ""}`;
  const [got, setGot] = useState<{ key: string; svg: string | undefined } | null>(null);
  useEffect(() => {
    if (cached !== undefined || !ref) return;
    let alive = true;
    loadChapterImage(chapterId, ref).then(
      (svg) => alive && setGot({ key, svg }),
      () => alive && setGot({ key, svg: undefined }),
    );
    return () => {
      alive = false;
    };
  }, [chapterId, ref, key, cached]);
  return cached ?? (got?.key === key ? got.svg : undefined);
}

/** 그 그림(보드판까지 정해진 이름)을 볼 때의 점퍼 안내 (확장 보드 그림이 점퍼 5V 일 때만). 그림 원문을 받은 뒤 정해진다 */
export function useJumperNotice(chapterId: string, shown: string | undefined): string | undefined {
  const svg = useChapterImage(chapterId, shown);
  return jumperNotice(shown, () => svg);
}
