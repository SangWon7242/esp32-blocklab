import * as Blockly from "blockly";

/*
 * 변수 칸(field_variable) 메뉴: Blockly 기본은 "'x' 변수 이름 바꾸기" 하나뿐이라, 블록 하나에서 이름을 바꾸면
 * 같은 이름을 쓰는 다른 블록(복사한 "핀 26 … ddd 이름 붙이기" 블록 둘 등)까지 모두 바뀌어 학생이 헷갈렸다.
 * 메뉴를 셋으로 나눈다:
 *   - 있는 이름 고르기 (그대로)
 *   - "이 블록만 새 이름으로…" → 이름 창에서 받은 이름의 변수를 찾거나 만들어 **이 칸에만** 넣는다
 *   - "모든 블록에서 'x' 이름 바꾸기…" → Blockly 기본 이름 바꾸기 (이 이름을 쓰는 모든 블록)
 * 이름 창은 Blockly.dialog.prompt 라서 작업판이 단 namePrompt 의 파이썬 이름 검사를 그대로 거친다.
 */

export const NEW_NAME_ID = "NEW_NAME_THIS_BLOCK_ID";
export const NEW_NAME_LABEL = "이 블록만 새 이름으로…";
export const NEW_NAME_TITLE = "이 블록에 붙일 새 이름:";
/** Blockly.Msg.RENAME_VARIABLE 을 이 문구로 바꾼다 (%1 = 지금 이름) */
export const RENAME_ALL_LABEL = "모든 블록에서 '%1' 이름 바꾸기…";

type MenuItemLike = { getValue(): unknown };
type SelectFn = (this: Blockly.FieldVariable, menu: unknown, item: MenuItemLike) => void;

let installed = false;

/** 변수 칸 메뉴를 바꾼다. registerBlocks() 안에서 한 번 (블록을 만들기 전에 — 칸이 만들 때 메뉴 함수를 잡아 둔다) */
export function installVariableFieldMenu(): void {
  if (installed) return;
  installed = true;
  Blockly.Msg.RENAME_VARIABLE = RENAME_ALL_LABEL;

  const field = Blockly.FieldVariable as unknown as { dropdownCreate: (this: Blockly.FieldVariable) => Blockly.MenuOption[] };
  const originalCreate = field.dropdownCreate;
  field.dropdownCreate = function (this: Blockly.FieldVariable) {
    const options = originalCreate.call(this);
    const at = options.findIndex((o) => Array.isArray(o) && o[1] === "RENAME_VARIABLE_ID");
    options.splice(at < 0 ? options.length : at, 0, [NEW_NAME_LABEL, NEW_NAME_ID]);
    return options;
  };

  const proto = Blockly.FieldVariable.prototype as unknown as { onItemSelected_: SelectFn };
  const originalSelect = proto.onItemSelected_;
  proto.onItemSelected_ = function (this: Blockly.FieldVariable, menu, item) {
    if (item.getValue() !== NEW_NAME_ID) return originalSelect.call(this, menu, item);
    const block = this.getSourceBlock();
    if (!block || block.isDeadOrDying()) return;
    const current = this.getVariable();
    Blockly.dialog.prompt(NEW_NAME_TITLE, "", (answer) => {
      const name = answer?.trim();
      if (!name || block.isDeadOrDying()) return;
      setOwnName(this, name, current?.getType() ?? "");
    });
  };
}

/** 이 칸 하나에만 name 변수를 넣는다 (없으면 만든다). 되돌리기 한 번에 함께 되돌아가게 한 묶음으로 */
export function setOwnName(field: Blockly.FieldVariable, name: string, type = ""): void {
  const block = field.getSourceBlock();
  if (!block) return;
  const map = block.workspace.getVariableMap();
  const group = Blockly.Events.getGroup();
  if (!group) Blockly.Events.setGroup(true);
  try {
    const variable = map.getVariable(name, type) ?? map.createVariable(name, type);
    field.setValue(variable.getId());
  } finally {
    if (!group) Blockly.Events.setGroup(false);
  }
}
