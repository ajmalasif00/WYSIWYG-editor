"use client";
import { Extension, type Content, type Editor, type JSONContent } from "@tiptap/core";
import { NodeSelection, Selection } from "@tiptap/pm/state";
import { EditorContent, useEditor } from "@tiptap/react";
import { Tooltip } from "radix-ui";
import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { composeExtensions } from "./extensions";
import { EDIT_NODE_EVENT, type EditNodeDetail } from "./extensions/equation";
import { executeCommand } from "@/registry";
import {
  ComposeContext,
  dataUrlUpload,
  type ComposeCtx,
  type UiState,
  type UploadFn,
} from "@/surfaces/core/context";
import { createStore } from "@/surfaces/core/store";
import { runFromSurface } from "@/surfaces/core/run";
import { TopBar } from "@/surfaces/topbar/TopBar";
import { SelectionBar } from "@/surfaces/selection/SelectionBar";
import { TableBar } from "@/surfaces/table/TableBar";
import { BlockHandle } from "@/surfaces/block/BlockHandle";
import { InputLayer } from "@/surfaces/inputs/InputLayer";
import { SlashMenu } from "@/surfaces/slash/SlashMenu";
import { createSlashStore, SlashMenuExtension } from "@/surfaces/slash/slash";
import { AiSlot, type AiProvider } from "@/surfaces/ai/AiSlot";
import "@/styles/content.css";
import "@/styles/ui.css";

export type ComposeEditorProps = {
  /** Tiptap JSON (preferred) or HTML. */
  initialContent?: Content;
  /** Called with the document JSON after edits settle (idle, debounced). */
  onChange?: (doc: JSONContent) => void;
  editable?: boolean;
  placeholder?: string;
  /** Upload a file and return its URL. Defaults to embedding it as a data URL. */
  upload?: UploadFn;
  /** AI provider for the AI button and takeover. Without one, the AI button is hidden. */
  ai?: AiProvider;
  /** Accessible name of the document. */
  label?: string;
  className?: string;
  /** Rendered in the top bar's end slot, before the AI button. */
  toolbarEnd?: ReactNode;
  onReady?: (editor: Editor) => void;
};

const idle = (fn: () => void) =>
  typeof requestIdleCallback === "function"
    ? requestIdleCallback(fn, { timeout: 1000 })
    : (setTimeout(fn, 200) as unknown as number);
const cancelIdle = (id: number) =>
  typeof cancelIdleCallback === "function" ? cancelIdleCallback(id) : clearTimeout(id);

function mediaCommandFor(file: File): "image" | "video" | "audio" | "file" {
  if (file.type.startsWith("image/")) return "image";
  if (file.type.startsWith("video/")) return "video";
  if (file.type.startsWith("audio/")) return "audio";
  return "file";
}

export function ComposeEditor({
  initialContent = "",
  onChange,
  editable = true,
  placeholder,
  upload = dataUrlUpload,
  ai,
  label = "Document",
  className,
  toolbarEnd,
  onReady,
}: ComposeEditorProps) {
  const ui = useMemo(
    () =>
      createStore<UiState>({
        input: null,
        announcement: { text: "", n: 0 },
        aiActive: false,
        menuOpen: 0,
      }),
    [],
  );
  const slash = useMemo(() => createSlashStore(), []);
  // Late-bound values for editor callbacks (read at call time, never during render).
  const bridge = useMemo(
    () =>
      createStore<{
        ctx: ComposeCtx | null;
        upload: UploadFn;
        onChange?: (doc: JSONContent) => void;
      }>({ ctx: null, upload }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  useLayoutEffect(() => bridge.set({ upload, onChange }), [bridge, upload, onChange]);

  const announce = useCallback(
    (text: string) => ui.set((s) => ({ announcement: { text, n: s.announcement.n + 1 } })),
    [ui],
  );

  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    editable,
    content: initialContent,
    extensions: [
      ...composeExtensions({ placeholder }),
      SlashMenuExtension(slash, (ed, cmd, range) => {
        ed.chain().focus().deleteRange(range).run();
        const c = bridge.get().ctx;
        if (c) void runFromSurface(c, cmd);
      }),
      Extension.create({
        name: "composeShortcuts",
        addKeyboardShortcuts: () => ({
          "Mod-k": () => {
            const c = bridge.get().ctx;
            if (c) void runFromSurface(c, "link");
            return true;
          },
        }),
      }),
    ],
    editorProps: {
      attributes: {
        class: `cx-content${editable ? " is-editable" : ""}`,
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": label,
        "aria-expanded": "false",
        spellcheck: "true",
      },
      handleClickOn: (view, _pos, node, nodePos) => {
        const c = bridge.get().ctx;
        if (node.type.name === "date" && view.editable && c) {
          view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, nodePos)));
          const el = view.nodeDOM(nodePos) as HTMLElement | null;
          c.ui.set({
            input: {
              kind: "date",
              commandId: "date",
              anchor: el?.getBoundingClientRect() ?? new DOMRect(),
              pos: nodePos,
              initial: { date: node.attrs.date },
            },
          });
          return true;
        }
        return false;
      },
      handleDrop: (view, event, _slice, moved) => {
        const files = event.dataTransfer?.files;
        const c = bridge.get().ctx;
        if (moved || !files?.length || !c) return false;
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
        if (at)
          view.dispatch(view.state.tr.setSelection(Selection.near(view.state.doc.resolve(at.pos))));
        event.preventDefault();
        void insertFiles(c, [...files]);
        return true;
      },
      handlePaste: (_view, event) => {
        const files = [...(event.clipboardData?.files ?? [])];
        const c = bridge.get().ctx;
        if (!files.length || !c) return false;
        event.preventDefault();
        void insertFiles(c, files);
        return true;
      },
    },
  });

  const ctx = useMemo<ComposeCtx | null>(
    () => (editor ? { editor, ui, upload: (f) => bridge.get().upload(f), announce } : null),
    [editor, ui, announce, bridge],
  );
  useLayoutEffect(() => bridge.set({ ctx }), [bridge, ctx]);

  useEffect(() => {
    if (editor) editor.setEditable(editable);
  }, [editor, editable]);

  useEffect(() => {
    if (editor && onReady) onReady(editor);
  }, [editor, onReady]);

  // Equations ask to be edited by event; open the equation input on them.
  useEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom;
    const onEdit = (e: Event) => {
      const { pos, type } = (e as CustomEvent<EditNodeDetail>).detail;
      const node = editor.state.doc.nodeAt(pos);
      if (!node) return;
      editor.view.dispatch(
        editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, pos)),
      );
      const el = editor.view.nodeDOM(pos) as HTMLElement | null;
      const kind = type === "blockEquation" ? "equation" : "inlineEquation";
      ui.set({
        input: {
          kind,
          commandId: type,
          anchor: el?.getBoundingClientRect() ?? new DOMRect(),
          pos,
          initial: { latex: node.attrs.latex },
        },
      });
    };
    dom.addEventListener(EDIT_NODE_EVENT, onEdit);
    return () => dom.removeEventListener(EDIT_NODE_EVENT, onEdit);
  }, [editor, ui]);

  // Word count and onChange run when the editor is idle, never inside a transaction.
  const [words, setWords] = useState(0);
  useEffect(() => {
    if (!editor) return;
    let job = 0;
    const settle = () => {
      cancelIdle(job);
      job = idle(() => {
        setWords(editor.storage.characterCount.words());
        bridge.get().onChange?.(editor.getJSON());
      });
    };
    const first = idle(() => setWords(editor.storage.characterCount.words()));
    editor.on("update", settle);
    return () => {
      editor.off("update", settle);
      cancelIdle(job);
      cancelIdle(first);
    };
  }, [editor, bridge]);

  const [body, setBody] = useState<HTMLDivElement | null>(null);

  return (
    <Tooltip.Provider delayDuration={500} skipDelayDuration={300}>
      <div className={["cx-root", className].filter(Boolean).join(" ")} data-ai={undefined}>
        {ctx && editor ? (
          <ComposeContext.Provider value={ctx}>
            <AiSlot provider={ai}>
              {({ aiButton, takeover, askAi }) => (
                <>
                  {editable && (
                    <TopBar
                      end={
                        <>
                          {toolbarEnd}
                          {aiButton}
                        </>
                      }
                    />
                  )}
                  <div className="cx-body" ref={setBody}>
                    {takeover}
                    <EditorContent editor={editor} />
                    {editable && <BlockHandle container={body} />}
                  </div>
                  {editable && (
                    <>
                      <SelectionBar onAskAi={ai ? askAi : undefined} />
                      <TableBar />
                      <SlashMenu
                        store={slash}
                        onPick={(c) => {
                          const range = slash.get().range;
                          if (range) {
                            editor.chain().focus().deleteRange(range).run();
                            void runFromSurface(ctx, c);
                          }
                        }}
                      />
                      <InputLayer />
                    </>
                  )}
                  <div className="cx-status" aria-live="off">
                    <span>
                      {words} {words === 1 ? "word" : "words"}
                    </span>
                  </div>
                  <LiveRegion />
                </>
              )}
            </AiSlot>
          </ComposeContext.Provider>
        ) : (
          <div className="cx-content" aria-busy="true" aria-label={label} />
        )}
      </div>
    </Tooltip.Provider>
  );
}

async function insertFiles(ctx: ComposeCtx, files: File[]) {
  for (const file of files) {
    const kind = mediaCommandFor(file);
    try {
      const src = await ctx.upload(file);
      const args =
        kind === "file"
          ? { src, name: file.name, size: file.size, ...(file.type ? { mime: file.type } : {}) }
          : kind === "image"
            ? { src, alt: file.name.replace(/\.[^.]+$/, "") }
            : { src, title: file.name };
      const res = await executeCommand(ctx.editor, kind, args);
      ctx.announce(res.ok ? `Inserted ${file.name}` : res.error);
    } catch (e) {
      ctx.announce(`Could not insert ${file.name}: ${e instanceof Error ? e.message : e}`);
    }
  }
}

function LiveRegion() {
  const ctx = useContext(ComposeContext);
  const [text, setText] = useState("");
  useEffect(() => {
    if (!ctx) return;
    let last = ctx.ui.get().announcement.n;
    return ctx.ui.subscribe(() => {
      const a = ctx.ui.get().announcement;
      if (a.n !== last) {
        last = a.n;
        // Clear then set so identical messages are re-announced.
        setText("");
        requestAnimationFrame(() => setText(a.text));
      }
    });
  }, [ctx]);
  return (
    <div className="cx-sr-only" role="status" aria-live="polite" aria-atomic="true">
      {text}
    </div>
  );
}

export default ComposeEditor;
