"use client";
import type { Editor } from "@tiptap/core";
import { createContext, useContext } from "react";
import type { InputKind } from "@/registry";
import type { Store } from "./store";

export type InputRequest = {
  kind: InputKind;
  commandId: string;
  /** Viewport rect to anchor the input popover to. */
  anchor: DOMRect;
  /** Present when editing an existing node (date, equation). */
  pos?: number;
  initial?: Record<string, unknown>;
};

export type UiState = {
  input: InputRequest | null;
  /** Polite live-region text. `n` forces repeat announcements. */
  announcement: { text: string; n: number };
  /** True while the AI takeover owns the editor. */
  aiActive: boolean;
  /** Floating bars stay put while one of their menus is open. */
  menuOpen: number;
};

export type UploadFn = (file: File) => Promise<string>;

export type ComposeCtx = {
  editor: Editor;
  ui: Store<UiState>;
  upload: UploadFn;
  announce: (text: string) => void;
};

export const ComposeContext = createContext<ComposeCtx | null>(null);

export function useCompose(): ComposeCtx {
  const ctx = useContext(ComposeContext);
  if (!ctx) throw new Error("useCompose must be used inside <ComposeEditor>");
  return ctx;
}

/** Default upload: keep the file in the document as a data URL. Hosts pass their own. */
export const dataUrlUpload: UploadFn = (file) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
