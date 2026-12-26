import type { WorldId } from "@/track/world/registry";
import type { WorldDef } from "../api";

/* 월드 장면은 들어갈 때만 받는다 (월드마다 따로 묶인다) */
const LOADERS: Record<WorldId, () => Promise<{ default: WorldDef }>> = {
  "lighthouse": () => import("./lighthouse"),
  "store-door": () => import("./storeDoor"),
  "classroom-blind": () => import("./classroomBlind"),
  "parking-gate": () => import("./parkingGate"),
  "fire-alarm": () => import("./fireAlarm"),
};

const loaded = new Map<WorldId, WorldDef>();

export async function loadWorld(id: WorldId): Promise<WorldDef> {
  const hit = loaded.get(id);
  if (hit) return hit;
  const def = (await LOADERS[id]()).default;
  loaded.set(id, def);
  return def;
}
