"use client";
import type { Editor } from "@tiptap/core";
import dynamic from "next/dynamic";
import { useState } from "react";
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

/** `?doc=empty` starts blank: the performance budget measures the editor, not first-use
 * content (the sample's equation loads KaTeX). Props never reach the server HTML (ssr: false). */
function initialDoc() {
  if (
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("doc") === "empty"
  )
    return "<p></p>";
  return SAMPLE_DOC;
}

export function EditorPlayground() {
  const [content] = useState(initialDoc);
  return (
    <ComposeEditor
      initialContent={content}
      label="Playground document"
      ai={demoAi}
      onReady={expose}
    />
  );
}
