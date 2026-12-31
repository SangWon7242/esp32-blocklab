import { BIKE } from "@/track/world/roadScale";
import { Slab } from "../kit";
import { CyclePark } from "./Venue";
import { pair, seq } from "./everyday/kit";

// 한 차로의 중심과 이동 경로는 같은 좌표를 쓴다. 회전 구간에는 점선을 칠하지 않는다.
export function CyclePath({ loop = false }: { loop?: boolean }) {
  const centre = loop ? BIKE.centre : BIKE.lane;
  const half = BIKE.width / 2;
  return (
    <>
      <CyclePark />
      <Slab at={[0, centre]} size={[3000, BIKE.width]} color="#465e65" />
      {pair.map((k) => (
        <group key={k}>
          <Slab at={[0, centre + k * (half - 2)]} size={[3000, 4]} color="#a8aba4" y={0.52} />
          <Slab at={[0, centre + k * (half - 7)]} size={[3000, 2]} color="#f4f3de" y={0.55} />
          {[-144, 168].map((x) => (
            <group
              key={x}
              position={[x, 0, centre + k * BIKE.lane]}
              rotation={[0, (loop ? k : -k) < 0 ? Math.PI : 0, 0]}
            >
              <Slab at={[0, 0]} size={[21, 2]} y={0.58} color="#eeeede" />
              {pair.map((d) => (
                <Slab key={d} at={[7, 3 * d]} size={[10, 2]} y={0.58} color="#eeeede" rotY={d * 0.68} />
              ))}
            </group>
          ))}
        </group>
      ))}
      {seq(41).map(
        (i) =>
          (!loop || i === 20 || i === 21 || i < 18 || i > 23) && (
            <Slab key={i} size={[26, 2]} at={[(i - 20) * 64, centre]} color="#f6da82" y={0.56} />
          ),
      )}
    </>
  );
}
