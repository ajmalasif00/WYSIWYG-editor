import { Node, mergeAttributes } from "@tiptap/core";
import Image from "@tiptap/extension-image";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    media: {
      setVideo: (attrs: { src: string; title?: string }) => ReturnType;
      setAudio: (attrs: { src: string; title?: string }) => ReturnType;
      setFile: (attrs: { src: string; name: string; size?: number; mime?: string }) => ReturnType;
      setEmbed: (attrs: { src: string; title?: string }) => ReturnType;
      setMediaAlign: (align: MediaAlign) => ReturnType;
    };
  }
}

export type MediaAlign = "left" | "center" | "right";
const MEDIA_TYPES = ["image", "video", "audio", "embed", "file"];

const align = {
  align: {
    default: "center",
    parseHTML: (el: HTMLElement) => el.getAttribute("data-align") ?? "center",
    renderHTML: (a: Record<string, unknown>) => ({ "data-align": a.align }),
  },
};

/** Image with alignment; resizable, base64 allowed for local files. */
export const ComposeImage = Image.extend({
  addAttributes() {
    return { ...this.parent?.(), ...align };
  },
}).configure({
  allowBase64: true,
  resize: { enabled: true, alwaysPreserveAspectRatio: true, minWidth: 48 },
});

function srcAttrs() {
  return {
    src: { default: null },
    title: { default: null },
    ...align,
  };
}

export const Video = Node.create({
  name: "video",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: srcAttrs,
  parseHTML: () => [{ tag: "video[src]" }],
  renderHTML: ({ HTMLAttributes }) => [
    "video",
    mergeAttributes(HTMLAttributes, { controls: "true", preload: "metadata", class: "cx-media" }),
  ],
  addCommands() {
    return {
      setVideo:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs }),
    };
  },
});

export const Audio = Node.create({
  name: "audio",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: srcAttrs,
  parseHTML: () => [{ tag: "audio[src]" }],
  renderHTML: ({ HTMLAttributes }) => [
    "audio",
    mergeAttributes(HTMLAttributes, { controls: "true", preload: "metadata", class: "cx-media" }),
  ],
  addCommands() {
    return {
      setAudio:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs }),
    };
  },
});

export function formatBytes(n?: number | null): string {
  if (!n) return "";
  const u = ["B", "KB", "MB", "GB"];
  const i = Math.min(u.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  return `${(n / 1024 ** i).toFixed(i ? 1 : 0)} ${u[i]}`;
}

export const FileAttachment = Node.create({
  name: "file",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      src: { default: null, parseHTML: (el) => el.getAttribute("href") },
      name: { default: "File", parseHTML: (el) => el.getAttribute("data-name") ?? el.textContent },
      size: { default: null, parseHTML: (el) => Number(el.getAttribute("data-size")) || null },
      mime: { default: null, parseHTML: (el) => el.getAttribute("data-mime") },
    };
  },
  parseHTML: () => [{ tag: "a[data-file]", priority: 1000 }],
  renderHTML: ({ node }) => {
    const { src, name, size, mime } = node.attrs;
    return [
      "a",
      {
        "data-file": "",
        class: "cx-file",
        href: src,
        download: name,
        "data-name": name,
        ...(size ? { "data-size": size } : {}),
        ...(mime ? { "data-mime": mime } : {}),
      },
      ["span", { class: "cx-file-name" }, name],
      ["span", { class: "cx-file-size" }, formatBytes(size)],
    ];
  },
  addCommands() {
    return {
      setFile:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs }),
    };
  },
});

/** Convert well-known page URLs to their embeddable form. Returns null for unsafe URLs. */
export function toEmbedUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.replace(/^www\./, "");
  if (host === "youtube.com" && url.searchParams.get("v"))
    return `https://www.youtube-nocookie.com/embed/${url.searchParams.get("v")}`;
  if (host === "youtu.be") return `https://www.youtube-nocookie.com/embed${url.pathname}`;
  if (host === "vimeo.com" && /^\/\d+/.test(url.pathname))
    return `https://player.vimeo.com/video${url.pathname}`;
  if (host === "loom.com" && url.pathname.startsWith("/share/"))
    return `https://www.loom.com/embed/${url.pathname.slice(7)}`;
  return url.toString();
}

export const Embed = Node.create({
  name: "embed",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: srcAttrs,
  parseHTML: () => [
    {
      tag: "div[data-embed]",
      getAttrs: (el) => {
        const frame = el.querySelector("iframe");
        const title = frame?.getAttribute("title");
        return {
          src: frame?.getAttribute("src") ?? null,
          title: title && title !== "Embedded content" ? title : null,
        };
      },
    },
  ],
  renderHTML: ({ node }) => [
    "div",
    { "data-embed": "", class: "cx-embed", "data-align": node.attrs.align },
    [
      "iframe",
      {
        src: node.attrs.src,
        title: node.attrs.title ?? "Embedded content",
        loading: "lazy",
        allowfullscreen: "true",
        sandbox: "allow-scripts allow-same-origin allow-popups allow-presentation",
        referrerpolicy: "strict-origin-when-cross-origin",
      },
    ],
  ],
  addCommands() {
    return {
      setEmbed:
        (attrs) =>
        ({ commands }) => {
          const src = toEmbedUrl(attrs.src);
          return src
            ? commands.insertContent({ type: this.name, attrs: { ...attrs, src } })
            : false;
        },
      setMediaAlign:
        (alignTo) =>
        ({ state, tr, dispatch }) => {
          const node = (
            state.selection as { node?: { type: { name: string }; attrs: Record<string, unknown> } }
          ).node;
          if (!node || !MEDIA_TYPES.includes(node.type.name)) return false;
          if (dispatch)
            dispatch(
              tr.setNodeMarkup(state.selection.from, undefined, { ...node.attrs, align: alignTo }),
            );
          return true;
        },
    };
  },
});
