// Import and export. Implemented in Step 11; loaded on first use (hard rule 5).
import type { Editor } from "@tiptap/core";

const pending = (): never => {
  throw new Error("Import and export arrive in Step 11.");
};
export const importHtml = (_e: Editor, _c: string): boolean => pending();
export const importMarkdown = (_e: Editor, _c: string): boolean => pending();
export const exportHtml = (_e: Editor): boolean => pending();
export const exportMarkdown = (_e: Editor): boolean => pending();
export const exportPdf = (_e: Editor): boolean => pending();
export const exportImage = (_e: Editor): boolean => pending();
