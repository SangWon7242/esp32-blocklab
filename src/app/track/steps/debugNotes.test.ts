import { describe, expect, it } from "vitest";
import { withoutStartNotes } from "./DebugStep";

describe("withoutStartNotes", () => {
  it("처음 증상 코드에도 있던 '준비만 하고 안 썼어요' 주의는 뺀다", () => {
    const start = "trig = Pin(13, Pin.OUT)\necho = Pin(14, Pin.IN)\n";
    const notes = ["trig 는 준비만 하고 쓰지 않았어요. 이 장치가 필요한가요?", "echo 는 준비만 하고 쓰지 않았어요. 이 장치가 필요한가요?", "led 는 준비만 하고 쓰지 않았어요. 이 장치가 필요한가요?"];
    expect(withoutStartNotes(notes, start)).toEqual(["led 는 준비만 하고 쓰지 않았어요. 이 장치가 필요한가요?"]);
  });
});
