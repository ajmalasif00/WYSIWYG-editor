import type { Editor } from "@tiptap/core";
import { ALL_COMMANDS } from "./commands";
import { toJsonSchema, validate, type JsonSchema } from "./schema";
import { INSERT_GROUPS, type AnyCommand, type InsertGroup, type Surface } from "./types";

export * from "./types";
export { ALL_COMMANDS } from "./commands";

const byId = new Map<string, AnyCommand>(ALL_COMMANDS.map((c) => [c.id, c]));

export function getCommand(id: string): AnyCommand {
  const c = byId.get(id);
  if (!c) throw new Error(`Unknown command: ${id}`);
  return c;
}

export const hasCommand = (id: string) => byId.has(id);

/** Commands for a surface, in registry order. */
export function commandsFor(surface: Surface): AnyCommand[] {
  return ALL_COMMANDS.filter((c) => c.surfaces.includes(surface));
}

/** Insert menu and "/" menu: one list, grouped, one set of names. */
export function insertMenu(): { group: InsertGroup; items: AnyCommand[] }[] {
  const items = commandsFor("slash");
  return INSERT_GROUPS.map((group) => ({
    group,
    items: items.filter((c) => c.insertGroup === group),
  })).filter((g) => g.items.length);
}

export function isEnabled(
  c: AnyCommand,
  editor: Editor,
  opts: { ignoreReadOnly?: boolean } = {},
): boolean {
  if (!editor.isEditable && !opts.ignoreReadOnly) return false;
  return c.isEnabled ? c.isEnabled(editor) : true;
}

export type ExecuteResult = { ok: true } | { ok: false; error: string };

/**
 * Run a command by id with validated arguments. The single entry point for programmatic
 * callers, including the AI (which never edits the document by any other route).
 * `ignoreReadOnly` is for the AI takeover only: it makes the editor read-only to people while
 * it previews the AI's commands.
 */
export async function executeCommand(
  editor: Editor,
  id: string,
  args?: unknown,
  opts: { ignoreReadOnly?: boolean } = {},
): Promise<ExecuteResult> {
  const c = byId.get(id);
  if (!c) return { ok: false, error: `Unknown command "${id}"` };
  if (c.args) {
    const v = validate(c.args, args ?? {});
    if (!v.ok) return v;
  } else if (
    args !== undefined &&
    !(typeof args === "object" && args && Object.keys(args).length === 0)
  ) {
    return { ok: false, error: `"${id}" takes no arguments` };
  }
  if (!isEnabled(c, editor, opts))
    return { ok: false, error: `"${c.label}" is not available here` };
  const ran = await c.run({ editor }, (args ?? {}) as never);
  return ran ? { ok: true } : { ok: false, error: `"${c.label}" could not be applied here` };
}

export type AiTool = { name: string; description: string; input_schema: JsonSchema };

/** Registry commands described as tools for a model. */
export function aiTools(): AiTool[] {
  return ALL_COMMANDS.filter((c) => c.ai !== false).map((c) => ({
    name: c.id,
    description: `${c.label}. ${c.description}`,
    input_schema: c.args
      ? toJsonSchema(c.args)
      : { type: "object", properties: {}, additionalProperties: false },
  }));
}

const isMac = () =>
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** "Mod-Shift-B" → "⌘⇧B" on Apple platforms, "Ctrl+Shift+B" elsewhere. */
export function formatShortcut(chord: string, mac = isMac()): string {
  const parts = chord.split(/-(?!$)/);
  const key = parts.pop()!;
  const keyName: Record<string, string> = {
    ArrowUp: "↑",
    ArrowDown: "↓",
    ArrowLeft: "←",
    ArrowRight: "→",
  };
  const k = keyName[key] ?? (key.length === 1 ? key.toUpperCase() : key);
  const macMod: Record<string, string> = { Mod: "⌘", Shift: "⇧", Alt: "⌥", Ctrl: "⌃" };
  const pcMod: Record<string, string> = { Mod: "Ctrl", Shift: "Shift", Alt: "Alt", Ctrl: "Ctrl" };
  return mac
    ? parts.map((p) => macMod[p]).join("") + k
    : [...parts.map((p) => pcMod[p]), k].join("+");
}

/** For aria-keyshortcuts: "Mod-Shift-B" → "Meta+Shift+B" / "Control+Shift+B". */
export function ariaShortcut(chord: string, mac = isMac()): string {
  return chord
    .split(/-(?!$)/)
    .map((p) => (p === "Mod" ? (mac ? "Meta" : "Control") : p === "Ctrl" ? "Control" : p))
    .join("+");
}
