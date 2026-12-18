import type { Editor } from "@tiptap/core";
import { exportCss } from "./html";

/**
 * Document → PNG without a dependency: a clean clone of the rendered document (equations,
 * table of contents and all) inside an SVG foreignObject, drawn to a canvas.
 * Limits: images must be inlinable (same origin or CORS), video/audio/embeds become labelled
 * boxes, and web fonts fall back to system fonts (an SVG image cannot load them).
 */

async function toDataUrl(src: string): Promise<string | null> {
  if (src.startsWith("data:")) return src;
  try {
    const res = await fetch(src, { mode: "cors" });
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => resolve(null);
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function placeholder(doc: Document, label: string): HTMLElement {
  const box = doc.createElement("div");
  box.setAttribute(
    "style",
    "padding:16px;border:1px dashed currentColor;border-radius:8px;opacity:.7;font-size:14px",
  );
  box.textContent = label;
  return box;
}

export async function documentSvg(
  editor: Editor,
): Promise<{ svg: string; width: number; height: number }> {
  const live = editor.view.dom as HTMLElement;
  const width = Math.ceil(live.getBoundingClientRect().width) || 760;
  const clone = live.cloneNode(true) as HTMLElement;
  clone.removeAttribute("contenteditable");
  clone.removeAttribute("aria-controls");
  clone.removeAttribute("aria-activedescendant");
  clone
    .querySelectorAll(".ProseMirror-gapcursor, .ProseMirror-separator, .ProseMirror-trailingBreak")
    .forEach((n) => n.remove());
  clone
    .querySelectorAll(".ProseMirror-selectednode, .cx-drag-source, .is-empty, .is-editor-empty")
    .forEach((n) =>
      n.classList.remove(
        "ProseMirror-selectednode",
        "cx-drag-source",
        "is-empty",
        "is-editor-empty",
      ),
    );
  clone.querySelectorAll("[contenteditable]").forEach((n) => n.removeAttribute("contenteditable"));
  for (const v of Array.from(clone.querySelectorAll("video, audio, iframe"))) {
    const src = v.getAttribute("src") ?? "";
    const kind = v.tagName === "VIDEO" ? "Video" : v.tagName === "AUDIO" ? "Audio" : "Embed";
    v.replaceWith(placeholder(document, `${kind}: ${src}`));
  }
  await Promise.all(
    Array.from(clone.querySelectorAll("img")).map(async (img) => {
      const data = await toDataUrl(img.currentSrc || img.src);
      if (data) img.setAttribute("src", data);
      else img.replaceWith(placeholder(document, `Image: ${img.alt || img.src}`));
      img.removeAttribute("srcset");
    }),
  );
  const height = Math.ceil(live.scrollHeight) || 400;
  const css = exportCss(editor).replace(/\]\]>/g, "]] >");
  const body = new XMLSerializer().serializeToString(clone);
  const bg = getComputedStyle(live).getPropertyValue("--compose-bg").trim() || "#fff";
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
    `<foreignObject x="0" y="0" width="100%" height="100%">` +
    `<div xmlns="http://www.w3.org/1999/xhtml" style="background:${bg};width:${width}px">` +
    `<style><![CDATA[${css} .cx-content{max-width:none;margin:0}]]></style>${body}</div>` +
    `</foreignObject></svg>`;
  return { svg, width, height };
}

export async function documentPng(
  editor: Editor,
  scale = Math.min(2, window.devicePixelRatio || 1),
): Promise<Blob> {
  const { svg, width, height } = await documentSvg(editor);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0);
  return await new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Could not create the image"))),
      "image/png",
    ),
  );
}
