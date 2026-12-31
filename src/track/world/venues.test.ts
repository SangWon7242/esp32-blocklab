import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("현장 배경 8종은 외부 파일 없이 개별 메시로 불러올 수 있다", () => {
  const file = readFileSync("public/blocklab/models/venues.glb");
  expect(file.toString("ascii", 0, 4)).toBe("glTF");
  expect(file.readUInt32LE(8)).toBe(file.length);
  const glb = JSON.parse(file.toString("utf8", 20, 20 + file.readUInt32LE(12)));
  expect(glb.buffers).toEqual([{ byteLength: expect.any(Number) }]);
  const names = ["Security", "Science", "Playroom", "Stacks", "Archive", "Council", "Parcel", "Skyline"];
  for (const name of names) {
    const node = glb.nodes.find((item: { name: string }) => item.name === name);
    expect(glb.meshes[node?.mesh]?.primitives.length, name).toBeGreaterThan(0);
  }
});
