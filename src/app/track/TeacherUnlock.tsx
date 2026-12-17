import { useRef, useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/** 선생님이 잠긴 「다음」을 여는 비밀번호 (학생 화면에서 「다음」을 빠르게 5번 누르면 묻는다) */
export const TEACHER_UNLOCK_CODE = "6181";
/** 몇 번 눌러야 묻는지 */
export const TEACHER_UNLOCK_CLICKS = 5;
/** 이 시간 안에 이어서 눌러야 센다 (ms) */
const CLICK_WINDOW = 3000;

/**
 * 잠긴 「다음」 단추. 학생에게는 눌러도 아무 일이 없는 흐린 단추로 보이고,
 * 선생님이 3초 안에 5번 누르면 비밀번호 칸이 뜬다. 맞으면 onUnlock (이 단계를 끝낸 것으로 하고 다음을 연다).
 */
export function LockedNextButton({ onUnlock }: { onUnlock: () => void }) {
  const clicks = useRef<number[]>([]);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [wrong, setWrong] = useState(false);

  const onClick = () => {
    const now = Date.now();
    clicks.current = [...clicks.current.filter((t) => now - t < CLICK_WINDOW), now];
    if (clicks.current.length >= TEACHER_UNLOCK_CLICKS) {
      clicks.current = [];
      setCode("");
      setWrong(false);
      setOpen(true);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (code.trim() !== TEACHER_UNLOCK_CODE) {
      setWrong(true);
      return;
    }
    setOpen(false);
    onUnlock();
  };

  return (
    <>
      <Button
        variant="outline"
        aria-disabled="true"
        title="이 단계를 마치면 열려요"
        className="cursor-not-allowed opacity-50 hover:bg-background"
        onClick={onClick}
        data-testid="next-locked"
      >
        다음<ArrowRight className="size-4" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <form onSubmit={onSubmit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>선생님 확인</DialogTitle>
              <DialogDescription>비밀번호를 넣으면 이 단계를 끝낸 것으로 하고 다음 단계를 열어요.</DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                autoFocus
                aria-label="선생님 비밀번호"
                value={code}
                onChange={(e) => { setCode(e.target.value); setWrong(false); }}
                aria-invalid={wrong || undefined}
                data-testid="teacher-unlock-code"
              />
              {wrong && <p className="text-sm text-destructive" role="alert">비밀번호가 달라요</p>}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>닫기</Button>
              <Button type="submit" disabled={!code.trim()}>다음 단계 열기</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
