/**
 * 함수 블록(Blockly 내장)에 두 가지를 더한다.
 * - 정의: 매개변수 기본값 (def f(melody, tempo=0.15)). 기본값이 있는 매개변수마다 "tempo 의 기본값 [ ]" 칸이 생긴다.
 *   extraState.defaults = 기본값이 있는 매개변수의 변수 id (이름을 바꿔도 따라간다). 칸 이름은 DEF_<id>.
 * - 호출: 이름 붙여 넘기기 (f(x, tempo=0.1)) 와 기본값이 있는 칸 비워 두기.
 *   extraState.kw = 이름 붙여 넘기는 매개변수 번호, optional = 기본값이 있어 비워도 되는 번호 (검사가 본다).
 * 블록 오른쪽 클릭 메뉴로 켜고 끈다.
 */
import * as Blockly from "blockly";

type Menu = (Blockly.ContextMenuRegistry.ContextMenuOption | Blockly.ContextMenuRegistry.LegacyContextMenuOption)[];
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- Blockly 내장 블록의 정의 객체에는 형식이 없다

export type DefBlock = Blockly.Block & { defaults_?: Set<string> };
export type CallBlock = Blockly.Block & { keywords_?: Set<number>; arguments_: string[]; getProcedureCall(): string };

export const defaultInput = (varId: string) => `DEF_${varId}`;

/** 정의 블록에서 기본값이 있는 매개변수 번호 */
export function defaultIndexes(def: Blockly.Block | null): number[] {
  const set = (def as DefBlock | null)?.defaults_;
  return set ? def!.getVarModels().flatMap((v, i) => (set.has(v.getId()) ? [i] : [])) : [];
}

function fireMutation(block: Blockly.Block, change: () => void): void {
  Blockly.Events.setGroup(true);
  try {
    const before = JSON.stringify(block.saveExtraState!());
    change();
    const after = JSON.stringify(block.saveExtraState!());
    const Change = Blockly.Events.get(Blockly.Events.BLOCK_CHANGE);
    Blockly.Events.fire(new Change(block, "mutation", null, before, after));
  } finally {
    Blockly.Events.setGroup(false);
  }
}

/** defaults_ 와 매개변수에 맞게 기본값 칸을 다시 놓는다 (몸통 위, 매개변수 순서대로) */
function syncDefaults(block: DefBlock): void {
  const wanted = block.defaults_ ?? new Set<string>();
  const params = block.getVarModels();
  const names = new Set(params.filter((v) => wanted.has(v.getId())).map((v) => defaultInput(v.getId())));
  for (const input of [...block.inputList]) if (input.name.startsWith("DEF_") && !names.has(input.name)) block.removeInput(input.name);
  for (const v of params) {
    if (!wanted.has(v.getId())) continue;
    const name = defaultInput(v.getId());
    const label = `${v.getName()} 의 기본값`;
    if (block.getInput(name)) block.getField(`L_${name}`)?.setValue(label);
    else block.appendValueInput(name).setAlign(Blockly.inputs.Align.RIGHT).appendField(new Blockly.FieldLabel(label), `L_${name}`);
    const before = block.getInput("STACK") ? "STACK" : block.getInput("RETURN") ? "RETURN" : null;
    if (before) block.moveInputBefore(name, before);
  }
}

function extendDefinition(type: string): void {
  const def = Blockly.Blocks[type] as Any;
  const { saveExtraState, loadExtraState, updateParams_, customContextMenu } = def;
  def.saveExtraState = function (this: DefBlock, ...args: unknown[]) {
    const state = saveExtraState.apply(this, args) ?? {};
    const ids = this.getVarModels().map((v) => v.getId()).filter((id) => this.defaults_?.has(id));
    if (ids.length) state.defaults = ids;
    return Object.keys(state).length ? state : null;
  };
  def.loadExtraState = function (this: DefBlock, state: Any) {
    this.defaults_ = new Set(state?.defaults ?? []);
    loadExtraState.call(this, state);
    syncDefaults(this);
  };
  // 매개변수를 더하고 빼고 이름을 바꿀 때마다 Blockly 가 부르는 곳
  def.updateParams_ = function (this: DefBlock) {
    updateParams_.call(this);
    syncDefaults(this);
  };
  def.customContextMenu = function (this: DefBlock, options: Menu) {
    customContextMenu?.call(this, options);
    if (this.isInFlyout || !this.isEditable()) return;
    for (const v of this.getVarModels()) {
      const on = !!this.defaults_?.has(v.getId());
      options.push({
        enabled: true,
        text: on ? `${v.getName()} 의 기본값 빼기` : `${v.getName()} 에 기본값 넣기`,
        callback: () => fireMutation(this, () => {
          this.defaults_ ??= new Set();
          if (on) this.defaults_.delete(v.getId());
          else this.defaults_.add(v.getId());
          syncDefaults(this);
          if (!on) this.getInput(defaultInput(v.getId()))?.connection?.setShadowState({ type: "math_number", fields: { NUM: 0 } });
        }),
      });
    }
  };
}

/** 이름 붙여 넘기는 칸의 이름표에 = 를 붙인다 */
function relabel(block: CallBlock): void {
  block.arguments_.forEach((name, i) => {
    const field = block.getField(`ARGNAME${i}`);
    if (!field) return;
    const Events = Blockly.Events;
    Events.disable();
    try {
      field.setValue(block.keywords_?.has(i) ? `${name} =` : name);
    } finally {
      Events.enable();
    }
  });
}

function extendCall(type: string): void {
  const call = Blockly.Blocks[type] as Any;
  const { saveExtraState, loadExtraState, updateShape_, customContextMenu } = call;
  call.saveExtraState = function (this: CallBlock, ...args: unknown[]) {
    const state = saveExtraState.apply(this, args);
    const kw = [...(this.keywords_ ?? [])].filter((i) => i < this.arguments_.length).sort((a, b) => a - b);
    if (kw.length) state.kw = kw;
    const optional = defaultIndexes(Blockly.Procedures.getDefinition(this.getProcedureCall(), this.workspace));
    if (optional.length) state.optional = optional;
    return state;
  };
  call.loadExtraState = function (this: CallBlock, state: Any) {
    this.keywords_ = new Set(state?.kw ?? []);
    loadExtraState.call(this, state);
    relabel(this);
  };
  call.updateShape_ = function (this: CallBlock) {
    updateShape_.call(this);
    relabel(this);
  };
  call.customContextMenu = function (this: CallBlock, options: Menu) {
    customContextMenu?.call(this, options);
    if (this.isInFlyout || !this.isEditable()) return;
    this.arguments_.forEach((name, i) => {
      const on = !!this.keywords_?.has(i);
      options.push({
        enabled: true,
        text: on ? `${name} 순서대로 넘기기` : `${name} 이름 붙여 넘기기 (${name}=값)`,
        callback: () => fireMutation(this, () => {
          this.keywords_ ??= new Set();
          if (on) this.keywords_.delete(i);
          else this.keywords_.add(i);
          relabel(this);
        }),
      });
    });
  };
}

export function extendProcedureBlocks(): void {
  for (const type of ["procedures_defnoreturn", "procedures_defreturn"]) extendDefinition(type);
  for (const type of ["procedures_callnoreturn", "procedures_callreturn"]) extendCall(type);
}
