/**
 * 항목 수가 바뀌는 블록(묶음 · 리스트 · 사전)이 함께 쓰는 [−][+] 장치.
 * 블록마다 다른 것은 "i 번째 칸을 어떻게 만드는가"뿐이라 ItemShape 로 받는다.
 * extraState: itemCount = 항목 수, rows = 코드에서 한 줄에 몇 개씩이었는지(코드 모양 보존용),
 * inline = 한 줄 리터럴, trailing = 마지막 항목 뒤 쉼표.
 */
import * as Blockly from "blockly";

export type ItemsState = { itemCount: number; rows?: number[]; inline?: boolean; trailing?: boolean };
export type ItemsBlock = Blockly.Block & { itemCount_: number; layout_: Omit<ItemsState, "itemCount">; updateShape_(): void };

export type ItemShape = {
  min: number;
  /** 처음 블록을 만들 때의 항목 수 */
  initial: number;
  /** 버튼을 붙일 입력을 만든다 (블록 머리) */
  header(block: Blockly.Block): Blockly.Input;
  add(block: Blockly.Block, i: number): void;
  remove(block: Blockly.Block, i: number): void;
  /** 항목 뒤에 늘 붙는 끝 칸 (묶음의 닫는 괄호) */
  tail?(block: Blockly.Block): void;
  /** 새 항목 칸에 끼워 둘 그림자 블록 (입력 이름 → 상태) */
  shadows(i: number): Record<string, Blockly.serialization.blocks.State>;
};

const icon = (path: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect x="0.5" y="0.5" width="15" height="15" rx="3" fill="#fff" stroke="#3a3a3a" stroke-opacity=".35"/><path d="${path}" stroke="#2b2b2b" stroke-width="1.8" stroke-linecap="round" fill="none"/></svg>`)}`;
const PLUS = icon("M8 4v8M4 8h8");
const MINUS = icon("M4 8h8");

/** 버튼으로 항목 수를 바꾼다. 되돌리기와 코드 갱신이 되도록 mutation 이벤트를 낸다 */
function resize(block: ItemsBlock, next: number, shape: ItemShape): void {
  if (block.isInFlyout || !block.isEditable() || next < shape.min) return;
  Blockly.Events.setGroup(true);
  try {
    const before = JSON.stringify(block.saveExtraState!());
    const grow = next > block.itemCount_;
    const added = block.itemCount_;
    block.itemCount_ = next;
    block.updateShape_();
    const after = JSON.stringify(block.saveExtraState!());
    const Change = Blockly.Events.get(Blockly.Events.BLOCK_CHANGE);
    Blockly.Events.fire(new Change(block, "mutation", null, before, after));
    if (grow) {
      for (const [name, state] of Object.entries(shape.shadows(added))) block.getInput(name)?.connection?.setShadowState(state);
      const svg = block as unknown as { initSvg?: () => void; render?: () => void };
      svg.initSvg?.();
      svg.render?.();
    }
  } finally {
    Blockly.Events.setGroup(false);
  }
}

const button = (src: string, alt: string, delta: number, shape: ItemShape) =>
  new Blockly.FieldImage(src, 16, 16, alt, (field) => {
    const block = field.getSourceBlock() as ItemsBlock | null;
    if (block) resize(block, block.itemCount_ + delta, shape);
  });

export function registerItemsMutator(name: string, shape: ItemShape): void {
  if (Blockly.Extensions.isRegistered(name)) return;
  const mixin = {
    saveExtraState(this: ItemsBlock): ItemsState {
      return { itemCount: this.itemCount_, ...this.layout_ };
    },
    loadExtraState(this: ItemsBlock, state: ItemsState): void {
      const { itemCount, ...layout } = state;
      this.itemCount_ = Math.max(shape.min, itemCount);
      this.layout_ = layout;
      this.updateShape_();
    },
    updateShape_(this: ItemsBlock & { shown_?: number }): void {
      const shown = this.shown_ ?? 0;
      if (shape.tail && this.getInput("TAIL")) this.removeInput("TAIL");
      for (let i = shown - 1; i >= this.itemCount_; i--) shape.remove(this, i);
      for (let i = shown; i < this.itemCount_; i++) shape.add(this, i);
      shape.tail?.(this);
      this.shown_ = this.itemCount_;
    },
  };
  Blockly.Extensions.registerMutator(name, mixin, function (this: Blockly.Block) {
    const block = this as ItemsBlock;
    block.itemCount_ = shape.initial;
    block.layout_ = {};
    shape.header(block).appendField(button(MINUS, "항목 빼기", -1, shape)).appendField(button(PLUS, "항목 더하기", 1, shape));
    block.updateShape_();
  });
}
