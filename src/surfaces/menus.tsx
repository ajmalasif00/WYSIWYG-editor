"use client";
import { DropdownMenu } from "radix-ui";
import type { LucideIcon } from "lucide-react";
import { formatShortcut, getCommand, insertMenu, type AnyCommand } from "@/registry";
import {
  BULLET_STYLES,
  COLOR_LABELS,
  COLOR_NAMES,
  FONT_SIZES,
  LINE_SPACINGS,
  NUMBER_STYLES,
  type ColorName,
} from "@/editor/palette";
import { useCompose } from "./core/context";
import { runFromSurface } from "./core/run";
import type { ToolbarState } from "./core/state";
import { CommandItem, MenuLabel, MenuRow, MenuSeparator, SubMenu } from "./core/ui";

/** Shared menu bodies. Each reads names and actions from the registry only. */

type ItemsProps = {
  state: ToolbarState;
  anchor?: () => Element | null;
  container?: HTMLElement | null;
};

function useRun(anchor?: () => Element | null) {
  const ctx = useCompose();
  return (cmd: AnyCommand | string, args?: unknown) =>
    runFromSurface(ctx, cmd, { args, anchor: anchor?.() });
}

export const BLOCK_TYPE_IDS = ["paragraph", "heading1", "heading2", "heading3"] as const;

export function BlockTypeItems({ state, anchor }: ItemsProps) {
  const run = useRun(anchor);
  return (
    <DropdownMenu.RadioGroup value={state.blockType}>
      {BLOCK_TYPE_IDS.map((id) => {
        const c = getCommand(id);
        return (
          <DropdownMenu.RadioItem key={id} value={id} className="cx-item" onSelect={() => run(c)}>
            <MenuRow
              icon={c.icon}
              label={c.label}
              hint={c.shortcut && formatShortcut(c.shortcut)}
              checked={state.blockType === id}
            />
          </DropdownMenu.RadioItem>
        );
      })}
    </DropdownMenu.RadioGroup>
  );
}

export function FontSizeItems({ state, anchor }: ItemsProps) {
  const run = useRun(anchor);
  const value = state.fontSize ? String(state.fontSize) : "default";
  return (
    <DropdownMenu.RadioGroup value={value}>
      <DropdownMenu.RadioItem
        value="default"
        className="cx-item"
        onSelect={() => run("fontSize", { size: null })}
      >
        <MenuRow label="Default" checked={value === "default"} />
      </DropdownMenu.RadioItem>
      {FONT_SIZES.map((n) => (
        <DropdownMenu.RadioItem
          key={n}
          value={String(n)}
          className="cx-item"
          onSelect={() => run("fontSize", { size: n })}
        >
          <MenuRow label={`${n} px`} checked={value === String(n)} />
        </DropdownMenu.RadioItem>
      ))}
    </DropdownMenu.RadioGroup>
  );
}

export function ColorItems({
  state,
  kind,
  anchor,
}: ItemsProps & { kind: "textColor" | "highlight" }) {
  const run = useRun(anchor);
  const current = kind === "textColor" ? state.textColor : state.highlight;
  const value = current ?? "none";
  return (
    <DropdownMenu.RadioGroup value={value}>
      <DropdownMenu.RadioItem
        value="none"
        className="cx-item"
        onSelect={() => run(kind, { color: null })}
      >
        <MenuRow
          label={kind === "textColor" ? "Default colour" : "No highlight"}
          checked={value === "none"}
        >
          <span className="cx-swatch" aria-hidden style={{ color: "var(--compose-fg)" }}>
            A
          </span>
        </MenuRow>
      </DropdownMenu.RadioItem>
      {COLOR_NAMES.map((c: ColorName) => (
        <DropdownMenu.RadioItem
          key={c}
          value={c}
          className="cx-item"
          onSelect={() => run(kind, { color: c })}
        >
          <MenuRow label={COLOR_LABELS[c]} checked={value === c}>
            <span
              className="cx-swatch"
              aria-hidden
              style={
                kind === "textColor"
                  ? { color: `var(--compose-text-${c})` }
                  : { background: `var(--compose-hl-${c})`, color: "var(--compose-fg)" }
              }
            >
              A
            </span>
          </MenuRow>
        </DropdownMenu.RadioItem>
      ))}
    </DropdownMenu.RadioGroup>
  );
}

export const MORE_TEXT_IDS = [
  "inlineCode",
  "superscript",
  "subscript",
  "keyboardInput",
  "clearFormatting",
] as const;

export function CommandItems({
  ids,
  state,
  anchor,
  onPick,
}: ItemsProps & { ids: readonly string[]; onPick?: (c: AnyCommand) => void }) {
  const run = useRun(anchor);
  return (
    <>
      {ids.map((id) => {
        const c = getCommand(id);
        return (
          <CommandItem
            key={id}
            cmd={c}
            active={state.active[id]}
            disabled={state.enabled[id] === false || !state.editable}
            onSelect={() => (onPick ? onPick(c) : run(c))}
          />
        );
      })}
    </>
  );
}

export const ALIGN_IDS = ["alignLeft", "alignCenter", "alignRight", "alignJustify"] as const;
export const LIST_IDS = ["bulletList", "numberedList", "checklist", "toggleList"] as const;
export const INDENT_IDS = ["indent", "outdent"] as const;

const STYLE_LABELS: Record<string, string> = {
  disc: "Disc",
  circle: "Circle",
  square: "Square",
  decimal: "1, 2, 3",
  "lower-alpha": "a, b, c",
  "upper-alpha": "A, B, C",
  "lower-roman": "i, ii, iii",
  "upper-roman": "I, II, III",
};

export function ListItems({ state, anchor, container }: ItemsProps) {
  const run = useRun(anchor);
  const styles = state.inList === "orderedList" ? NUMBER_STYLES : BULLET_STYLES;
  const listStyle = getCommand("listStyle");
  return (
    <>
      <CommandItems ids={LIST_IDS} state={state} anchor={anchor} />
      <MenuSeparator />
      {state.inList ? (
        <SubMenu icon={listStyle.icon} label={listStyle.label} container={container}>
          <DropdownMenu.RadioGroup value={state.listStyle ?? styles[0]}>
            {styles.map((st) => (
              <DropdownMenu.RadioItem
                key={st}
                value={st}
                className="cx-item"
                onSelect={() => run(listStyle, { style: st })}
              >
                <MenuRow label={STYLE_LABELS[st]} checked={(state.listStyle ?? styles[0]) === st} />
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </SubMenu>
      ) : (
        <DropdownMenu.Item className="cx-item" disabled>
          <MenuRow icon={listStyle.icon} label={listStyle.label} hint="In a list" />
        </DropdownMenu.Item>
      )}
    </>
  );
}

export function SpacingItems({ state, anchor }: ItemsProps) {
  const run = useRun(anchor);
  const value = state.lineSpacing ?? "default";
  return (
    <DropdownMenu.RadioGroup value={value}>
      <DropdownMenu.RadioItem
        value="default"
        className="cx-item"
        onSelect={() => run("lineSpacing", { value: null })}
      >
        <MenuRow label="Default" checked={value === "default"} />
      </DropdownMenu.RadioItem>
      {LINE_SPACINGS.map((v) => (
        <DropdownMenu.RadioItem
          key={v}
          value={v}
          className="cx-item"
          onSelect={() => run("lineSpacing", { value: v })}
        >
          <MenuRow label={v} checked={value === v} />
        </DropdownMenu.RadioItem>
      ))}
    </DropdownMenu.RadioGroup>
  );
}

export function InsertItems({
  state,
  anchor,
  onPickOverride,
}: ItemsProps & { onPickOverride?: (c: AnyCommand) => void }) {
  return (
    <>
      {insertMenu().map((g, i) => (
        <DropdownMenu.Group key={g.group}>
          {i > 0 && <MenuSeparator />}
          <MenuLabel>{g.group}</MenuLabel>
          <CommandItems
            ids={g.items.map((c) => c.id)}
            state={state}
            anchor={anchor}
            onPick={onPickOverride}
          />
        </DropdownMenu.Group>
      ))}
    </>
  );
}

export function DocumentItems({ state, anchor }: ItemsProps) {
  return (
    <>
      <MenuLabel>Import</MenuLabel>
      <CommandItems ids={["importHtml", "importMarkdown"]} state={state} anchor={anchor} />
      <MenuSeparator />
      <MenuLabel>Export</MenuLabel>
      <CommandItems
        ids={["exportHtml", "exportMarkdown", "exportPdf", "exportImage"]}
        state={state}
        anchor={anchor}
      />
    </>
  );
}

export const iconOf = (id: string): LucideIcon => getCommand(id).icon;
