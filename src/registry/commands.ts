import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import {
  ALargeSmall,
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  AudioLines,
  Baseline,
  BetweenHorizontalEnd,
  BetweenHorizontalStart,
  BetweenVerticalEnd,
  BetweenVerticalStart,
  Bold,
  CalendarDays,
  Code,
  Columns2,
  Columns3,
  Copy,
  FileCode,
  FileImage,
  FileInput,
  FileText,
  Grid2x2X,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  Image,
  Italic,
  Keyboard,
  Link,
  List,
  ListChevronsUpDown,
  ListCollapse,
  ListIndentDecrease,
  ListIndentIncrease,
  ListOrdered,
  ListTodo,
  MessageSquareText,
  Minus,
  Paperclip,
  Pilcrow,
  Printer,
  Radical,
  Redo2,
  RemoveFormatting,
  Rows2,
  Sigma,
  Smile,
  SquareCode,
  Strikethrough,
  Subscript,
  Superscript,
  Table,
  TableCellsMerge,
  TableCellsSplit,
  TableOfContents,
  TextQuote,
  Trash2,
  Underline,
  Undo2,
  Video,
  PanelTop,
  PanelLeft,
  Square,
  AlignHorizontalJustifyCenter,
  ArrowUpDown,
  FileOutput,
} from "lucide-react";
import {
  BULLET_STYLES,
  CALLOUT_VARIANTS,
  COLOR_NAMES,
  LINE_SPACINGS,
  NUMBER_STYLES,
} from "@/editor/palette";
import { MAX_COLUMNS, MIN_COLUMNS } from "@/editor/extensions/columns";
import { s } from "./schema";
import type { AnySchema } from "./schema";
import { defineCommand, type AnyCommand, type Command } from "./types";
import { aiCommands } from "./aiCommands";

const chain = (e: Editor) => e.chain().focus();
const inTable = (e: Editor) => e.isActive("table");
const isSelected = (e: Editor, type: string) =>
  e.state.selection instanceof NodeSelection && e.state.selection.node.type.name === type;
const can = (e: Editor) => e.can().chain().focus();

const mark = (
  id: string,
  label: string,
  markName: string,
  icon: AnyCommand["icon"],
  toggle: (e: Editor) => boolean,
  extra: Partial<AnyCommand> = {},
): AnyCommand =>
  defineCommand({
    id,
    label,
    category: "text",
    icon,
    surfaces: ["topbar", "selection"],
    group: "marks",
    description: `Toggle ${label.toLowerCase()} on the selected text.`,
    run: ({ editor }) => toggle(editor),
    isActive: (e) => e.isActive(markName),
    ...extra,
  });

// ---------------------------------------------------------------- Text

const textCommands: AnyCommand[] = [
  defineCommand({
    id: "paragraph",
    label: "Text",
    category: "text",
    icon: Pilcrow,
    shortcut: "Mod-Alt-0",
    surfaces: ["topbar", "selection", "slash", "block"],
    group: "blockType",
    insertGroup: "Text blocks",
    keywords: ["paragraph", "body", "plain"],
    description: "Turn the block into plain body text.",
    turnInto: true,
    // Already a paragraph counts as success (no-op).
    run: ({ editor }) => chain(editor).setParagraph().run() || editor.isActive("paragraph"),
    isActive: (e) =>
      e.isActive("paragraph") &&
      !e.isActive("bulletList") &&
      !e.isActive("orderedList") &&
      !e.isActive("taskList"),
  }),
  ...([1, 2, 3] as const).map((level) =>
    defineCommand({
      id: `heading${level}`,
      label: `Heading ${level}`,
      category: "text",
      icon: [Heading1, Heading2, Heading3][level - 1],
      shortcut: `Mod-Alt-${level}`,
      surfaces: ["topbar", "selection", "slash", "block"],
      group: "blockType",
      insertGroup: "Text blocks",
      keywords: ["title", "h" + level, "#".repeat(level)],
      description: `Turn the block into a level ${level} heading.`,
      turnInto: true,
      run: ({ editor }) => chain(editor).setHeading({ level }).run(),
      isActive: (e: Editor) => e.isActive("heading", { level }),
    }),
  ),
  defineCommand({
    id: "fontSize",
    label: "Font size",
    category: "text",
    icon: ALargeSmall,
    surfaces: ["topbar"],
    group: "fontSize",
    input: "fontSize",
    description: "Set the font size of the selected text in pixels, or null for the default.",
    args: s.object({
      size: s.nullable(s.number({ min: 8, max: 96, integer: true, description: "Size in px" })),
    }),
    run: ({ editor }, { size }) =>
      size ? chain(editor).setFontSize(`${size}px`).run() : chain(editor).unsetFontSize().run(),
    isActive: (e) => !!e.getAttributes("textStyle").fontSize,
  }),
  mark("bold", "Bold", "bold", Bold, (e) => chain(e).toggleBold().run(), {
    shortcut: "Mod-B",
    iconOnly: true,
  }),
  mark("italic", "Italic", "italic", Italic, (e) => chain(e).toggleItalic().run(), {
    shortcut: "Mod-I",
    iconOnly: true,
  }),
  mark("underline", "Underline", "underline", Underline, (e) => chain(e).toggleUnderline().run(), {
    shortcut: "Mod-U",
    iconOnly: true,
  }),
  mark("strike", "Strikethrough", "strike", Strikethrough, (e) => chain(e).toggleStrike().run(), {
    shortcut: "Mod-Shift-S",
    iconOnly: true,
  }),
  defineCommand({
    id: "textColor",
    label: "Text colour",
    category: "text",
    icon: Baseline,
    surfaces: ["topbar", "selection"],
    group: "color",
    input: "textColor",
    description: "Colour the selected text with a palette colour, or null to remove the colour.",
    args: s.object({ color: s.nullable(s.enum(COLOR_NAMES)) }),
    run: ({ editor }, { color }) =>
      color ? chain(editor).setTextColor(color).run() : chain(editor).unsetTextColor().run(),
    isActive: (e) => e.isActive("textColor"),
  }),
  defineCommand({
    id: "highlight",
    label: "Highlight",
    category: "text",
    icon: Highlighter,
    shortcut: "Mod-Shift-H",
    surfaces: ["topbar", "selection"],
    group: "color",
    input: "highlight",
    description:
      "Highlight the selected text with a palette colour, or null to remove the highlight.",
    args: s.object({ color: s.nullable(s.enum(COLOR_NAMES)) }),
    run: ({ editor }, { color }) =>
      color ? chain(editor).setHighlight({ color }).run() : chain(editor).unsetHighlight().run(),
    isActive: (e) => e.isActive("highlight"),
  }),
  defineCommand({
    id: "link",
    label: "Link",
    category: "text",
    icon: Link,
    shortcut: "Mod-K",
    surfaces: ["topbar", "selection"],
    group: "link",
    input: "link",
    description:
      "Link the selected text to a URL, or pass null to remove the link. With no selection, inserts `text` (or the URL) as a link.",
    args: s.object({
      href: s.nullable(s.string({ format: "url", maxLength: 2048 })),
      text: s.optional(
        s.string({ maxLength: 500, description: "Link text when nothing is selected" }),
      ),
    }),
    run: ({ editor }, { href, text }) => {
      if (!href) return chain(editor).extendMarkRange("link").unsetLink().run();
      if (editor.state.selection.empty && !editor.isActive("link")) {
        return chain(editor)
          .insertContent({
            type: "text",
            text: text || href,
            marks: [{ type: "link", attrs: { href } }],
          })
          .run();
      }
      return chain(editor).extendMarkRange("link").setLink({ href }).run();
    },
    isActive: (e) => e.isActive("link"),
  }),
  mark("inlineCode", "Inline code", "code", Code, (e) => chain(e).toggleCode().run(), {
    shortcut: "Mod-E",
    group: "moreText",
  }),
  mark(
    "superscript",
    "Superscript",
    "superscript",
    Superscript,
    (e) => chain(e).toggleSuperscript().run(),
    {
      shortcut: "Mod-.",
      surfaces: ["topbar"],
      group: "moreText",
    },
  ),
  mark("subscript", "Subscript", "subscript", Subscript, (e) => chain(e).toggleSubscript().run(), {
    shortcut: "Mod-,",
    surfaces: ["topbar"],
    group: "moreText",
  }),
  mark(
    "keyboardInput",
    "Keyboard input",
    "kbd",
    Keyboard,
    (e) => chain(e).toggleKeyboardInput().run(),
    {
      shortcut: "Mod-Shift-K",
      surfaces: ["topbar"],
      group: "moreText",
    },
  ),
  defineCommand({
    id: "clearFormatting",
    label: "Clear formatting",
    category: "text",
    icon: RemoveFormatting,
    shortcut: "Mod-\\",
    surfaces: ["topbar"],
    group: "moreText",
    description: "Remove all text styles from the selection.",
    run: ({ editor }) => chain(editor).clearFormatting().run(),
  }),
];

// ---------------------------------------------------------------- Paragraph

const align = (
  id: string,
  label: string,
  value: string,
  icon: AnyCommand["icon"],
  shortcut: string,
) =>
  defineCommand({
    id,
    label,
    category: "paragraph",
    icon,
    shortcut,
    surfaces: ["topbar"],
    group: "align",
    description: `${label} the selected blocks.`,
    run: ({ editor }) => chain(editor).setTextAlign(value).run(),
    isActive: (e) => e.isActive({ textAlign: value }),
  });

const paragraphCommands: AnyCommand[] = [
  align("alignLeft", "Align left", "left", AlignLeft, "Mod-Shift-L"),
  align("alignCenter", "Align centre", "center", AlignCenter, "Mod-Shift-E"),
  align("alignRight", "Align right", "right", AlignRight, "Mod-Shift-R"),
  align("alignJustify", "Justify", "justify", AlignJustify, "Mod-Shift-J"),
  defineCommand({
    id: "bulletList",
    label: "Bulleted list",
    category: "paragraph",
    icon: List,
    shortcut: "Mod-Shift-8",
    surfaces: ["topbar", "slash", "block"],
    group: "lists",
    insertGroup: "Lists",
    keywords: ["unordered", "ul", "-"],
    description: "Turn the selected blocks into a bulleted list, or back into text.",
    turnInto: true,
    run: ({ editor }) => chain(editor).toggleBulletList().run(),
    isActive: (e) => e.isActive("bulletList"),
  }),
  defineCommand({
    id: "numberedList",
    label: "Numbered list",
    category: "paragraph",
    icon: ListOrdered,
    shortcut: "Mod-Shift-7",
    surfaces: ["topbar", "slash", "block"],
    group: "lists",
    insertGroup: "Lists",
    keywords: ["ordered", "ol", "1."],
    description: "Turn the selected blocks into a numbered list, or back into text.",
    turnInto: true,
    run: ({ editor }) => chain(editor).toggleOrderedList().run(),
    isActive: (e) => e.isActive("orderedList"),
  }),
  defineCommand({
    id: "checklist",
    label: "Checklist",
    category: "paragraph",
    icon: ListTodo,
    shortcut: "Mod-Shift-9",
    surfaces: ["topbar", "slash", "block"],
    group: "lists",
    insertGroup: "Lists",
    keywords: ["todo", "to-do", "task", "checkbox"],
    description: "Turn the selected blocks into a checklist, or back into text.",
    turnInto: true,
    run: ({ editor }) => chain(editor).toggleTaskList().run(),
    isActive: (e) => e.isActive("taskList"),
  }),
  defineCommand({
    id: "toggleList",
    label: "Toggle list",
    category: "paragraph",
    icon: ListCollapse,
    surfaces: ["topbar", "slash", "block"],
    group: "lists",
    insertGroup: "Lists",
    keywords: ["details", "collapse", "expand", "accordion"],
    description: "Turn the block into a toggle that shows or hides its content, or back into text.",
    turnInto: true,
    run: ({ editor }) =>
      editor.isActive("details")
        ? chain(editor).unsetDetails().run()
        : chain(editor).setDetails().run(),
    isActive: (e) => e.isActive("details"),
  }),
  defineCommand({
    id: "listStyle",
    label: "List style",
    category: "paragraph",
    icon: ListChevronsUpDown,
    surfaces: ["topbar"],
    group: "lists",
    description: "Set the marker style of the current bulleted or numbered list.",
    args: s.object({ style: s.enum([...BULLET_STYLES, ...NUMBER_STYLES]) }),
    run: ({ editor }, { style }) => chain(editor).setListStyle(style).run(),
    isEnabled: (e) => e.isActive("bulletList") || e.isActive("orderedList"),
  }),
  defineCommand({
    id: "lineSpacing",
    label: "Line spacing",
    category: "paragraph",
    icon: ArrowUpDown,
    surfaces: ["topbar"],
    group: "spacing",
    description: "Set line spacing of the selected blocks, or null for the default.",
    args: s.object({ value: s.nullable(s.enum(LINE_SPACINGS)) }),
    run: ({ editor }, { value }) =>
      value ? chain(editor).setLineSpacing(value).run() : chain(editor).unsetLineSpacing().run(),
  }),
  defineCommand({
    id: "indent",
    label: "Indent",
    category: "paragraph",
    icon: ListIndentIncrease,
    shortcut: "Mod-]",
    surfaces: ["topbar"],
    group: "indent",
    description: "Indent the selected blocks or nest the list item.",
    run: ({ editor }) => chain(editor).indent().run(),
    isEnabled: (e) => can(e).indent().run(),
  }),
  defineCommand({
    id: "outdent",
    label: "Outdent",
    category: "paragraph",
    icon: ListIndentDecrease,
    shortcut: "Mod-[",
    surfaces: ["topbar"],
    group: "indent",
    description: "Outdent the selected blocks or un-nest the list item.",
    run: ({ editor }) => chain(editor).outdent().run(),
    isEnabled: (e) => can(e).outdent().run(),
  }),
];

// ---------------------------------------------------------------- Insert

function insert<S extends AnySchema | undefined = undefined>(
  c: Omit<Command<S>, "category" | "surfaces" | "group"> & { surfaces?: Command["surfaces"] },
): AnyCommand {
  return defineCommand<S>({
    category: "insert",
    group: "insert",
    surfaces: ["topbar", "slash"],
    ...c,
  });
}

const urlArgs = (what: string) =>
  s.object({
    src: s.string({ format: "url", maxLength: 100_000, description: `URL of the ${what}` }),
    title: s.optional(s.string({ maxLength: 300 })),
  });

const insertCommands: AnyCommand[] = [
  insert({
    id: "quote",
    label: "Quote",
    icon: TextQuote,
    shortcut: "Mod-Shift-B",
    surfaces: ["topbar", "slash", "block"],
    insertGroup: "Text blocks",
    keywords: ["blockquote", "citation", ">"],
    description: "Turn the block into a quote, or back into text.",
    turnInto: true,
    run: ({ editor }) => chain(editor).toggleBlockquote().run(),
    isActive: (e) => e.isActive("blockquote"),
  }),
  insert({
    id: "codeBlock",
    label: "Code block",
    icon: SquareCode,
    shortcut: "Mod-Alt-C",
    surfaces: ["topbar", "slash", "block"],
    insertGroup: "Text blocks",
    keywords: ["code", "snippet", "pre", "```"],
    description: "Turn the block into a code block, or back into text.",
    turnInto: true,
    run: ({ editor }) => chain(editor).toggleCodeBlock().run(),
    isActive: (e) => e.isActive("codeBlock"),
  }),
  insert({
    id: "callout",
    label: "Callout",
    icon: MessageSquareText,
    surfaces: ["topbar", "slash", "block"],
    insertGroup: "Text blocks",
    keywords: ["note", "info", "warning", "tip", "admonition"],
    description: "Wrap the block in a callout box, or remove the callout.",
    turnInto: true,
    run: ({ editor }) => chain(editor).toggleCallout().run(),
    isActive: (e) => e.isActive("callout"),
  }),
  insert({
    id: "image",
    label: "Image",
    icon: Image,
    insertGroup: "Media",
    keywords: ["picture", "photo", "img"],
    input: "image",
    description: "Insert an image from a URL.",
    args: s.object({
      src: s.string({ format: "url", maxLength: 10_000_000 }),
      alt: s.optional(s.string({ maxLength: 500, description: "Alternative text" })),
    }),
    run: ({ editor }, { src, alt }) => chain(editor).setImage({ src, alt }).run(),
  }),
  insert({
    id: "video",
    label: "Video",
    icon: Video,
    insertGroup: "Media",
    keywords: ["movie", "mp4", "clip"],
    input: "video",
    description: "Insert a video file from a URL.",
    args: urlArgs("video"),
    run: ({ editor }, a) => chain(editor).setVideo(a).run(),
  }),
  insert({
    id: "audio",
    label: "Audio",
    icon: AudioLines,
    insertGroup: "Media",
    keywords: ["sound", "music", "mp3", "podcast"],
    input: "audio",
    description: "Insert an audio file from a URL.",
    args: urlArgs("audio"),
    run: ({ editor }, a) => chain(editor).setAudio(a).run(),
  }),
  insert({
    id: "file",
    label: "File",
    icon: Paperclip,
    insertGroup: "Media",
    keywords: ["attachment", "upload", "pdf", "download"],
    input: "file",
    description: "Insert a downloadable file attachment.",
    args: s.object({
      src: s.string({ format: "url", maxLength: 10_000_000 }),
      name: s.string({ maxLength: 300 }),
      size: s.optional(s.number({ min: 0, integer: true })),
      mime: s.optional(s.string({ maxLength: 200 })),
    }),
    run: ({ editor }, a) => chain(editor).setFile(a).run(),
  }),
  insert({
    id: "embed",
    label: "Embed",
    icon: PanelTop,
    insertGroup: "Media",
    keywords: ["iframe", "youtube", "vimeo", "loom", "website"],
    input: "embed",
    description: "Embed a web page or video (YouTube, Vimeo, Loom or any https URL).",
    args: urlArgs("page to embed"),
    run: ({ editor }, a) => chain(editor).setEmbed(a).run(),
  }),
  insert({
    id: "table",
    label: "Table",
    icon: Table,
    insertGroup: "Layout",
    keywords: ["grid", "spreadsheet", "rows", "columns"],
    description: "Insert a table.",
    args: s.object({
      rows: s.optional(s.number({ min: 1, max: 50, integer: true })),
      cols: s.optional(s.number({ min: 1, max: 20, integer: true })),
      header: s.optional(s.boolean({ description: "First row is a header row" })),
    }),
    run: ({ editor }, a) =>
      chain(editor)
        .insertTable({ rows: a?.rows ?? 3, cols: a?.cols ?? 3, withHeaderRow: a?.header ?? true })
        .run(),
    isEnabled: (e) => !inTable(e),
  }),
  insert({
    id: "columns",
    label: "Columns",
    icon: Columns2,
    insertGroup: "Layout",
    keywords: ["layout", "side by side", "grid", "split"],
    description: "Put the block in a row of columns.",
    args: s.object({
      count: s.optional(s.number({ min: MIN_COLUMNS, max: MAX_COLUMNS, integer: true })),
    }),
    run: ({ editor }, a) =>
      chain(editor)
        .setColumns(a?.count ?? 2)
        .run(),
    isEnabled: (e) => !e.isActive("columns") && !inTable(e),
  }),
  insert({
    id: "divider",
    label: "Divider",
    icon: Minus,
    insertGroup: "Layout",
    keywords: ["horizontal rule", "hr", "line", "separator", "---"],
    description: "Insert a horizontal divider line.",
    run: ({ editor }) => chain(editor).setHorizontalRule().run(),
  }),
  insert({
    id: "blockEquation",
    label: "Equation",
    icon: Sigma,
    insertGroup: "Advanced",
    keywords: ["math", "latex", "formula", "katex", "$$"],
    input: "equation",
    description: "Insert a display equation written in LaTeX, or change the selected one.",
    args: s.object({ latex: s.string({ maxLength: 5000, description: "LaTeX source" }) }),
    run: ({ editor }, { latex }) =>
      isSelected(editor, "blockEquation")
        ? chain(editor).updateEquation(latex).run()
        : chain(editor).insertBlockEquation(latex).run(),
  }),
  insert({
    id: "tableOfContents",
    label: "Table of contents",
    icon: TableOfContents,
    insertGroup: "Advanced",
    keywords: ["toc", "outline", "headings", "index"],
    description: "Insert a live table of contents built from the headings.",
    run: ({ editor }) => chain(editor).insertTableOfContents().run(),
  }),
  insert({
    id: "emoji",
    label: "Emoji",
    icon: Smile,
    insertGroup: "Inline",
    keywords: ["emoticon", "smiley", "icon", ":"],
    input: "emoji",
    description: "Insert an emoji character.",
    args: s.object({ emoji: s.string({ maxLength: 16 }) }),
    run: ({ editor }, { emoji }) => chain(editor).insertContent(emoji).run(),
  }),
  insert({
    id: "date",
    label: "Date",
    icon: CalendarDays,
    insertGroup: "Inline",
    keywords: ["today", "calendar", "time"],
    input: "date",
    description: "Insert a date (yyyy-mm-dd), or change the selected date. Defaults to today.",
    args: s.object({ date: s.optional(s.string({ format: "date" })) }),
    run: ({ editor }, a) =>
      isSelected(editor, "date") && a?.date
        ? chain(editor).updateDate(a.date).run()
        : chain(editor).insertDate(a?.date).run(),
  }),
  insert({
    id: "inlineEquation",
    label: "Inline equation",
    icon: Radical,
    insertGroup: "Inline",
    keywords: ["math", "latex", "formula", "$"],
    input: "inlineEquation",
    description:
      "Insert an equation inside the line, written in LaTeX, or change the selected one.",
    args: s.object({ latex: s.string({ maxLength: 2000, description: "LaTeX source" }) }),
    run: ({ editor }, { latex }) =>
      isSelected(editor, "inlineEquation")
        ? chain(editor).updateEquation(latex).run()
        : chain(editor).insertInlineEquation(latex).run(),
  }),
];

// ---------------------------------------------------------------- Blocks

function block<S extends AnySchema | undefined = undefined>(
  c: Omit<Command<S>, "category" | "surfaces"> & { surfaces?: Command["surfaces"] },
): AnyCommand {
  return defineCommand<S>({ category: "block", surfaces: ["block"], ...c });
}

const blockCommands: AnyCommand[] = [
  block({
    id: "moveBlockUp",
    label: "Move up",
    icon: ArrowUp,
    shortcut: "Mod-Shift-ArrowUp",
    description: "Move the current block above the previous one.",
    run: ({ editor }) => chain(editor).moveBlockUp().run(),
    isEnabled: (e) => e.can().moveBlockUp(),
  }),
  block({
    id: "moveBlockDown",
    label: "Move down",
    icon: ArrowDown,
    shortcut: "Mod-Shift-ArrowDown",
    description: "Move the current block below the next one.",
    run: ({ editor }) => chain(editor).moveBlockDown().run(),
    isEnabled: (e) => e.can().moveBlockDown(),
  }),
  block({
    id: "duplicateBlock",
    label: "Duplicate",
    icon: Copy,
    shortcut: "Mod-D",
    description: "Duplicate the current block.",
    run: ({ editor }) => chain(editor).duplicateBlock().run(),
  }),
  block({
    id: "deleteBlock",
    label: "Delete",
    icon: Trash2,
    description: "Delete the current block.",
    run: ({ editor }) => chain(editor).deleteBlock().run(),
  }),
  block({
    id: "calloutStyle",
    label: "Callout style",
    icon: MessageSquareText,
    description: "Set the style of the current callout.",
    args: s.object({
      variant: s.enum(CALLOUT_VARIANTS),
      icon: s.optional(s.string({ maxLength: 16 })),
    }),
    run: ({ editor }, a) => chain(editor).updateCallout(a).run(),
    isEnabled: (e) => e.isActive("callout"),
  }),
  block({
    id: "columnCount",
    label: "Column count",
    icon: Columns3,
    description: "Change how many columns the current column row has, or 1 to remove the columns.",
    args: s.object({ count: s.number({ min: 1, max: MAX_COLUMNS, integer: true }) }),
    run: ({ editor }, { count }) =>
      count === 1 ? chain(editor).unsetColumns().run() : chain(editor).setColumns(count).run(),
    isEnabled: (e) => e.isActive("columns"),
  }),
  block({
    id: "mediaAlign",
    label: "Media alignment",
    icon: AlignHorizontalJustifyCenter,
    description: "Align the selected image, video, audio, embed or file.",
    args: s.object({ align: s.enum(["left", "center", "right"] as const) }),
    run: ({ editor }, { align }) => chain(editor).setMediaAlign(align).run(),
    isEnabled: (e) =>
      e.state.selection instanceof NodeSelection &&
      ["image", "video", "audio", "embed", "file"].includes(e.state.selection.node.type.name),
  }),
];

// ---------------------------------------------------------------- Table

const table = (
  c: Omit<AnyCommand, "category" | "surfaces" | "isEnabled"> & { can: (e: Editor) => boolean },
) =>
  defineCommand({
    category: "table",
    surfaces: ["table"],
    isEnabled: (e: Editor) => inTable(e) && c.can(e),
    ...c,
  });

const tableCommands: AnyCommand[] = [
  table({
    id: "addRowAbove",
    label: "Add row above",
    icon: BetweenHorizontalStart,
    group: "row",
    description: "Add a row above the current row.",
    run: ({ editor }) => chain(editor).addRowBefore().run(),
    can: (e) => e.can().addRowBefore(),
  }),
  table({
    id: "addRowBelow",
    label: "Add row below",
    icon: BetweenHorizontalEnd,
    group: "row",
    description: "Add a row below the current row.",
    run: ({ editor }) => chain(editor).addRowAfter().run(),
    can: (e) => e.can().addRowAfter(),
  }),
  table({
    id: "deleteRow",
    label: "Delete row",
    icon: Rows2,
    group: "row",
    description: "Delete the current row.",
    run: ({ editor }) => chain(editor).deleteRow().run(),
    can: (e) => e.can().deleteRow(),
  }),
  table({
    id: "addColumnLeft",
    label: "Add column left",
    icon: BetweenVerticalStart,
    group: "column",
    description: "Add a column to the left of the current column.",
    run: ({ editor }) => chain(editor).addColumnBefore().run(),
    can: (e) => e.can().addColumnBefore(),
  }),
  table({
    id: "addColumnRight",
    label: "Add column right",
    icon: BetweenVerticalEnd,
    group: "column",
    description: "Add a column to the right of the current column.",
    run: ({ editor }) => chain(editor).addColumnAfter().run(),
    can: (e) => e.can().addColumnAfter(),
  }),
  table({
    id: "deleteColumn",
    label: "Delete column",
    icon: Columns2,
    group: "column",
    description: "Delete the current column.",
    run: ({ editor }) => chain(editor).deleteColumn().run(),
    can: (e) => e.can().deleteColumn(),
  }),
  table({
    id: "mergeCells",
    label: "Merge cells",
    icon: TableCellsMerge,
    group: "cell",
    description: "Merge the selected cells into one.",
    run: ({ editor }) => chain(editor).mergeCells().run(),
    can: (e) => e.can().mergeCells(),
  }),
  table({
    id: "splitCell",
    label: "Split cell",
    icon: TableCellsSplit,
    group: "cell",
    description: "Split a merged cell back into single cells.",
    run: ({ editor }) => chain(editor).splitCell().run(),
    can: (e) => e.can().splitCell(),
  }),
  table({
    id: "toggleHeaderRow",
    label: "Header row",
    icon: PanelTop,
    group: "header",
    description: "Turn the first row into a header row, or back.",
    run: ({ editor }) => chain(editor).toggleHeaderRow().run(),
    can: (e) => e.can().toggleHeaderRow(),
  }),
  table({
    id: "toggleHeaderColumn",
    label: "Header column",
    icon: PanelLeft,
    group: "header",
    description: "Turn the first column into a header column, or back.",
    run: ({ editor }) => chain(editor).toggleHeaderColumn().run(),
    can: (e) => e.can().toggleHeaderColumn(),
  }),
  table({
    id: "toggleHeaderCell",
    label: "Header cell",
    icon: Square,
    group: "header",
    description: "Turn the current cell into a header cell, or back.",
    run: ({ editor }) => chain(editor).toggleHeaderCell().run(),
    can: (e) => e.can().toggleHeaderCell(),
  }),
  table({
    id: "deleteTable",
    label: "Delete table",
    icon: Grid2x2X,
    group: "table",
    description: "Delete the whole table.",
    run: ({ editor }) => chain(editor).deleteTable().run(),
    can: (e) => e.can().deleteTable(),
  }),
];

// ---------------------------------------------------------------- Document

const io = () => import("@/editor/io");

const documentCommands: AnyCommand[] = [
  defineCommand({
    id: "undo",
    label: "Undo",
    category: "document",
    icon: Undo2,
    shortcut: "Mod-Z",
    surfaces: ["topbar"],
    group: "history",
    iconOnly: true,
    description: "Undo the last change.",
    run: ({ editor }) => chain(editor).undo().run(),
    isEnabled: (e) => e.can().undo(),
  }),
  defineCommand({
    id: "redo",
    label: "Redo",
    category: "document",
    icon: Redo2,
    shortcut: "Mod-Shift-Z",
    surfaces: ["topbar"],
    group: "history",
    iconOnly: true,
    description: "Redo the last undone change.",
    run: ({ editor }) => chain(editor).redo().run(),
    isEnabled: (e) => e.can().redo(),
  }),
  defineCommand({
    id: "importHtml",
    label: "Import HTML",
    category: "document",
    icon: FileInput,
    surfaces: ["topbar"],
    group: "document",
    input: "import",
    ai: false,
    description: "Replace the document with the contents of an HTML file.",
    args: s.object({ content: s.string({ maxLength: 20_000_000 }) }),
    run: async ({ editor }, { content }) => (await io()).importHtml(editor, content),
  }),
  defineCommand({
    id: "importMarkdown",
    label: "Import Markdown",
    category: "document",
    icon: FileInput,
    surfaces: ["topbar"],
    group: "document",
    input: "import",
    ai: false,
    description: "Replace the document with the contents of a Markdown file.",
    args: s.object({ content: s.string({ maxLength: 20_000_000 }) }),
    run: async ({ editor }, { content }) => (await io()).importMarkdown(editor, content),
  }),
  defineCommand({
    id: "exportHtml",
    label: "Export HTML",
    category: "document",
    icon: FileCode,
    surfaces: ["topbar"],
    group: "document",
    ai: false,
    description: "Download the document as an HTML file.",
    run: async ({ editor }) => (await io()).exportHtml(editor),
  }),
  defineCommand({
    id: "exportMarkdown",
    label: "Export Markdown",
    category: "document",
    icon: FileText,
    surfaces: ["topbar"],
    group: "document",
    ai: false,
    description: "Download the document as a Markdown file.",
    run: async ({ editor }) => (await io()).exportMarkdown(editor),
  }),
  defineCommand({
    id: "exportPdf",
    label: "Export PDF",
    category: "document",
    icon: Printer,
    surfaces: ["topbar"],
    group: "document",
    ai: false,
    description: "Save the document as a PDF using the print dialog.",
    run: async ({ editor }) => (await io()).exportPdf(editor),
  }),
  defineCommand({
    id: "exportImage",
    label: "Export image",
    category: "document",
    icon: FileImage,
    surfaces: ["topbar"],
    group: "document",
    ai: false,
    description: "Download the document as a PNG image.",
    run: async ({ editor }) => (await io()).exportImage(editor),
  }),
];

export const ALL_COMMANDS: readonly AnyCommand[] = [
  ...textCommands,
  ...paragraphCommands,
  ...insertCommands,
  ...blockCommands,
  ...tableCommands,
  ...documentCommands,
  ...aiCommands,
];

// Keep for reference in surfaces that show the export menu's icon.
export const EXPORT_ICON = FileOutput;
