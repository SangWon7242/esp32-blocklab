# 체험 월드 만드는 법

체험 월드는 수업의 장치(센서 · 모터 · LED)가 실제 생활 공간에서 움직이는 모습을 보여 주는 3D 무대다.
장면 하나는 파일 하나(`src/app/world/worlds/<이름>.tsx`)이고, `WorldDef` 를 `export default` 한다.
시리얼 통신 · 실행 모드 · 카메라 · HUD · 미션 판정은 틀이 맡는다 — 장면에서 다시 만들지 않는다.

## 1. 장면이 아는 것

| 파일 | 쓰는 것 |
| --- | --- |
| `src/app/world/api.ts` | `WorldDef` · `useTick` · `setInput` · `setFact` · `isReal` · `newRun` |
| `src/app/world/kit.tsx` | `PAL` 색 · `mat` · `useOwnMat` · `Box` · `Cyl` · `Ball` · `Ground` · `Slab` · `Tree` · `Bush` · `Cloud` · `Person` · `Car` · `LampPost` · `Glow` · `Label` · `At` · `ease` |
| `src/app/world/interact.tsx` | `Interactable` (올리면 안내 글 · 고리, 누르기 · 쥐기 · 끌기 · E 키, 실제 보드 잠금) · `useTouch` · `DragInfo` |
| `src/app/track/wiring3d/diorama/common.ts` | `simOut` · `deviceKind` · `servoAngle` · `pinLevel` · `rgbOf` · `buzzing` |
| `src/track/world/mission.ts` | `Mission` · `holdFor` · `countRises` · `num` · `flag` |
| `src/track/sim/engine.ts` | `Inputs` (가상 센서가 보는 바깥 세상) · `Outputs` (핀 · 서보 · 부저 · OLED) |

길이 단위는 **cm** 다 (사람 키 150, 문 높이 210, 자동차 길이 380). 축은 x 가로 · y 위 · z 보는 사람 쪽. 바닥은 y = 0.

## 2. 가장 중요한 규칙: 장면은 흉내 내지 않는다

장면은 **장치의 지금 상태만 읽어** 움직인다. 조건문을 장면에 다시 쓰지 않는다.

- 출력(문 · 불빛 · 부저)은 `simOut(s)` · `servoAngle(s, rest)` · `pinLevel(s, pin)` 으로 읽는다.
  학생 코드가 틀리면 틀린 대로 움직여야 한다 (거리 기준을 50cm 로 바꾸면 멀리서도 문이 열린다).
- 입력(사람이 다가온다 · 해가 진다)은 장면이 `setInput(s, (i) => { i.distance[part] = cm; })` 으로 **가상 센서에 알려 준다**.
- **실제 보드 모드** (`isReal(s)` 가 true) 에서는 `setInput` 이 아무것도 하지 않는다. 그때는 거꾸로
  `s.sim.inputs` 의 값(실물 센서가 잰 값)을 읽어 사람 · 해 · 불을 그 자리에 놓는다. 가상 센서를 바꾸는 물건(`Interactable`)에는 `virtual` 을 붙인다 — 그동안 잠기고 안내 글만 `realHint` 로 바뀐다.
- 실행하지 않을 때(`simOut(s)` 가 null)는 쉬는 모습으로 둔다.
- **멈춘 동안에는 장면의 사건도 선다.** `s.running` 이 false 면(멈춤 · 실제 보드의 값이 끊김) 미션에 닿는 것 — 불이 번지는 것 · 사람이 들어가는 것 · 횟수 · 재던 시간 — 을 흘려보내지 않는다. 구름 · 불꽃의 일렁임 같은 꾸밈은 계속 움직여도 된다.
- **새 판은 `newRun` 으로 안다.** 실행을 새로 시작 · 모드를 바꿈 · 「다시 도전」 때마다 판 번호(`world.run`)가 오른다. 장면은 `const seen = useRef({ run: -1 })` 을 쥐고 `if (s.world && newRun(s.world, seen.current)) { …처음으로… }` 로 횟수 · 사람 · 사건 기록을 처음으로 돌린다 (지난 판의 기록으로 이번 판의 미션이 성공하지 않게).
- 좁은 화면(폰 세로)에서는 카메라가 스스로 물러서고 화각을 넓힌다. 처음 시점 뒤에 건물이 있어 물러설 자리가 없으면 `WorldDef.pullBack` 을 1 에 가깝게 둔다.
- 핀 번호를 장면에 적지 않는다. `deviceKind(s, "servo")?.pin` 처럼 배선에서 읽는다 (보드를 바꾸면 핀이 달라진다).

## 3. 뼈대

```tsx
import * as THREE from "three";
import { useRef } from "react";
import { deviceKind, servoAngle } from "../../track/wiring3d/diorama/common";
import { holdFor, num, type Mission } from "@/track/world/mission";
import { isReal, setFact, setInput, useTick, type WorldDef } from "../api";
import { Interactable } from "../interact";
import { Box, Ground, PAL, Person, ease, mat, type Gait } from "../kit";

function Scene() {
  const door = useRef<THREE.Group>(null), who = useRef<THREE.Group>(null);
  const gait = useRef<Gait>({ speed: 0 });
  const st = useRef({ z: 300, open: 0 });
  useTick((s, dt) => {
    const sensor = deviceKind(s, "ultrasonic");
    // 실제 보드면 실물이 잰 거리에 사람을 세운다. 아니면 사람 자리를 가상 센서에 알린다
    if (isReal(s) && sensor) st.current.z = s.sim?.inputs.distance[sensor.part] ?? st.current.z;
    else if (sensor) setInput(s, (i) => { i.distance[sensor.part] = st.current.z; });
    st.current.open = ease(st.current.open, servoAngle(s, 0) / 180, dt, 5);
    if (door.current) door.current.position.x = st.current.open * 90;
    if (who.current) who.current.position.z = st.current.z;
    setFact(s, "doorOpen", st.current.open);
    setFact(s, "visitorCm", st.current.z);
  });
  return (
    <>
      <Ground r={1200} />
      <group ref={door}><Box size={[90, 210, 4]} at={[0, 105, 0]} mat={mat(PAL.glass, { opacity: 0.5 })} /></group>
      <group ref={who}>
        <Interactable hint="방문객 — 끌어서 문 앞으로 데려가요" realHint="지금은 실제 센서가 자리를 정해요. 센서 앞에서 직접 움직여 봐요."
          virtual beacon ring={46} onDrag={(d) => { st.current.z = Math.max(5, Math.min(400, d.to.z)); }}>
          <Person gait={gait} />
        </Interactable>
      </group>
    </>
  );
}

const missions: Mission[] = [{
  id: "open-near", title: "손님이 오면 문 열기",
  goal: "방문객을 문 앞으로 데려가서 문이 열리게 해요.",
  success: "방문객이 문 앞에 있을 때 문이 열려 있어요.",
  hints: ["거리가 얼마보다 가까울 때 열려야 하나요?", "서보에 내린 각도가 바뀌는지 디버깅 패널에서 봐요."],
  explain: "초음파 센서가 잰 거리가 기준보다 작아지면 코드가 서보에 여는 각도를 명령했어요.",
  check: (o, memo) => {
    const near = num(o.facts, "visitorCm", 999) < 15, open = num(o.facts, "doorOpen") > 0.7;
    const p = holdFor("open", memo, near && open, o.dt, 1);
    return { progress: p, done: p >= 1, now: near ? (open ? "문이 열렸어요" : "문 앞인데 아직 닫혀 있어요") : "방문객이 아직 멀리 있어요" };
  },
}];

const def: WorldDef = {
  id: "store-door", title: "편의점 자동문", about: "손님이 다가오면 문이 열려요.",
  look: { sky: ["#8ec5f0", "#eaf4fb"], sun: [-0.5, 1, 0.45], fog: [2600, 7000] },
  shots: [{ id: "wide", name: "전체", pos: [420, 300, 620], look: [0, 90, 0] }, { id: "door", name: "문 앞", pos: [150, 170, 330], look: [0, 110, 0] }],
  bounds: { min: [-400, -300], max: [400, 500] }, radius: 800,
  Scene, missions,
  readings: (s) => [["거리", `${Math.round(s.sim?.inputs.distance[0] ?? 0)} cm`]],
};
export default def;
```

## 4. 조각 쓰는 법

- **재질**: `mat(색, { rough, metal, flat, emissive, glow, opacity })` 는 나눠 쓰는 재질이다 (값을 바꾸지 않는다).
  켜지고 꺼지는 것처럼 값이 바뀌면 `useOwnMat(...)` 으로 그 물건만의 재질을 만들고 `useTick` 에서 `emissiveIntensity` 를 고친다.
- **움직임**: React 상태(`useState`)로 매 화면을 고치지 않는다. `useRef` 로 값을 쥐고 `useTick` 에서 `ref.current.position` · `rotation` 을 직접 고친다.
- **사람**: `<Person look={{ shirt, pants, bag, cap }} gait={ref} scale={1.1} />` — `gait.current.speed`(cm/초)를 주면 걷는다. 앞은 +z. 바깥 `group` 을 옮기고 돌린다.
- **자동차**: `<Car look={{ color, kind: "car" | "van" | "truck" }} speed={ref} lights={0~1} />` — 앞은 +x, 길이 380.
- **만질 수 있는 물건**: `<Interactable hint="…" …>` 으로 감싼다 (아래 표). 포인터 처리 · 안내 글 · E 키 · 실제 보드 잠금을 장면에서 다시 만들지 않는다.
- **밤낮**: `setFact(s, "night", 0~1)` 을 알리면 하늘과 해가 그만큼 어두워진다. 가로등은 `<LampPost lit={ref} />`.
- **글자**: `<Label text="…" w={} h={} at={} />` (간판 · 안내판). OLED 글은 `simOut(s)?.oled` 의 줄들이다.
- 그림자: `Box` · `Cyl` · `Ball` 은 그림자를 드리우고 받는다. 넓은 바닥은 `Ground` · `Slab`.

### 만질 수 있는 물건 (`Interactable`)

```tsx
<Interactable hint="경비실 버튼 — 누르고 있는 동안 눌려요" virtual beacon beaconY={62}
  onHold={(down) => { st.current.held = down; }} onUse={() => { st.current.pulse = 0.3; }}>
  <Box size={[52, 66, 8]} at={[0, 0, 3]} mat={mat(PAL.dark)} />
</Interactable>
```

| prop | 뜻 |
| --- | --- |
| `hint` | 올렸을 때 아래 가운데에 적는 안내 글. 상태에 따라 달라지면 함수 `() => string` (올려 둔 동안 매 화면 묻는다) |
| `virtual` · `realHint` | 가상 센서를 바꾸는 물건. 실제 보드 모드에서는 잠기고(조작 · E 키 모두) 안내 글이 `realHint` 로 바뀐다 (없으면 기본 글) |
| `active` | `() => boolean` — 지금 만질 수 있는지. false 면 안내도 고리도 표지도 없다 (걸어 들어가는 중인 사람 …) |
| `onUse` | 눌렀다 뗐을 때, 또는 올려 두고 E 키 |
| `onHold` | `(down) => …` — 누르는 순간 true, 떼면 false (버튼처럼 누르고 있는 동안) |
| `onDrag` | `(d: DragInfo) => …` — 누르는 순간 한 번, 그 뒤 움직일 때마다. `d.to` 물건이 가야 할 자리 (잡은 곳 차이를 빼서 잡는 순간 튀지 않는다) · `d.hit` 손가락이 가리키는 면 위의 점 · `d.dx` `d.dy` 화면에서 움직인 픽셀 (손잡이 돌리기) · `d.ray` |
| `plane` | 끄는 면 (`THREE.Plane`, 월드 좌표). 없으면 바닥 y = 0. 하늘의 해처럼 바닥이 아닌 면에서 끌 때 |
| `leaveOnUse` | 쓰고 나면 안내를 거둔다 (다시 올려야 또 쓸 수 있다) — 누르면 자리를 뜨는 물건 |
| `ring` · `ringAt` · `ringColor` | 올렸을 때 바닥에 뜨는 고리의 반지름 (없으면 고리 없음) · 자리 (기본 `[0, 2.4, 0]`) · 색 (기본 흰색) |
| `beacon` · `beaconY` · `beaconBob` · `mark` | 만질 수 있다는 표지 (`true` 또는 `(t) => boolean`) · 높이 (고리 자리에서, 기본 190) · 흔들리는 폭 (기본 6) · 모양 (없으면 노란 뿔). 잠겼거나 · 만질 수 없거나 · 쥐고 있는 동안에는 숨는다 |

- `onHold` · `onDrag` 가 있는 물건은 누르고 있는 동안 카메라가 돌지 않는다 (`store.dragging`). `onUse` 만 있는 물건은 카메라를 막지 않고, 그 위에서 6픽셀 넘게 끌었다 떼면 누른 것으로 치지 않는다.
- `onUse` 와 `onDrag` 를 함께 주면 6픽셀 넘게 움직이기 전까지는 끌기로 치지 않는다 (그대로 떼면 `onUse`).
- 좌표는 월드 좌표다. `d.to` · `d.hit` 는 새로 만든 벡터라 쥐고 있어도 되지만 `d.ray` 는 빌려 주는 값이다.
- 고리 · 표지 말고 그 장면만의 표시가 필요하면 `Interactable` 의 자식으로 넣고 `useTouch()` 로 지금 상태(`over` · `down` · `touched` · `locked` · `usable` · `glow` · `t`)를 `useFrame` 안에서 읽는다 (보기: `worlds/classroomBlind/ring.tsx` 의 점선 고리). 표시에는 `raycast={() => null}` 을 붙여 손가락에 잡히지 않게 한다.

## 5. 보기 좋게

- 흰 바탕에 부품만 있는 장면 · 상자만 쌓은 장면은 안 된다. 실제 장소처럼: 건물 · 길 · 나무 · 사람 · 간판 · 소품이 있고, 움직이는 것(지나가는 사람 · 자동차 · 구름)이 있어야 한다.
- 밝고 따뜻한 색(`PAL`), 단순한 로우폴리. 크기 비율을 지킨다.
- 이모지를 쓰지 않는다. 화면 글에 「오른쪽 · 왼쪽」 같은 방향 말을 쓰지 않는다 (카메라를 돌리면 달라진다).
- 메시 수를 아낀다: 같은 것이 많으면 `instancedMesh`, 재질은 `mat()` 으로 나눠 쓴다. 한 장면의 draw call 은 400 아래를 목표로 한다.
- 처음 시점(`shots[0]`)에서 핵심 장치(문 · 차단기 · 등대)와 그것을 움직이는 원인(사람 · 자동차 · 해)이 함께 보여야 한다.

## 6. 미션

`check(o, memo)` 는 매 화면 불린다. `o.facts`(장면이 알린 사실) · `o.inputs` · `o.outputs` 만 보고 판정한다 — 코드를 읽지 않는다.
`{ progress, done, failed, now }` 를 돌려준다. `failed` 에는 학생이 읽을 실패 원인 한 줄을 적는다 ("문이 닫히다가 손님과 부딪혔어요").
`needs: ["button", "pot"]` 처럼 꼭 있어야 하는 장치 종류를 적으면, 그 장치가 배선에 없는 수업 · 프로젝트에서는 그 미션이 목록에서 빠진다.
저절로 벌어지는 일(손님 · 불 · 해)만으로 미션이 끝나지 않게 한다: 「출력을 늘 켜 두는 코드」 「한 번만 반응하는 코드」 로 돌려 보고, 통과하면 판정에 조건을 더한다.

힌트는 단계별로 2~3개, **정답 코드를 적지 않는다**. `explain` 은 성공한 뒤 보여 주는 풀이다.

`drives` 에는 장면이 맡아 움직이는 입력 장치 종류를 적는다 (`["ultrasonic"]`). 적지 않은 입력 장치는 틀이 가상 센서 조작 칸을 따로 내 준다.

## 7. 등록

1. `src/app/world/worlds/index.ts` 의 `LOADERS` 에 불러오기를 더한다.
2. `src/track/world/registry.ts` 의 `WorldId` 와 `BY_CHAPTER` (또는 자율 프로젝트 규칙)에 잇는다.

## 8. 눈으로 확인하기

개발 서버(`npx vite --port 5191`)를 띄우고:

```bash
node scripts/world-shot.mjs 10-auto-door /tmp/door.png --size 1366x768 --wait 3000 \
  --eval "__world.store.getState().sim.inputs.distance[0] = 10" --after 2500 --keys v
```

`#/world/<챕터 id>` 주소로 그 월드만 바로 열린다. `window.__world = { store, runtime }` 은 개발 서버에서만 있다.
