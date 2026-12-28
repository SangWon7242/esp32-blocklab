import { useEffect, useMemo, type ComponentProps } from "react";
import * as THREE from "three";
import * as base from "../../../track/wiring3d/shapes";
import { canvasTexture } from "../../../track/wiring3d/materials";
import { mat } from "../../kit";
import type { Pos } from "./kit";

/* 월드에서 쓰는 모양 (track/wiring3d/shapes): 색 c 만 적으면 나눠 쓰는 재질을 붙인다 */
type Skinned<P> = Omit<P, "m"> & { c?: string; m?: THREE.Material };
const skin = (c = "#ffffff", m?: THREE.Material) => m ?? mat(c);
export type Piece = base.Piece;
/** 모서리가 둥근 상자 (이불 · 쿠션 · 빵 · 여행 가방) */
export const Soft = ({ c, m, ...rest }: Skinned<ComponentProps<typeof base.Soft>>) => <base.Soft {...rest} m={skin(c, m)} />;
/** 돌려 깎은 모양 (컵 · 갓 · 받침) */
export const Turn = ({ c, m, ...rest }: Skinned<ComponentProps<typeof base.Turn>>) => <base.Turn {...rest} m={skin(c, m)} />;
/** 같은 색 상자 묶음 (책 · 살 · 선반) */
export const Bunch = ({ c, m, ...rest }: Skinned<ComponentProps<typeof base.Bunch>>) => <base.Bunch {...rest} m={skin(c, m)} />;
/** 옆모습을 민 판 */
export const Cut = ({ c, m, ...rest }: Skinned<ComponentProps<typeof base.Cut>>) => <base.Cut {...rest} m={skin(c, m)} />;

/** 그림을 그린 판 (빛을 받는 종이). onMaterial 을 주면 스스로 빛나는 화면이 되고, 처음에는 꺼져 있다 (color 로 밝힌다) */
export function Painted({ p, w, h, paint, rot, onMaterial }: { p: Pos; w: number; h: number; paint: (g: CanvasRenderingContext2D, w: number, h: number) => void; rot?: Pos; onMaterial?: (m: THREE.MeshBasicMaterial) => void }) {
  const [tex, m] = useMemo(() => {
    const t = canvasTexture(768, (768 * h) / w, paint);
    const x = onMaterial ? new THREE.MeshBasicMaterial({ map: t, color: "#000000" }) : new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 });
    x.userData.outlineParameters = { visible: false };
    return [t, x];
    // 그림은 처음 한 번만 그린다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, h]);
  useEffect(() => {
    if (m instanceof THREE.MeshBasicMaterial) onMaterial?.(m);
    return () => { tex.dispose(); m.dispose(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tex, m]);
  return <mesh position={p} rotation={rot} material={m} receiveShadow raycast={() => null}><planeGeometry args={[w, h]} /></mesh>;
}
