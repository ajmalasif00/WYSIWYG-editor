import type { Editor } from "@tiptap/core";

declare global {
  interface Window {
    /** Set by the playground only, for tests and exploration. */
    __composeEditor?: Editor;
  }
}
export {};
