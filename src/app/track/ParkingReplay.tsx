import { useEffect, useId, useState } from "react";
import type { Experiment } from "@/track/experiments";
import { ParkingScene } from "./ParkingScene";

type Props = { task: Experiment; values: string[] };

const LAST_STEP = 2;
const STEP_MS = 1200;
const STEPS = [0, 1, 2];

function isCorrect(value: string | undefined, goal: number) {
  return value === String(goal);
}

const navButton =
  "min-h-11 rounded-xl border border-teal-200 bg-white px-3 text-sm font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-not-allowed disabled:opacity-40";

// 새로 실행해 결과가 바뀌면 key가 달라져 첫 오답부터 다시 보여준다.
export default function ParkingReplay({ task, values }: Props) {
  return <Replay key={JSON.stringify([task.cases, values])} task={task} values={values} />;
}

function Replay({ task, values }: Props) {
  const titleId = useId();
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      task.cases.findIndex(([, , goal], i) => !isCorrect(values[i], goal)),
    ),
  );
  const [step, setStep] = useState(LAST_STEP);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      const next = Math.min(step + 1, LAST_STEP);
      setStep(next);
      if (next === LAST_STEP) setPlaying(false);
    }, STEP_MS);
    return () => window.clearTimeout(timer);
  }, [playing, step]);

  const current = task.cases[index];
  if (!current) return null;

  const [name, args, goal] = current;
  const distances = args.slice(0, 3);
  const actual = values[index] ?? "";
  const correct = isCorrect(actual, goal);
  const finished = step === LAST_STEP;
  const secondEmpty = args[3] !== 0;
  const nearCount = distances.filter((cm) => cm < 10).length;
  const firstEmpty = nearCount < 2;

  const moveTo = (next: number) => {
    setPlaying(false);
    setStep(next);
  };
  const replay = () => {
    setStep(0);
    setPlaying(true);
  };

  return (
    <section
      aria-labelledby={titleId}
      className="w-full min-w-0 max-w-[560px] rounded-2xl border border-teal-200 bg-white p-3 text-slate-800 shadow-sm"
    >
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 id={titleId} className="text-base font-bold text-teal-900">
          주차장 다시 보기
        </h3>
        <button
          type="button"
          onClick={playing ? () => setPlaying(false) : replay}
          className="min-h-11 rounded-xl bg-teal-700 px-4 text-sm font-bold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          {playing ? "멈추기" : "다시 재생"}
        </button>
      </header>

      <select
        aria-label="실험 상황"
        value={index}
        onChange={(event) => {
          setIndex(Number(event.target.value));
          moveTo(LAST_STEP);
        }}
        className="mb-3 min-h-11 w-full min-w-0 rounded-xl border border-teal-200 bg-teal-50 px-3 text-base font-semibold text-teal-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
      >
        {task.cases.map(([label, , target], i) => (
          <option key={i} value={i}>
            {`${i + 1}. ${label} (${isCorrect(values[i], target) ? "맞음" : "다시 보기"})`}
          </option>
        ))}
      </select>

      <div
        role="group"
        aria-label={`${name} 주차장 3D 장면`}
        className="h-[180px] w-full overflow-hidden rounded-xl bg-teal-50"
      >
        <ParkingScene distances={distances} sensor={args[3]} actual={actual} step={step} />
      </div>

      <div role="group" aria-label="1번 자리 거리 측정값" className="mt-3 grid grid-cols-3 gap-2">
        {STEPS.map((i) => (
          <button
            key={i}
            type="button"
            onClick={() => moveTo(i)}
            aria-current={step === i ? "step" : undefined}
            className={`min-h-14 min-w-0 rounded-xl border px-1 py-2 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${step === i ? "border-teal-700 bg-teal-100 text-teal-950" : "border-teal-200 bg-white text-slate-700 hover:bg-teal-50"}`}
          >
            <span className="block text-xs">{i + 1}번째 측정</span>
            <span className="block break-words text-base font-bold tabular-nums">
              {i <= step ? `${distances[i]}cm` : "아직"}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <button type="button" disabled={step === 0} onClick={() => moveTo(step - 1)} className={navButton}>
          이전
        </button>
        <span className="text-sm tabular-nums text-slate-600">{step + 1} / 3 단계</span>
        <button type="button" disabled={finished} onClick={() => moveTo(step + 1)} className={navButton}>
          다음
        </button>
      </div>

      <div role="status" className="mt-3 rounded-xl bg-teal-50 p-3 text-sm leading-relaxed">
        {finished ? (
          <>
            <p className={`font-bold ${correct ? "text-teal-800" : "text-rose-700"}`}>
              {correct ? "✓ 빈자리 수를 맞혔어요!" : "✗ 빈자리 수가 달라요. 근거를 살펴봐요."}
            </p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li>
                1번은 10cm 미만이 세 번 중 {nearCount}번이라 <b>{firstEmpty ? "비어 있어요" : "차가 있어요"}</b>.
              </li>
              <li>
                2번은 센서값이 {args[3]}이므로 <b>{secondEmpty ? "비어 있어요" : "차가 있어요"}</b>.
              </li>
            </ul>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-center">
              <div className="min-w-0 rounded-lg bg-white p-2">
                <dt className="text-xs text-slate-600">내 결과</dt>
                <dd className={`break-all text-lg font-bold ${correct ? "text-teal-800" : "text-rose-700"}`}>
                  {actual.trim() || "값 없음"}
                </dd>
              </div>
              <div className="min-w-0 rounded-lg bg-white p-2">
                <dt className="text-xs text-slate-600">목표 빈자리 수</dt>
                <dd className="text-lg font-bold text-teal-800">{goal}</dd>
              </div>
            </dl>
          </>
        ) : (
          <p>
            {step + 1}번째 거리는 <b>{distances[step]}cm</b>예요. 세 번 모두 잰 뒤에 판정해요.
          </p>
        )}
      </div>
    </section>
  );
}
