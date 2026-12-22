# 트랙 콘텐츠 형식 (chapter.yaml)

챕터 하나는 폴더 하나다: `content/chapters/<id>/chapter.yaml` + 같은 폴더의 `.py` 파일들 + `images/*.svg` 그림.
`npm test`가 모든 YAML을 `src/track/schema.ts`(zod)로 검사한다. 키 오타, 없는 파일, 겹치는 id, 틀린 정규식,
범위 밖 답은 테스트에서 걸린다.

코드를 가리키는 키(`code`, `targetCode`, `lineExplain`, `answerCode`, `answerVariants[].file`, `codeEquals.file`)는 **같은 폴더의 파일 이름**만 쓴다
(`code: step1_distance.py`). 예외: `debug`의 증상 `code`는 파일 이름이 아니라 **고장 난 코드 조각 그대로**다.

그림을 가리키는 키(`cover`, `materials[].image`, `wiring.image`, `principle.image`, `scene.image`)는 **챕터 폴더 기준 `images/<이름>.svg`** 만 쓴다
(`image: images/wiring-led.svg`, 영문·숫자·`_`·`.`·`-` 이름). 없는 그림, 다른 모양(`.png`, 하위 폴더, `../`)은 테스트에서 걸린다.

## 수업 보드 (plus · devkit · expansion)

수업은 세 보드로 할 수 있다: **ESP32 Plus 확장 보드**(Keyestudio, `plus`, 기본), **기본 보드 (DevKit 38핀)**(ESP32-DevKitC 38핀, `devkit`),
**확장 보드 (DevKit 38핀)**(보라색 ESP32 38핀 확장 보드 Goouuu V4 에 DevKit 38핀을 꽂은 것, `expansion`).
학생이 챕터 화면 위(단계 화면 윗줄)에서 고르고, 고른 값은 그 기기(localStorage `esp32-blocklab:board`)에 남아 모든 챕터에 적용된다.
보드 고르는 칸은 배선도(`wiring`)가 있거나 아래 셋 가운데 하나라도 있는 챕터에만 보인다. 콘텐츠의 기본은 늘 `plus` 이고, 다른 보드용은 덧붙이기만 한다.

- **그림**: 보드 그림은 같은 이름에 `.devkit.svg` · `.expansion.svg` 를 붙여 같은 `images/` 폴더에 둔다
  (`images/wiring-door.svg` → `images/wiring-door.devkit.svg` · `images/wiring-door.expansion.svg`).
  YAML 에는 적지 않는다 — 보드를 고르면 화면(크게 보기 창 포함)이 그 그림이 있을 때 저절로 바꿔 그린다. 없으면 물러난다:
  `devkit` → 기본 그림, `expansion` → `.devkit.svg` → 기본 그림 (확장 보드 위의 DevKit 은 기본 보드와 GPIO 번호가 같아 기본 보드 그림이 가장 가깝다).
  표지·부품·배선·원리·장면 그림 모두 같다. 그림의 `<title>` 은 기본 보드면 "기본 보드", 확장 보드면 "확장 보드" 로 시작한다. 3D 장면(`.3d.json`)도 같은 이름 규칙.
- **설명**: 그림(`wiring`, `scene` — `{ image, caption?, captionDevkit?, captionExpansion? }`)에 `captionDevkit` 을 적으면 `devkit` 일 때 `caption` 대신 보인다.
  `captionExpansion` 은 `expansion` 일 때 (없으면 `captionDevkit` → `caption` — 그림이 물러나는 차례와 같다).
  `.expansion.svg` 가 있는 그림에 `captionDevkit`(보드마다 다른 설명)이 있으면 `captionExpansion` 도 적어야 하고, `captionExpansion` 은 `.expansion.svg` 가 있는 그림에만 적는다 (콘텐츠 검사).
- **준비물**: `materials[]` 항목에 `board: plus` · `board: devkit` · `board: expansion` 을 적으면 그 보드를 골랐을 때만 보인다 (없으면 모든 보드).
  `board: expansion` 준비물이 하나도 없는 챕터는 확장 보드를 골라도 `devkit` 준비물이 보인다 (그림과 같은 물러나기).
- **JUMP 점퍼 (확장 보드)**: V 줄(과 I2C 헤더 VCC)의 전압은 JUMP 점퍼로 정한다. 평소 자리는 **V–3.3V**.
  서보·초음파처럼 5V 가 필요한 수업만 그 챕터의 확장 보드 그림을 모두 `makeExpansion({ jumper: "5V" })` 로 그린다.
  그러면 그림 기판에 `data-expansion-jumper="5V"` 가 남고, 학생이 확장 보드를 고르고 그 그림을 볼 때 화면이 그림 위(배선 칸·단계 안내·크게 보기, 3D 는 도구 줄의 「점퍼 5V」)에
  **"이번 수업은 점퍼를 5V 쪽으로 옮겨요 (끝나면 3.3V 로)"** 를 저절로 보인다 (YAML 키 없음, `src/track/board.ts` `jumperNotice`). 슬라이드는 그 설명 끝에 붙는다.
  한 챕터의 확장 보드 그림은 모두 같은 점퍼여야 한다 (콘텐츠 검사).

슬라이드도 같은 규칙: `npm run slides -- 10-auto-door --board devkit` · `--board expansion` (scripts/README.md). 고르는 법(순수 함수)은 `src/track/board.ts`.

## 챕터

```yaml
id: 10-auto-door          # 폴더 이름과 같아야 함
order: 10                 # 목록 순서 (트랙 탭 안에서도 이 순서)
track: fusion             # 필수. sensor(센서 트랙) | fusion(교과 융합 트랙) | physical(피지컬 AI 트랙) | trial(체험 트랙) — 아래 "트랙 메타"
label: F3                 # 필수. 화면 번호 (센서 S1·S2…, 교과 융합 F1·F2…)
prerequisites: [17-ultrasonic, 18-servo, 21-oled]   # 선택. 먼저 할 챕터 id (안내만, 잠그지 않음)
subjects: [과학, 수학]     # 선택. 연결 교과
sdg: [11]                 # 선택. SDG 번호 1~17
sessions: 2               # 선택. 차시 수
status: published         # 선택. draft | published (기본 published)
teacherNotes: |           # 선택. 교사 메모 (markdown, 교사 모드에서만)
  ...
title: 다가가면 열리는 자동문
subtitle: ...             # 선택
summary: ...              # 선택. 챕터 화면·목록 카드의 한두 문장 소개 (markdown)
cover: images/cover.svg   # 선택. 표지 그림
materials:                # 선택. 준비물(부품) 칩
  - { name: ESP32 보드, image: images/part-esp32.svg }
  - { name: 220Ω 저항, note: 빨강-빨강-갈색 }      # image·note 는 선택
  - { name: ESP32 DevKit 38핀, board: devkit }     # board 는 선택: plus | devkit | expansion — 그 보드를 골랐을 때만 (아래 "수업 보드")
wiring: { image: images/wiring-led.svg, caption: "LED 긴 다리 → 저항 → 26번", captionDevkit: "LED 긴 다리 → 저항 → D26" }   # 선택. 배선도 (captionDevkit 선택)
principle:                # 선택. 원리 카드 (아래 "Keyestudio 수업 구조")
  image: images/led-parts.svg   # 선택. 카드 왼쪽 그림
  body: |                 # markdown
    핀이 **HIGH**(3.3V)이면 전기가 흘러 불이 켜져요
goals: { content: ..., thinking: ... }   # 선택
successCriteria: [...]    # 선택
parts:
  - id: part1
    title: 1부 · 초음파 센서 익히기
    steps: [ ... ]
```

## 트랙 메타 (센서 트랙 / 교과 융합 트랙 / 체험 트랙)

트랙 화면(`#/track`)은 세 탭이다: **센서 트랙**(모듈 하나, 개념 하나), **교과 융합 트랙**(센서 여러 개를 묶어 교과·SDG 문제 풀기), **체험 트랙**(처음 온 학생과 1:1 로 하는 50분 체험, 번호 `T`).
주소 `#/track?track=sensor|fusion|trial` 으로 탭을 고르고, 주소에 없으면 이 브라우저에서 마지막으로 본 탭(처음엔 센서 트랙).
챕터 화면의 "챕터 목록"은 그 챕터의 탭으로 돌아간다. 화면용 순수 함수는 `src/track/tracks.ts`.

| 키 | 필수 | 뜻 · 화면 |
|---|---|---|
| `track` | 예 | `sensor` \| `fusion` \| `physical` \| `trial`. 어느 탭에 보일지. 탭 안 순서는 `order` |
| `label` | 예 | 화면 번호. 영어 대문자 하나 + 숫자(`S8`, `F3`). 센서는 `S`, 교과 융합은 `F`, 체험은 `T` 로 시작(테스트가 검사), 모든 챕터에서 겹치지 않게 |
| `prerequisites` | | 먼저 할 챕터 id 목록. **안내만** 하고 잠그지 않는다(관문은 챕터 안에서만). 카드·챕터 화면에 링크 + 완료 표시(그 챕터의 필수 단계 — `optional` 아닌 단계 — 를 모두 끝내면 완료). 아직 폴더가 없는 id 도 쓸 수 있다: 링크 없이 "준비 중"(계획 표 `PLANNED_CHAPTERS` 에 있으면 번호·제목도). 모양은 `번호-영어`(`18-servo`), 자기 자신·중복은 검사에서 걸린다 |
| `subjects` | | 연결 교과 칩(`[과학, 수학]`). 교과 융합 챕터에 쓴다 |
| `sdg` | | 유엔 지속가능발전목표 번호 1~17 칩(`SDG 11`) |
| `sessions` | | 차시 수(`2차시`). 1차시 = 45분 기준으로 단계 `minutes` 합을 올림해 정한다(분이 없으면 1) |
| `status` | | `draft` 면 목록에서 **교사 모드에서만** "초안" 배지와 함께 보인다. 주소(`#/track/<id>`)로는 누구나 열리고 평소처럼 동작한다. 기본 `published` |
| `teacherNotes` | | 교사 메모(안내 글 markdown). **교사 모드에서만** 챕터 화면 맨 아래 "교사 메모" 카드로 보인다 |

새 챕터를 쓸 때: 폴더 이름 = id(`11-button-touch`), `track`·`label` 을 꼭 넣고, 다 쓰기 전에는 `status: draft` 로 두었다가 마치면 지운다(또는 `published`).
교과 융합 챕터는 `prerequisites`·`subjects`·(있으면)`sdg`·`sessions` 을 채운다. 먼저 할 챕터가 아직 없어도 id 로 미리 적어 둔다.

```yaml
id: 32-smart-cane
order: 32
track: fusion
label: F5
prerequisites: [12-melody-buzzer, 14-light-sensor, 16-tilt-pir, 17-ultrasonic]
subjects: [과학, 수학, 사회]
sdg: [10]
sessions: 3
status: draft
teacherNotes: |
  **준비** 초음파 센서는 지팡이 끝에서 30° 아래를 보게 붙인다.

  - 2차시: 소리 크기 ↔ 거리 비례를 수학 시간과 연결
title: 스마트 지팡이
```

## Keyestudio 수업 구조 (원리 · 실행 결과 · 코드 설명)

Keyestudio 수업의 "2. 원리", "6. 실행 결과", "7. 코드 설명"을 담는 키. 모두 선택이다.

| 키 | 어디에 | 화면 |
|---|---|---|
| `principle: { body, image? }` | 챕터 | 챕터 화면 hero(진행·소개) 밑 **원리** 카드. 기본 펼침(접을 수 있음). `image` 가 있으면 넓은 화면에서 그림이 글 왼쪽(좁으면 위), 눌러서 크게 보기. `body` 는 안내 글 markdown |
| `expected` | `run` 단계 | 안내 칸 "지금 할 일" 다음의 **이렇게 되면 성공** 카드. "코드를 실행하면 … 보여요" 처럼 눈에 보이는 결과를 쓴다 (markdown) |
| `codeNotes: [{ line, note }]` | `run`·`readcheck` 단계 | 접힌 **코드 설명** 칸: 줄 번호 배지 + 설명 목록. 설명을 누르면 읽기 전용 코드에서 그 줄을 강조(파란 띠)하고 그 줄까지 스크롤, 다시 누르면 해제 |

- `codeNotes[].line` 은 그 단계 `code` 파일 **원문**의 줄 번호(1부터, 빈 줄·주석 포함 — 읽기 체크 `line` 답과 같은 기준). 파일 줄 수를 넘으면 검사에서 걸리고, 빈 줄을 가리켜도 content 테스트가 잡는다. `note` 는 한 줄 markdown(`**굵게**`·`` `코드` ``만).
- `run` 의 코드 설명 칸은 활동 칸 편집기 위에 있고, 칸을 펼치면 **원본 파일**(`code`)을 읽기 전용으로 함께 보여 준다(학생이 편집기에서 코드를 고쳐도 줄 번호가 어긋나지 않게).
- `readcheck` 의 코드 설명 칸은 문항 위에 접혀 있다(문항의 답을 먼저 드러내지 않게). 이미 있는 읽기 전용 코드에서 줄을 강조한다.
- `principle.image` 는 다른 그림 키와 같은 규칙(`images/<이름>.svg`, 폴더에 있어야 함).

```yaml
- id: run
  type: run
  title: 복사 · 실행
  code: step1_led_on.py
  expected: 코드를 실행하면 26번 핀에 꽂은 LED에 불이 들어와요.
  codeNotes:
    - { line: 3, note: "26번 핀을 내보내는(출력) 핀으로 정하고 이름을 `led`로 붙여요" }
    - { line: 5, note: "`led`에 1(HIGH)을 보내 LED를 켜요" }
```

## 단계 (공통 키)

| 키 | 뜻 |
|---|---|
| `id` | 챕터 안에서 겹치지 않는 영어 소문자·숫자·`-` (진행 기록의 키가 되므로 바꾸지 말 것) |
| `type` | 아래 유형 (`problem`·`analysis`·`predict`·`run`·`readcheck`·`mission`·`debug`·`design`·`reflect`·`app`) |
| `title` | 단계 제목 |
| `minutes` | 선택. 기준 시간(분) |
| `scene` | 선택. `{ image, caption?, captionDevkit? }` — 안내 칸 맨 위 장면 그림과 그 아래 설명 (`captionDevkit` 은 기본 보드를 골랐을 때, 위 "수업 보드") |
| `body` | 선택. 왼쪽 안내 칸 글 (아래 "안내 글 markdown"). 없으면 유형별 기본 안내 |
| `todo` | 선택. "지금 할 일" 1~4개 (markdown 한 줄씩). 체크 표시는 장식이고 완료 조건은 유형별 규칙 그대로 |
| `optional` | 선택. `true`면 건너뛸 수 있고, 마치지 않아도 다음 단계가 열린다 |

안내 칸 순서: 단계 배지·제목 → `scene` 그림 → `body` → "지금 할 일"(`todo`) → "이렇게 되면 성공"(`run` 의 `expected`) → 접힘 "부품과 배선"(챕터 `materials`·`wiring`) → 시간·완료.
안내 칸의 그림은 눌러서 크게 볼 수 있다(좁은 칸에서는 그림 속 글자가 작아지므로 핵심은 `caption`·`body` 에도 글로 쓴다).
`analysis` 단계는 챕터 폴더의 `images/three-boxes.svg` 가 있으면 활동 칸의 세 입력 칸 위에 그린다. `scene` 이 그 그림이면 안내 칸에서는 빼고 활동 칸에만 (설명은 `scene.caption`).
넓은 화면에서는 안내 칸을 접어 활동을 전폭으로 쓸 수 있다(이 브라우저에 기억).

### 안내 글 markdown

`body`·`todo`·`summary`·`principle.body`·`expected`·`teacherNotes` 는 라이브러리 없는 가벼운 markdown(`src/app/track/guideMarkdown.ts`)으로 그린다.

- 빈 줄 = 문단 나눔. 문단 안 줄바꿈은 그대로 보인다
- `- 항목` (또는 `* 항목`) = 글머리 목록, `1. 항목` = 번호 목록. 들여 쓴 다음 줄은 앞 항목에 이어 붙는다
- `**굵게**`, `` `코드` `` (코드 안의 `**` 는 그대로). 제목(`#`)·링크·그림 문법은 없다

YAML 에서 여러 줄 글은 `|` 블록으로 쓴다:

```yaml
body: |
  LED 는 **긴 다리**가 + 예요.

  - 긴 다리 → 저항 → `26`번 핀
  - 짧은 다리 → GND
todo: [보드를 USB 로 연결하기, "`26`번 핀에 LED 꽂기"]
```

### 그림 (SVG)

- 파일: `content/chapters/<id>/images/<이름>.svg`. 빌드 때 `src/track/images.ts` 가 `import.meta.glob(..., { query: "?raw" })` 로 원문을 묶고, 화면(`src/app/track/Illustration.tsx`)이 **인라인 SVG** 로 그린다.
- `viewBox` 만 두고 `width`/`height` 는 빼도 된다(화면이 폭에 맞추고 높이는 비율대로). 장면 `0 0 640 360`, 부품은 정사각.
- 선은 `stroke="currentColor"`(글자색을 따라 다크 모드 대응), 면 색은 `var(--primary)`·`var(--muted)` 같은 CSS 변수나 카테고리 색 소수만.
- `<svg role="img">` + 첫 자식 `<title>설명</title>`. 글자는 `<text>` 에 한국어, `font-family="inherit"`.
- `<script>`, `on*=` 처리기, `javascript:` 주소 금지(테스트가 검사하고, 화면도 한 번 더 거른다).
- 한 화면에 여러 그림이 같이 그려지므로 `id`(그라데이션·`marker` 등)는 파일마다 겹치지 않게 접두어를 붙인다(`led-arrow`).

## 유형별 키

| type | 키 |
|---|---|
| `problem` | `questions`: 열린 질문 1~3개 |
| `analysis` | `answer: { know: [...], decide: [...], act: [...] }` — 예시 답 (세 칸을 다 쓴 뒤에만 공개) |
| `predict` | `code`, `blanks: [{ q, unit? }]` — 빈칸 하나에 질문 하나 |
| `run` | `code`, `expected?`(실행 결과), `codeNotes?`(코드 설명) |
| `readcheck` | `code`, `questions: [...]` (아래), `codeNotes?`(코드 설명) |
| `mission` | `instructions`, `code?`(미리 깔 코드), `hint?`, `rules`(1개 이상), `answerCode?`, `answerLabel?`·`answerVariants?: [{ file, label }]`(정답이 여러 꼴일 때 — 예: 쉬운 버전 · 함수로 묶은 버전, 교사 모드에 단추가 하나씩), `startPasses?`(아래 "규칙 유지 장치") |
| `debug` | `symptoms: [{ title, code(코드 조각), question, rules? }]`, `rules?`(전체 규칙), `answerCode?` |
| `design` | `pseudocode: [{ text, blank?: { answer, tolerance? } }]`, `translation: [[우리말, 코드], ...]`, `targetCode` |
| `reflect` | `lineExplain`(줄마다 "이 줄은 ___" 을 쓸 코드), `prompts`: 정확히 4개 |
| `app` | `api`(약속표), `design: { show, buttons, changes }`(설계 칸 보기 글), `promptTemplate`, `checks?: { maxBytes?, mustUse? }`, `readcheck`(1~3문항) — 아래 "앱 만들기" |

- `design.pseudocode`: `text`의 `__` 자리가 빈칸이고 `blank.answer`가 예시 답이다(글 또는 숫자). 빈칸 없는 줄은 `blank`를 빼면 된다.
  채점(`src/track/design.ts`): 숫자이거나 숫자로 시작하는 답(`15 cm`)은 학생 글의 첫 숫자를 `tolerance`(기본 0) 범위로, 글 답은 공백을 무시하고 비교한다. `문(서보)`처럼 괄호가 있으면 `문`, `서보`도 맞다. 괄호 안에 ` / ` 로 여럿을 적을 수 있다(`잰다(측정한다 / 재요)`). 말로 답하는 빈칸은 「~해요」 꼴도 적어 두고, 숫자로 답하는 빈칸은 그 숫자를 본문이나 앞 단계에서 꼭 알 수 있게 한다.
  조립 작업판은 `targetCode`를 블록으로 바꾼 뒤 시작 블록 몸통의 명령 블록을 하나씩 떼어(안쪽 몸통은 그대로) 섞어 둔다. 판정은 `codeEquals targetCode`.
- `debug.symptoms[].rules`: 그 증상의 고장 코드를 고친 결과에 거는 규칙.

### 앱 만들기 (`app`)

AI 바이브 코딩으로 폰 앱(웹 페이지 한 장)을 만드는 단계. 활동 칸은 위에서부터 차례로:
① **화면 설계** 세 칸(보여 줄 값·누를 버튼·바뀌는 모습, 학생이 한 줄에 하나씩) → ② **약속표**(`api`) →
③ **프롬프트**(템플릿을 설계·약속표로 채운 글 + 복사) → ④ **결과 붙여넣기 · 검사** → ⑤ 통과하면 **보드에 `index.html` 저장**(보드 연결 필요, 선택)·**미리 보기**(`sandbox` iframe — 스크립트·요청 없이 모양만) → ⑥ **읽기 체크**.
완료 조건: 검사 통과 + 읽기 체크 통과. 보드 저장은 하지 않아도 완료할 수 있다(보드가 없는 교실). 검사 뒤 붙여 둔 글을 고치면 다시 검사해야 한다.

```yaml
- type: app
  id: app
  title: 폰 앱 만들기
  minutes: 20
  api:                         # 약속표: ESP32 코드가 내는 주소 (코드와 맞춰 적는다)
    - { path: "/data", method: "읽기", fields: ["temp", "hum"], note: "2초마다 읽기" }
    - { path: "/cmd?led=on", method: "명령", note: "LED 켜기" }
    - { path: "/cmd?led=off", method: "명령", note: "LED 끄기" }
  design:                      # 설계 칸의 보기 글 (학생 칸에 "예:" 로 흐리게만 보인다). 칸마다 생략하면 []
    show: ["온도", "습도"]
    buttons: ["LED 켜기", "LED 끄기"]
    changes: ["온도 28 넘으면 빨강"]
  promptTemplate: |
    ESP32 주소 {{ip}} 에서 {{data}} 를 2초마다 읽어 {{show}} 을(를) 보여 주고,
    버튼 {{buttons}} 을(를) 누르면 {{commands}} 를 요청하는 한 파일짜리 HTML 을 만들어 줘.
    외부 라이브러리·외부 스크립트 없이, 폰 화면에 맞게.
  checks:                      # 선택. 기본: maxBytes 12000, mustUse = 약속표 주소의 경로(/data, /cmd)
    maxBytes: 12000
    mustUse: ["led=on"]        # 기본에 덧붙는다
  readcheck:                   # 1~3문항
    - { kind: choice, q: "값을 가져오는 줄에 쓰인 것은?", options: ["fetch", "print", "import"], answer: 0, hint: "주소에 요청을 보내는 함수" }
    - { kind: text, q: "버튼을 누르면 어느 줄이 보드에 요청을 보내나요?" }
```

| 키 | 뜻 |
|---|---|
| `api[].path` | `/` 로 시작하는 상대 주소(빈칸 없이). 질의(`?led=on`)를 붙여도 된다 |
| `api[].method` | `읽기`(값 JSON 을 주는 주소) \| `명령`(보드에 일을 시키는 주소) |
| `api[].fields` | 선택. 읽기 주소가 주는 JSON 키 |
| `api[].note` | 선택. 설명 (명령 주소의 설명은 프롬프트에도 들어간다) |
| `design` | 세 칸의 보기 글. 학생 답이 아니라 흐린 예시로만 보인다 |
| `promptTemplate` | 빈칸 `{{ip}}`·`{{data}}`·`{{commands}}`·`{{show}}`·`{{buttons}}`·`{{changes}}` 만 쓸 수 있다(다른 이름은 검사에서 걸린다) |
| `checks.maxBytes` | 선택. 크기 한도(UTF-8 바이트, 기본 12000) |
| `checks.mustUse` | 선택. 코드에 꼭 있어야 할 글. 약속표 주소의 경로(`?` 앞)는 늘 기본으로 들어간다 |
| `readcheck` | 결과 HTML 읽기 체크 1~3문항. `choice` 는 채점(`answer` = 선택지 번호), `text` 는 학생 코드마다 답이 달라 채점하지 않고 쓰기만 하면 통과(교사가 확인) |

프롬프트 빈칸이 채워지는 글 (`src/track/appCheck.ts` `fillPrompt`):

| 빈칸 | 채우는 글 |
|---|---|
| `{{ip}}` | `이 페이지를 내준 보드(상대 주소)` — 앱은 보드가 내주므로 늘 상대 주소로 묻는다. "ESP32 주소 {{ip}} 에서" 처럼 쓴다 |
| `{{data}}` | 읽기 주소들: `/data(JSON: temp, hum)` |
| `{{commands}}` | 명령 주소들: `/cmd?led=on(LED 켜기), /cmd?led=off(LED 끄기)` |
| `{{show}}`·`{{buttons}}`·`{{changes}}` | 학생 설계 칸의 줄을 `, ` 로 이은 것. 템플릿이 쓰는 칸이 비어 있으면 `___` 로 남고 복사 버튼이 꺼진다 |

붙여넣기 검사 (`checkAppHtml`, 실패마다 되묻기 한 줄). AI 답을 ```` ``` ```` 울타리째 붙여도 울타리는 걷고 검사한다:

| 항목 | 통과 조건 |
|---|---|
| 한 파일짜리 HTML | `<html` 이 있다 |
| 다른 파일의 스크립트를 불러오지 않기 | `<script src=…>` 가 없다 (상대 주소여도 — 보드에는 `index.html` 하나뿐) |
| 바깥 스타일·글꼴을 불러오지 않기 | `<link href="http…">`·`<link href="//…">` 가 없다 |
| ESP32 상대 주소만 쓰기 | `http://`·`https://` 주소, `src=`/`href=` 의 `//…` 가 없다 (보드 IP 를 박은 주소도 실패). `http://www.w3.org/…`(SVG `xmlns`)는 예외 |
| 약속 주소 쓰기 | `mustUse` 글이 모두 있다 (항목마다 따로) |
| 크기 | UTF-8 바이트 ≤ `maxBytes` |
| `<iframe` 쓰지 않기 / `eval(` 쓰지 않기 | 없다 |

슬라이드(`npm run slides`)의 app 단계 장: 화면 설계 세 칸(빈 칸) · 약속표 · 프롬프트 템플릿(빈칸은 `＿＿(보여 줄 값)` 꼴) · 붙여넣기 검사 항목 · 읽기 체크 문항(답·힌트 없이).

### 읽기 체크 문항

```yaml
- { kind: number, q: "문이 열려 있는 시간은 몇 초?", answer: 3 }
- { kind: choice, q: "소리를 쏘는 핀은?", options: ["trig", "echo"], answer: 0, hint: "trig 는 trigger(방아쇠)" }
- { kind: line,   q: "1초 기다리는 첫 줄을 클릭", answer: 8 }
```

`choice`의 `answer`는 선택지 번호(0부터), `line`의 `answer`는 코드 파일 **원문**의 줄 번호(1부터, 빈 줄·주석 포함). `hint`는 선택.

## 판정 규칙 (`rules`)

규칙마다 `fail`(실패 때 보여 줄 문장 — 정답을 말하지 않는 되묻기)을 반드시 쓴다.

| 규칙 | 통과 조건 |
|---|---|
| `useBlock: [type, ...]` | 블록 중 하나 이상이 작업판에 있다 (그림자 블록 제외, 입력·다음 블록 재귀) |
| `codeMatches: '정규식'` | 정규화 코드(주석·빈 줄·끝 공백 제거, 줄바꿈으로 이음)에 일치. `m` 플래그라 `^`·`$`는 줄 단위. 공백도 그대로 비교하니 필요하면 `\s*` |
| `codeEquals: { file, tolerance? }` | 정규화 코드가 파일과 줄마다 같다. 들여쓰기는 그대로, 문자열 밖 공백 차이(`d<15` / `d < 15`)는 무시. 문자열 밖 숫자는 차이가 `tolerance`(절대값, 기본 0) 안이면 같다 |
| `pinIs: { name, pin?, notPin? }` | `name = ...Pin(pin, ...)` 줄이 있다 (`led = Pin(26, Pin.OUT)`, `servo = PWM(Pin(4))`). `pin` 을 빼면 번호는 보지 않는다(학생이 다른 핀에 꽂아도 통과 — 미션은 이 꼴을 쓴다). `notPin` 번호면 실패(다른 부품이 쓰는 핀). 핀을 바꾸는 것 자체가 답인 디버깅만 `pin` 을 적는다 |
| `maxBlocks: n` | 그림자 아닌 블록이 n개 이하 |
| `outputIncludes: 글` | 실행 출력에 그 글이 들어 있다 |
| `hasLine: { text, inside? }` | 정규화 코드에 **그 줄**이 있다(아래 "줄 비교"). `inside` 를 주면 그 줄이 속한 가장 가까운 블록 머리가 `loop`(`while`/`for`) · `def` · `if`(`if`/`elif`/`else`) · `top`(들여쓰기 0) 인 줄이 하나라도 있어야 한다. 들여쓰기로 판단: 위로 올라가며 처음 만나는 더 얕은 줄이 머리 |
| `notHas: 줄` | 그 줄이 **없다** (같은 줄 비교). 시작 코드에서 지워야 하는 줄에 쓴다 |
| `order: [줄, 줄, ...]` | 각 줄이 모두 있고 **첫 등장** 순서가 이 차례다 (2개 이상) |
| `count: { text, min?, max? }` | 그 줄의 개수가 `min` 이상 · `max` 이하 (둘 중 하나는 꼭). 같은 줄을 여러 번 붙여 쓴 것을 잡거나(`max: 1`), 지워야 하는 줄은 `max: 0` |
| `blocks: { type, fields?, inputs?, inside?, after? }` | 그런 모양의 **블록**이 작업판에 있다(아래 "블록 모양"). 코드 모드 학생도 코드를 블록으로 바꾼 작업판으로 같은 기준으로 판정된다(`src/app/track/judgeInput.ts`) |

**줄 비교**(`hasLine`·`notHas`·`order`·`count`): 정규화 코드(주석·빈 줄 제거)의 줄과 `text` 를 각각 앞뒤 공백을 떼고, 공백 묶음은 한 칸으로, `'` 는 `"` 로 바꾼 뒤 **줄 전체**가 같은지 본다.
그래서 들여쓰기·주석·따옴표 종류는 상관없고(`show('OPEN', 'a')` = `show("OPEN", "a")`), 줄의 일부만 같은 것(`led.value` ↔ `led.value(1)`)이나 괄호 안 공백 차이(`led.value( 1 )`)는 다른 줄이다.
줄의 일부·숫자 범위·여러 줄 모양을 봐야 하면 `codeMatches` 를 쓴다. `notHas`·`hasLine.text` 에 따옴표가 든 줄은 YAML 작은따옴표로 감싼다(`notHas: 'show("ACCESS OK", "Door open")'`).

```yaml
rules:
  - hasLine: { text: "time.sleep(0.05)", inside: loop }
    fail: 반복 끝에서 쉬는 줄은 반복 안에 있나요?
  - notHas: time.sleep(2)
    fail: 반복 안에 깜박이던 줄이 아직 남아 있지 않나요?
  - order: ["led.value(1)", "time.sleep(2)", "led.value(0)"]
    fail: 켜기 → 기다리기 → 끄기 차례가 맞나요?
  - count: { text: "led_yellow.value(1)", max: 1 }
    fail: 같은 줄을 여러 번 붙여 쓴 노란불이 아직 남아 있지 않나요?
```

YAML에서 정규식은 작은따옴표로 감싼다(`'print\("가까워요!"\)'`) — 역슬래시가 그대로 들어간다.

**블록 모양**(`blocks`): 작업판 JSON(Blockly 직렬화)의 그림자 아닌 블록을 모두 훑어, 다음을 모두 만족하는 블록이 하나라도 있으면 통과한다. 블록 type 이름은 `src/blocks/definitions/`(`esp_pin_write`·`flow_wait`·`variables_set`·`controls_if`·`dev_button_pressed` …).

| 키 | 뜻 |
|---|---|
| `type` | 블록 type (꼭) |
| `fields` | 적은 칸만 비교. 수는 수로(`NUM: 2` = `2.0`), 그 밖은 글로(`VALUE: "1"`, `MODE: OUT`) 같은지 본다. **변수 칸(`VAR`)은 변수 이름**으로 적는다(`VAR: led`) — 적지 않으면 이름이 달라도 된다 |
| `inputs` | 값 입력 이름 → 그 자리에 꽂힌 블록의 모양 `{ type, fields?, inputs? }` (중첩). 블록이 안 꽂혀 있으면 그림자(수 칸 기본값)를 본다. 코드 모드에서 블록으로 안 바뀐 수 글(`time.sleep(2.0)` 의 `2.0` 은 코드 블록 `code_expr` 로 남는다)은 그 수의 `math_number` 로 본다 |
| `inside` | 감싸는 블록(조상, 몇 겹이든) 중 그 type 이 있다. 별칭 `loop`(`flow_repeat_forever`·`flow_repeat_n`·`flow_for_*`·`controls_whileUntil`) · `def`(`procedures_def*`) · `top`(시작 블록 몸통 바로 아래 — 감싸는 블록이 없음). 아래 이어진 블록(next)은 조상이 아니다 |
| `after` | 같은 몸통에서 **바로 앞** 형제 블록의 모양 `{ type, fields?, inputs? }`. 몸통의 첫 블록은 앞 형제가 없다 |

```yaml
rules:
  # 켜기 바로 다음에 2초 기다리기
  - blocks: { type: flow_wait, inputs: { SEC: { type: math_number, fields: { NUM: 2 } } }, after: { type: esp_pin_write, fields: { VALUE: "1" } } }
    fail: 켜진 시간과 꺼진 시간이 다른가요? time.sleep 숫자를 다시 보세요
  # 켜기가 반복 안에
  - blocks: { type: esp_pin_write, fields: { VAR: led, VALUE: "1" }, inside: loop }
    fail: 켜고 끄기가 계속 되풀이되나요?
  # 상태 변수를 0 으로 시작 (반복 밖, 변수 이름은 아무것이나)
  - blocks: { type: variables_set, inputs: { VALUE: { type: math_number, fields: { NUM: 0 } } }, inside: top }
    fail: 시작할 때 꺼져 있다고 기억해 두는 변수가 있나요?
```

줄 규칙은 글의 모양(이름·공백)에 묶이고 `blocks` 는 구조(어느 블록 안·바로 앞)에 묶인다. 변수 이름을 바꿔도 되고 숫자 꼴(`2`·`2.0`)이 달라도 되는 미션은 `blocks` 가 낫고, 함수 이름·문자열 글자처럼 글 자체를 봐야 하면 줄 규칙·`codeMatches` 를 쓴다. 코드 모드에서 블록으로 바뀌지 않는 코드(코드 블록 `code_stmt` 로 남는 줄)는 `blocks` 로 볼 수 없다.

### 규칙 유지 장치 (content 테스트)

`npm test` 가 모든 챕터의 `mission`·`debug` 규칙을 보호한다 (`src/track/content.test.ts`):

- `answerCode`(와 미션의 `answerVariants` 파일 모두)가 있으면 그 코드는 자기 규칙(debug 는 전체 규칙 + 증상 규칙)을 **모두 통과**해야 한다.
- `mission` 에 `code:`(시작 코드)가 있으면 그 코드는 **적어도 한 규칙에 실패**해야 한다 — 시작 코드가 그대로 통과하면 미션이 아니다. 시작 코드가 이미 정답인 미션(예: 선을 고치는 미션)은 `startPasses: true` 를 적어 예외로 둔다(그러면 반대로 시작 코드가 통과하는지 검사).
- 모든 규칙의 `fail` 은 **정답을 말하지 않는 되묻기** 꼴이어야 한다: 물음표로 끝나거나 중간에 `…요?` 물음(`…나요?`·`…인가요?`·`…까요?`)이 있어야 한다. "LED 핀은 26번이에요" 처럼 답을 말하는 문장은 걸린다.


## 피지컬 AI 「AI 눈」 (`vision`, 실행 · 미션 단계)

피지컬 AI 트랙(`track: physical`, 번호 `P`)의 실행 · 미션 단계에 `vision` 을 적으면 편집기 위에 **AI 눈** 패널이 생긴다 (`src/app/vision/VisionPanel.tsx`).
노트북이 카드를 알아볼 때마다 보드에서 `on_card("<카드>")` 한 줄을 실행하므로, 단계 코드에는 `def on_card(card):` 가 있어야 한다 (학생이 「실행」으로 먼저 올린다).

```yaml
vision: { mode: camera, cards: [red, green, blue, none] }   # 카드(기본 kind: card) → on_card("<카드>")
vision: { kind: body, mode: camera }                        # 몸 인식: 머리 · 왼손 · 오른손 높이 → on_body(head, left, right)
vision: { kind: hand, mode: buttons }                       # 몸 인식: 더 높이 든 손의 높이 → on_hand(height)
# mode: camera(웹캠) | buttons(카메라 없이 — 카드는 단추, 몸 · 손은 밀대와 자세 단추)
```

- 몸 인식(kind: body · hand, lib-v1.15.0)은 MediaPipe Pose Landmarker lite(`src/vision/pose.ts`). 높이는 0(화면 아래)~100(위), 3 넘게 바뀔 때만 보낸다.
  wasm · 모델은 호스트가 `mediapipePath`(허브 `/maker-day/mediapipe/`)로 주고, 없으면 jsDelivr · Google 저장소에서 받는다.

- `cards`: `red` · `yellow` · `green` · `blue` · `purple` · `none`(카드 없음) 가운데 (`src/aicard/cards.ts`). 겹치면 검사에서 걸린다.
- 가르친 예시는 챕터마다 이 기기 localStorage(`esp32-blocklab:vision:v1`)에 숫자로만 남는다 (사진은 두지 않는다). 분류기는 `src/vision/classifier.ts`.
- 피지컬 AI 챕터의 편집기 툴박스에는 「AI 눈」 카테고리가 더해진다 (`toolboxForTrack`).

## 피지컬 AI 「숫자로 가르치기」 (`teach`, 실행 · 미션 단계)

카메라 대신 **숫자 몇 개**로 배우는 kNN 패널 (P7 · P8, `src/app/teach/TeachPanel.tsx`, 순수 로직 `src/teach/`). 흐름은 AI 눈과 같다: 모으기 → 이름 붙이기 → 가르치기 → 맞혀 보기 → 보드가 행동.
AI 가 이름을 정하면(같은 답이 몇 번 이어지면) 보드에서 `on_label("<이름>")` 한 줄을 실행하므로, 단계 코드에는 `def on_label(label):` 이 있어야 한다 (on_card 와 같은 약속).

```yaml
teach: { input: sensor, mode: teach, labels: [쾌적, 덥다, 어둡다] }   # 보드 센서 숫자 → on_label("<이름>")
teach: { input: sound, mode: teach, labels: [박수, 휘파람, 조용] }     # 노트북 마이크 소리 모양 → on_label("<이름>")
teach: { input: sensor, mode: buttons, labels: [쾌적, 덥다] }          # AI 없이 이름 단추로 on_label 을 보낸다 (약속부터)
```

- `labels`: 2~5개, 겹치지 않게, 8자 이하(따옴표 · 역슬래시 · 줄바꿈 금지). 이름 칩 색은 차례대로 초록 · 빨강 · 보라 · 파랑 · 주황.
- **sensor**: 숫자는 온도(0~40°C) · 습도(0~100%) · 빛 센서(0~4095, 어두울수록 큼) 셋. 「숫자 받기 시작」 을 누르면 1.5초마다 보드에서 `send_data()` 를 부른다.
  보드 코드의 `send_data` 는 `numbers = [t, h, value]` · `print("data", numbers)` 로 「data [24, 45, 600]」 한 줄을 찍는다 (블록의 「출력하기」 는 값 둘까지라 리스트 하나에 담는다).
  패널은 보드 출력에서 `data` 로 시작하는 줄을 누가 실행했든 읽는다 (`src/teach/numbers.ts` `parseDataLine`, 「data 24 45 600」 꼴도 읽음). 가짜 보드 · 보드 없이는 **밀대로 연습**(밀대 셋).
- **sound**: 마이크를 25ms 마다 읽어(분석 창이 약 43ms 라 0.1초마다 읽으면 사이를 놓친다) 소리 크기 + 높낮이 네 칸(낮은 80~500 · 가운데 500~1200 · 높은 1200~3200 · 아주 높은 3200~8000Hz, 칸마다 가장 센 값)을 0~100점으로 (`src/teach/sound.ts`).
  짧은 손뼉을 놓치지 않게 최근 0.8초 가운데 가장 큰 소리를 「지금 소리」 로 본다. AI 는 화면 갱신이 아니라 시계에 맞춰 생각한다(소리 0.1초 · 센서 0.7초, `src/teach/listen.ts`) — 같은 이름이 소리 3번 · 센서 2번 이어지면 `on_label` 을 보낸다. 가르치기 단추는 1.5초 듣고 그 사이 가장 큰 소리를 예시로 삼는다. 마이크가 없으면 **견본 소리** 단추.
  허브 수업 화면은 Permissions-Policy 에 `microphone=(self)` 가 있어야 마이크가 열린다.
- **눈금 맞추기**: 거리는 숫자마다 범위를 0~100점으로 바꾼 뒤 잰다 (`scaleTo100`). 센서 패널에서 끌 수 있다(수업에서 「안 맞추면 빛만 본다」 를 보이려고). 확신은 늘 맞춘 거리로.
- 분류: 가까운 예시 3개 투표, 확신 = 표 비율 × exp(−거리/25), 0.4 아래는 「잘 모르겠어요」. 점 그래프는 예시 = 이름 색 · 모양 점(동그라미 · 네모 · 세모 · 마름모 · 더하기 차례 — 색만으로 구별하지 않게), 지금 = 고리, 투표한 예시 = 굵은 테두리 + 점선.
- 가르친 예시는 챕터마다 이 기기 localStorage(`esp32-blocklab:teach:v1`)에 이름 + 숫자로만 남는다 (이름마다 최근 15개). 「하나 지우기」 · 「처음부터」 는 이 단계의 이름만 지운다.
- 보드 부르기(`on_label` · `send_data`)는 조용한 실행 `device.run(code, { quiet: true })` — 상태를 running 으로 바꾸지 않아 위쪽 단추 · 상태 글자가 깜빡이지 않는다 (AI 눈 패널도 같음). 오류 글은 그 함수가 없다는 NameError 일 때만 「실행」 을 하라고 하고, 다른 오류는 「보드 코드 오류: …」 (`src/vision/boardCall.ts`). `send_data` 가 함수 없음이 아닌 오류로 잇따라 3번 실패하면 숫자 받기를 멈춘다.
- 3D 시뮬레이션: 57장은 동작(ch57.ts)이 미리 넣은 예시로 같은 kNN 을 돌린다. 58장은 입력 `inputs.aiLabel`(현장 모형의 손 · 휘파람을 누르면 잠깐 그 이름).
