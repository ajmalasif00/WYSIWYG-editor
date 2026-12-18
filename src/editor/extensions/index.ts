import type { AnyExtension } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import { FontSize, TextStyle } from "@tiptap/extension-text-style";
import TextAlign from "@tiptap/extension-text-align";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import { Details, DetailsContent, DetailsSummary } from "@tiptap/extension-details";
import { KeyboardInput, NamedHighlight, TextColor } from "./marks";
import { BlockFormat } from "./blockFormat";
import { Callout } from "./callout";
import { Column, Columns } from "./columns";
import { Audio, ComposeImage, Embed, FileAttachment, Video } from "./media";
import { DateNode } from "./date";
import { BlockEquation, InlineEquation } from "./equation";
import { TableOfContents } from "./tableOfContents";
import { BlockActions } from "./blockActions";
import { BlockMotion } from "./blockMotion";
import { AiPreview } from "./aiPreview";

export type ComposeExtensionOptions = {
  placeholder?: string;
  /** Called on Mod-K. Surfaces open the link editor; the default toggles a prompt-free unset. */
  onLinkShortcut?: () => boolean;
};

/** Every node, mark and behaviour of the Compose document. Output-agnostic (hard rule 1). */
export function composeExtensions(options: ComposeExtensionOptions = {}): AnyExtension[] {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4, 5, 6] },
      link: {
        openOnClick: false,
        autolink: true,
        linkOnPaste: true,
        defaultProtocol: "https",
        HTMLAttributes: { rel: "noopener noreferrer nofollow", target: null },
      },
      // BlockMotion draws a drop line that slides between slots instead.
      dropcursor: false,
      codeBlock: { HTMLAttributes: { class: "cx-code" } },
    }),
    TextStyle,
    FontSize,
    TextColor,
    NamedHighlight,
    Subscript,
    Superscript,
    KeyboardInput,
    TextAlign.configure({
      types: ["heading", "paragraph"],
      alignments: ["left", "center", "right", "justify"],
    }),
    BlockFormat,
    TaskList,
    TaskItem.configure({ nested: true }),
    Details.configure({ persist: true, HTMLAttributes: { class: "cx-toggle" } }),
    DetailsSummary,
    DetailsContent,
    TableKit.configure({ table: { resizable: true, HTMLAttributes: { class: "cx-table" } } }),
    ComposeImage,
    Video,
    Audio,
    FileAttachment,
    Embed,
    Callout,
    Columns,
    Column,
    DateNode,
    InlineEquation,
    BlockEquation,
    TableOfContents,
    BlockActions,
    BlockMotion,
    AiPreview,
    CharacterCount,
    Placeholder.configure({
      placeholder: ({ node }) =>
        node.type.name === "heading"
          ? `Heading ${node.attrs.level}`
          : (options.placeholder ?? "Type / for commands"),
      includeChildren: false,
    }),
  ];
}
