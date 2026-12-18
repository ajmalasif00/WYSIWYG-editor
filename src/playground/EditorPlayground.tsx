"use client";
import type { Editor } from "@tiptap/core";
import dynamic from "next/dynamic";
import { SAMPLE_DOC } from "./sampleDoc";
import { demoAi } from "./demoAi";

// The editor loads only on pages that use it (hard rule 5).
const ComposeEditor = dynamic(() => import("@/editor/ComposeEditor"), {
  ssr: false,
  loading: () => <div className="cx-loading" aria-busy="true" aria-label="Loading editor" />,
});

/** Exposed for end-to-end tests and console exploration. Playground only. */
function expose(editor: Editor) {
  window.__composeEditor = editor;
}

export function EditorPlayground() {
  return (
    <ComposeEditor
      initialContent={SAMPLE_DOC}
      label="Playground document"
      ai={demoAi}
      onReady={expose}
    />
  );
}
