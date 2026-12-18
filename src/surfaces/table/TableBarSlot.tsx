"use client";
import { useEditorState } from "@tiptap/react";
import { lazy, Suspense, useState } from "react";
import { useCompose } from "../core/context";

// Table tools load on first use (hard rule 5): the bar's code is fetched the first time
// the caret enters a table, then stays mounted.
const TableBar = lazy(() => import("./TableBar").then((m) => ({ default: m.TableBar })));

export function TableBarSlot() {
  const { editor } = useCompose();
  const inTable = useEditorState({ editor, selector: ({ editor: e }) => e.isActive("table") });
  const [used, setUsed] = useState(false);
  if (inTable && !used) setUsed(true);
  if (!used && !inTable) return null;
  return (
    <Suspense fallback={null}>
      <TableBar />
    </Suspense>
  );
}
