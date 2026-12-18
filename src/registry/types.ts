import type { Editor } from "@tiptap/core";
import type { LucideIcon } from "lucide-react";
import type { AnySchema, Infer } from "./schema";

/** The four user-facing categories (DESIGN.md). Block and table actions are contextual. */
export type Category = "text" | "paragraph" | "insert" | "document" | "block" | "table";

/** Where a command may appear. Surfaces filter the registry; they never define commands. */
export type Surface = "topbar" | "selection" | "slash" | "block" | "table";

/** Insert menu and "/" menu groups, in display order. */
export const INSERT_GROUPS = [
  "Text blocks",
  "Lists",
  "Media",
  "Layout",
  "Advanced",
  "Inline",
] as const;
export type InsertGroup = (typeof INSERT_GROUPS)[number];

/**
 * A command that needs the user to provide something before it can run (a URL, a file,
 * an emoji). Surfaces open the matching input UI, then call `run` with the result.
 * AI callers pass the arguments directly.
 */
export type InputKind =
  | "link"
  | "image"
  | "video"
  | "audio"
  | "file"
  | "embed"
  | "emoji"
  | "date"
  | "equation"
  | "inlineEquation"
  | "textColor"
  | "highlight"
  | "fontSize"
  | "import";

export type CommandContext = {
  editor: Editor;
};

export type Command<S extends AnySchema | undefined = AnySchema | undefined> = {
  id: string;
  /** The one name used on every surface. */
  label: string;
  category: Category;
  icon: LucideIcon;
  /** Tiptap-style chord, e.g. "Mod-B". Displayed per platform. */
  shortcut?: string;
  surfaces: readonly Surface[];
  /** Group within the top bar (items in one group sit together). */
  group?: string;
  /** Group in the Insert and "/" menus. */
  insertGroup?: InsertGroup;
  /** Extra search words for the "/" menu. */
  keywords?: readonly string[];
  /** One sentence for tooltips and the AI tool description. */
  description: string;
  /** Appears in the block menu's "Turn into" list. */
  turnInto?: boolean;
  /** Icon-only on the top bar (CLAUDE.md allows only B, I, U, S, undo, redo). */
  iconOnly?: boolean;
  /** Typed arguments. AI calls are validated against this. */
  args?: S;
  /** UI to open when a surface runs the command without arguments. */
  input?: InputKind;
  /** Callable by the AI. Default true. */
  ai?: boolean;
  run: (
    ctx: CommandContext,
    args: S extends AnySchema ? Infer<S> : void,
  ) => boolean | Promise<boolean>;
  isActive?: (editor: Editor) => boolean;
  isEnabled?: (editor: Editor) => boolean;
};

/** Declare a command with its argument type inferred from `args`. */
export function defineCommand<S extends AnySchema | undefined = undefined>(
  c: Command<S>,
): AnyCommand {
  return c as AnyCommand;
}

/** A command of any argument type, as stored in the registry. */
export type AnyCommand = Omit<Command, "run"> & {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  run: (ctx: CommandContext, args: any) => boolean | Promise<boolean>;
};
