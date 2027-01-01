import { memo } from "react";

const mint = "#65f6d0",
  ice = "#ecfaff",
  sun = "#ffce69",
  coral = "#ff726c",
  ink = "#09142b";
const colors = [mint, sun, coral, "#ba9aff"];
const seq = (n: number) => Array.from({ length: n }, (_, i) => i);

function Text({
  x = 500,
  y,
  size = 32,
  color = ice,
  children,
}: {
  x?: number;
  y: number;
  size?: number;
  color?: string;
  children: React.ReactNode;
}) {
  return (
    <text x={x} y={y} fontSize={size} fill={color} textAnchor="middle">
      {children}
    </text>
  );
}

// 매 프레임 다시 만들지 않는 야경. 좌표계는 OLED와 같은 2:1 비율.
const Skyline = memo(function Skyline({ city }: { city: boolean }) {
  return (
    <>
      <defs>
        <linearGradient id="oaSky" x2="0" y2="1">
          <stop stopColor="#0b1330" />
          <stop offset=".62" stopColor={city ? "#653988" : "#222b61"} />
          <stop offset="1" stopColor={city ? "#ff9267" : "#184b65"} />
        </linearGradient>
        <pattern id="oaWindows" width="24" height="24" patternUnits="userSpaceOnUse">
          <rect x="5" y="4" width="10" height="6" fill="#c7acff" opacity=".35" />
        </pattern>
      </defs>
      <rect width="1000" height="500" rx="22" fill="url(#oaSky)" />
      {seq(87).map((i) => (
        <circle
          key={i}
          cx={18 + ((i * 337) % 961)}
          cy={14 + ((i * i * 71) % 337)}
          r={i % 8 === 1 ? 2 : 1}
          fill={ice}
          opacity={0.32 + (i % 5) * 0.12}
        />
      ))}
      <circle cx="824" cy="165" r="98" fill="#ffa7a1" opacity=".1" />
      <circle cx="824" cy="165" r="81" fill={city ? "#ffcd91" : "#6379ca"} />
      {city ? (
        <>
          {seq(24).map((i) => {
            const y = 226 + ((i * 79) % 126);
            return (
              <g key={i}>
                <rect x={i * 42} y={y} width="43" height={430 - y} fill="#422f67" />
                <rect x={i * 42} y={y} width="42" height={430 - y} fill="url(#oaWindows)" />
              </g>
            );
          })}
          {seq(13).map((i) => {
            const y = 274 + ((i * 43) % 98);
            return (
              <g key={i} fill="#201f49">
                <rect x={i * 80} y={y} width="82" height={430 - y} />
                <path d={`M${i * 80 + 22} ${y} v-27 h4 v27`} />
                <rect x={i * 80 + 20} y={y - 30} width="8" height="6" fill={coral} />
              </g>
            );
          })}
          <path d="M0 418H1000V500H0Z" fill={ink} />
          <path d="M0 418H1000" stroke={mint} strokeWidth="6" />
          {seq(16).map((i) => (
            <path key={i} d={`M${i * 62.5} 427v62h54v-62z`} fill="#1a2648" />
          ))}
        </>
      ) : (
        <>
          <ellipse
            fill="none"
            stroke="#93ceef"
            strokeWidth="8"
            rx="137"
            ry="19"
            cx="824"
            cy="165"
            transform="rotate(-23 824 165)"
          />
          <path d="M0 482Q500 270 1000 482V500H0" fill="#297893" opacity=".6" />
        </>
      )}
    </>
  );
});

function Pilot({ x, y, hit = false }: { x: number; y: number; hit?: boolean }) {
  return (
    <g
      className="oa-slide"
      style={{ transform: `translate(${x}px,${y}px)` }}
      stroke={ink}
      strokeWidth="3"
      strokeLinejoin="round"
    >
      <path d="M-24 -32h45v24h-45z" fill={sun} />
      <path d="M-13 -27h26v23H6v-7H-6v7h-9z" fill={hit ? coral : mint} />
      <rect x="-21" y="-54" width="42" height="34" rx="13" fill={ice} />
      <rect x="-12" y="-47" width="31" height="19" rx="8" fill="#154060" />
      <path d="M-6 -42h14" stroke={mint} />
      <path d="M-17 -4h12m10 0h12" strokeWidth="6" stroke={ice} />
    </g>
  );
}

function Orbit({ rows }: { rows: string[] }) {
  const score = rows[0]?.slice(9).trim();
  return (
    <>
      <Skyline city={false} />
      <g className="oa-orbit-title">
        <Text x={138} y={163} size={21} color={mint}>
          ORBIT • 41
        </Text>
        <Text x={138} y={207} size={29}>
          낙하물 피하기
        </Text>
      </g>
      <g className="oa-orbit-score">
        {score && (
          <>
            <Text x={856} y={267} size={23}>
              SCORE
            </Text>
            <Text x={856} y={328} size={57} color={sun}>
              {score}
            </Text>
          </>
        )}
      </g>
      {seq(5).map((i) => (
        <g key={i}>
          <rect x={268 + i * 94} y="18" width="88" height="464" rx="15" fill={ink} opacity=".78" stroke="#5e76a3" />
          <rect x={276 + i * 94} y="466" width="72" height="6" fill={mint} rx="3" />
          {seq(5).map((j) => {
            const cell = rows[j]?.[i * 2];
            return (
              <g transform={`translate(${312 + i * 94} ${67 + j * 92})`} key={j}>
                {cell === "#" || cell === "X" ? (
                  <>
                    <path fill={coral} d="M-22 -16L-20 -49L-7 -30L0 -58L12 -29L20 -42L22 -12Z" />
                    <path fill="#b54b57" stroke="#ffb670" strokeWidth="4" d="M-25 -9L-8 -26L18 -21L28 3L10 28L-17 21Z" />
                    <circle r="7" fill="#71384b" />
                    <circle cx="12" cy="-10" r="4" fill={sun} />
                  </>
                ) : (
                  <circle r="2" fill="#455a7f" />
                )}
              </g>
            );
          })}
        </g>
      ))}
      {rows[4] && /[@X]/.test(rows[4]) && (
        <Pilot x={312 + 47 * rows[4].search(/[@X]/)} y={461} hit={rows[4].includes("X")} />
      )}
    </>
  );
}

function Runner({ rows }: { rows: string[] }) {
  const ground = rows[4] ?? "";
  const y = rows.findIndex((row) => row.includes("@"));
  return (
    <>
      <Skyline city />
      <Text y={72} size={24} color={mint}>
        SKYLINE • 42
      </Text>
      <Text y={143} size={56}>
        {rows[0]?.trim() || "옥상 달리기"}
      </Text>
      {!rows[0] && (
        <g className="oa-pulse">
          <Text y={198} size={28} color={sun}>
            SPACE · 출발 / 점프
          </Text>
        </g>
      )}
      {ground.split("").map((cell, i) =>
        cell === "#" ? (
          <g key={i} transform={`translate(${i * 62.5 + 3} 363)`}>
            <rect width="56" height="52" rx="5" fill="#c94349" stroke="#ffb169" strokeWidth="4" />
            <path d="M0 17h56M0 36h56M28 0v17m0 19v16M12 17v19m32-19v19" stroke="#ff956c" strokeWidth="4" />
          </g>
        ) : null,
      )}
      <Pilot x={94} y={415 - (y === 2 ? 125 : y === 3 ? 76 : 0)} />
    </>
  );
}

function Rhythm({ rows, beat }: { rows: string[]; beat: number }) {
  const note = Number(rows[0].split(" ")[1]) - 1;
  return (
    <>
      <g className="oa-beat-title">
        <Text x={161} y={198} size={28} color={mint}>
          PULSE • 48
        </Text>
        <Text x={161} y={264} size={54}>
          {rows[0]}
        </Text>
      </g>
      <g className="oa-beat-score">
        {rows.slice(1).map((s, i) => (
          <Text key={i} x={850} y={176 + i * 65} color={i === 1 ? sun : ice}>
            {s}
          </Text>
        ))}
      </g>
      {colors.map((c, i) => (
        <g key={i} data-pad={i} transform={`translate(${322 + i * 93} 0)`}>
          <rect
            x="0"
            y="14"
            width="82"
            height="467"
            rx="18"
            fill="#111e39"
            stroke={i === note ? c : "#34425e"}
            strokeWidth="2"
          />
          {seq(8).map((j) => (
            <rect key={j} x="9" y={40 + j * 52} width="64" height="4" rx="2" fill="#283954" />
          ))}
          <rect x="3" y="380" width="76" height="48" rx="8" fill={c} opacity=".25" stroke={c} strokeWidth="4" />
          {i === note && beat >= 0 && <rect x="4" y={386 - beat * 52} rx="8" width="74" height="36" fill={c} />}
          <Text y={467} x={41} color={c}>
            {i + 1}
          </Text>
        </g>
      ))}
    </>
  );
}

function Chick({ rows }: { rows: string[] }) {
  const state = rows[0]?.split(":")[1]?.trim(),
    bad = state === "BAD",
    happy = state === "SMILE";
  return (
    <>
      <rect width="1000" y="-116" height="732" rx="22" fill="#153648" />
      <path d="M0 412Q280 263 548 392T1000 375V500H0" fill="#206157" />
      <path d="M0 432Q215 354 550 442T1000 410V500H0" fill="#2f8065" />

      <g className="oa-pet">
        <ellipse cx="344" cy="420" rx="153" ry="23" fill="#103d42" />
        <circle cx="340" cy="270" r="148" fill={sun} />
        <path d="M345 145q-58 -86 -16 -84l23 47q46 -72 45 -22l-31 55" fill={sun} />
        {[279, 401].map((x) => (
          <g key={x}>
            <path
              d={`M${x - 17} 239q17 ${happy ? -44 : bad ? 40 : 0} 34 0`}
              stroke={ink}
              strokeWidth="13"
              strokeLinecap="round"
              fill="none"
            />
            <ellipse cx={x} cy="273" rx="25" ry="10" fill="#ff9770" />
          </g>
        ))}
        <path d="M303 276L340 252L377 276L340 308Z" fill="#ed7b36" />
      </g>
      <g className="oa-pet-info">
        <Text x={716} y={202} size={44} color={mint}>
          {state || "병아리 돌봄"}
        </Text>
        <Text x={716} y={270}>
          {rows[1]}
        </Text>
        <Text x={716} y={326}>
          {rows[2]}
        </Text>
      </g>
    </>
  );
}

export function ArcadeArt({ id, lines, beat, raw }: { id: string; lines: string[]; beat: number; raw: boolean }) {
  const rows = lines.map((s) => s.trim()).filter(Boolean);
  const first = rows[0] ?? "";
  const ended = first === "END" || first === "GAME OVER";
  const size = Math.min(
    76,
    Math.floor(420 / Math.max(1, lines.length)),
    ...lines.map((row) => 1400 / Math.max(1, row.length)),
  );
  if (!raw) {
    if (id === "30" && rows.some((s) => s.startsWith(">")))
      return (
        <>
          <Text y={86} color={mint} size={25}>
            SELECT • 30
          </Text>
          {rows.map((s, i) => {
            const chosen = s.startsWith(">");
            return (
              <g key={i}>
                <rect x={175} y={125 + i * 110} width={650} height={93} rx={18} fill={chosen ? mint : "#192845"} />
                <Text y={185 + i * 110} size={40} color={chosen ? ink : ice}>
                  {s}
                </Text>
              </g>
            );
          })}
        </>
      );
    if (id === "30" && first === "DICE" && /^[1-6]$/.test(rows[1])) {
      const n = Number(rows[1]);
      return (
        <>
          <Text y={74} color={mint}>
            DICE • 30
          </Text>
          <rect x="380" y="116" width="240" height="240" rx="45" fill={ice} />
          {[
            [0, 0, n % 2],
            [-66, -66, n >= 2],
            [66, 66, n >= 2],
            [66, -66, n >= 4],
            [-66, 66, n >= 4],
            [-66, 0, n === 6],
            [66, 0, n === 6],
          ].map(([x, y, show], i) =>
            show ? <circle key={i} cx={500 + Number(x)} cy={236 + Number(y)} r="19" fill={ink} /> : null,
          )}
          <Text y={438}>{rows[2]}</Text>
        </>
      );
    }
    if (id === "35" && ["WIN", "FAIL", "HAMMER"].includes(first))
      return (
        <>
          <rect width="1000" height="500" rx="18" fill="#221947" />
          {seq(13).map((i) => (
            <circle key={i} cx={68 + 72 * i} cy={47} r="9" fill={i % 2 ? sun : mint} />
          ))}
          <ellipse cx="297" cy="400" rx="159" ry="29" fill={ink} />
          <rect x="180" y="344" width="230" height="55" rx="18" fill="#6749b7" />
          <rect x="209" y="312" width="172" height="47" rx="23" fill={coral} />
          <g
            className="oa-hammer"
            style={{ transform: "rotate(" + (first === "WIN" ? 0 : first === "FAIL" ? 16 : 29) + "deg)" }}
          >
            <rect x="280" y="220" width="266" height="29" rx="14" fill={sun} />
            <rect x="233" y="160" width="120" height="149" rx="18" fill={mint} />
            <rect x="220" y="175" width="146" height="25" rx="11" fill={ice} />
          </g>
          <Text x={735} y={225} size={57} color={first === "WIN" ? sun : ice}>
            {first}
          </Text>
          <Text x={735} y={294} color={mint}>
            {rows[1]}
          </Text>
        </>
      );
    if ((id === "41" || id === "42" || id === "36") && ended)
      return (
        <>
          <Skyline city={id === "42"} />
          <Text y={212} size={77} color={sun}>
            GAME OVER
          </Text>
          <Text y={302} size={49}>
            {rows[1]}
          </Text>
        </>
      );
    if (id === "41" && lines[4]?.match(/[@X]/)) return <Orbit rows={lines} />;
    if (id === "42" && (lines[4]?.includes("_") || first === "PRESS START")) return <Runner rows={lines} />;
    if (id === "48" && /^PRESS [1-4]$/.test(first)) return <Rhythm rows={rows} beat={beat} />;
    if (id === "43" && /^(S:|You Like Chick)/.test(first)) return <Chick rows={rows} />;
    if (id === "36" && (!first || ["A", "B", "C", "OK", "PRESS START"].includes(first)))
      return (
        <>
          <Text y={89} color={mint} size={24}>
            MEMORY • 36
          </Text>
          <Text y={157} size={43}>
            {first === "PRESS START" ? "순서를 기억하세요" : first === "OK" ? "정답!" : "기억 훈련"}
          </Text>
          {["A", "B", "C"].map((letter, i) => (
            <g key={i} data-pad={i + 1}>
              <rect
                x={147 + 244 * i}
                y="216"
                width="218"
                height="203"
                rx="36"
                fill={first === letter ? colors[i] : "#15223e"}
                stroke={colors[i]}
                strokeWidth="4"
              />
              <Text x={256 + 244 * i} y={350} size={96} color={first === letter ? ink : colors[i]}>
                {letter}
              </Text>
            </g>
          ))}
        </>
      );
  }
  return (
    <>
      <rect x="3" y="3" width="994" height="494" rx="20" fill="#030c19" stroke="#214059" strokeWidth="4" />
      {lines.map((row, i) => (
        <Text
          key={i}
          size={size}
          y={250 + (i - (lines.length - 1) / 2) * size * 1.15 + size * 0.31}
          color={row.trim().startsWith(">") ? sun : mint}
        >
          {row}
        </Text>
      ))}
    </>
  );
}
