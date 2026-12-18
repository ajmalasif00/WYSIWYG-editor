"use client";
import { NodeSelection } from "@tiptap/pm/state";
import { ExternalLink, Upload } from "lucide-react";
import { Popover } from "radix-ui";
import {
  lazy,
  Suspense,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { executeCommand, getCommand } from "@/registry";
import { toEmbedUrl } from "@/editor/extensions/media";
import { loadKatex, renderLatex } from "@/editor/extensions/equation";
import { todayIso } from "@/editor/extensions/date";
import { useCompose, type InputRequest } from "../core/context";
import { armInsertMotion } from "../core/run";
import { useStore } from "../core/store";
import { Button } from "../core/ui";

const EmojiPicker = lazy(() => import("./EmojiPicker"));

const TITLES: Partial<Record<InputRequest["kind"], string>> = {
  link: "Link",
  image: "Image",
  video: "Video",
  audio: "Audio",
  file: "File",
  embed: "Embed",
  emoji: "Emoji",
  date: "Date",
  equation: "Equation",
  inlineEquation: "Inline equation",
};

/** Popover for commands that need input before they run. Anchored to the trigger or caret. */
export function InputLayer() {
  const ctx = useCompose();
  const { editor, ui } = ctx;
  const input = useStore(ui, (s) => s.input);
  const anchorRef = useMemo(
    () => ({ current: { getBoundingClientRect: () => ui.get().input?.anchor ?? new DOMRect() } }),
    [ui],
  );

  const close = (refocus = true) => {
    ui.set({ input: null });
    if (refocus) requestAnimationFrame(() => editor.commands.focus());
  };

  const submit = async (args: Record<string, unknown>) => {
    if (!input) return { ok: false as const, error: "Nothing to apply" };
    if (input.pos != null) {
      editor.view.dispatch(
        editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, input.pos)),
      );
    }
    if (input.pos == null) armInsertMotion(editor, getCommand(input.commandId));
    const res = await executeCommand(editor, input.commandId, args);
    if (res.ok) {
      ctx.announce(`${getCommand(input.commandId).label} applied`);
      close();
    }
    return res;
  };

  return (
    <Popover.Root open={!!input} onOpenChange={(o) => !o && close()}>
      <Popover.Anchor virtualRef={anchorRef} />
      <Popover.Portal>
        {input && (
          <Popover.Content
            className={input.kind === "emoji" ? "cx-pop cx-emoji" : "cx-pop"}
            side="bottom"
            align="start"
            sideOffset={8}
            collisionPadding={8}
            aria-label={TITLES[input.kind]}
            onEscapeKeyDown={() => close()}
          >
            {input.kind === "link" && <LinkForm submit={submit} />}
            {(input.kind === "image" ||
              input.kind === "video" ||
              input.kind === "audio" ||
              input.kind === "file") && <MediaForm kind={input.kind} submit={submit} />}
            {input.kind === "embed" && <EmbedForm submit={submit} />}
            {input.kind === "date" && (
              <DateForm
                submit={submit}
                initial={input.initial?.date as string | undefined}
                update={input.pos != null}
              />
            )}
            {(input.kind === "equation" || input.kind === "inlineEquation") && (
              <EquationForm
                submit={submit}
                display={input.kind === "equation"}
                initial={(input.initial?.latex as string) ?? ""}
                update={input.pos != null}
              />
            )}
            {input.kind === "emoji" && (
              <Suspense fallback={<p className="cx-hint">Loading emoji…</p>}>
                <EmojiPicker onPick={(emoji) => submit({ emoji })} />
              </Suspense>
            )}
          </Popover.Content>
        )}
      </Popover.Portal>
    </Popover.Root>
  );
}

type Submit = (
  args: Record<string, unknown>,
) => Promise<{ ok: true } | { ok: false; error: string }>;

function Form({
  onSubmit,
  children,
}: {
  onSubmit: () => Promise<string | null>;
  children: ReactNode;
}) {
  const [error, setError] = useState<string | null>(null);
  const handle = async (e: FormEvent) => {
    e.preventDefault();
    setError(await onSubmit());
  };
  return (
    <form onSubmit={handle} noValidate>
      {children}
      {error && (
        <p className="cx-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

const result = async (p: ReturnType<Submit>) => {
  const r = await p;
  return r.ok ? null : r.error.replace(/^args\.\w+: /, "");
};

/** Add https:// to bare domains; leave other schemes alone. */
export function normalizeUrl(raw: string): string {
  const v = raw.trim();
  if (!v) return v;
  if (/^[a-z][a-z0-9+.-]*:/i.test(v) || v.startsWith("/") || v.startsWith("#")) return v;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return `mailto:${v}`;
  return `https://${v}`;
}

function LinkForm({ submit }: { submit: Submit }) {
  const { editor } = useCompose();
  const id = useId();
  const current = editor.getAttributes("link").href as string | undefined;
  const needsText = editor.state.selection.empty && !editor.isActive("link");
  const [href, setHref] = useState(current ?? "");
  const [text, setText] = useState("");
  return (
    <Form
      onSubmit={() =>
        href.trim()
          ? result(submit({ href: normalizeUrl(href), ...(needsText && text ? { text } : {}) }))
          : Promise.resolve("Enter a URL")
      }
    >
      <div className="cx-field">
        <label htmlFor={`${id}-url`}>URL</label>
        <input
          id={`${id}-url`}
          className="cx-input"
          value={href}
          onChange={(e) => setHref(e.target.value)}
          placeholder="https://example.com"
          autoFocus
          inputMode="url"
          autoComplete="url"
        />
      </div>
      {needsText && (
        <div className="cx-field">
          <label htmlFor={`${id}-text`}>Text</label>
          <input
            id={`${id}-text`}
            className="cx-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Shown instead of the URL"
          />
        </div>
      )}
      <div className="cx-actions">
        {current && (
          <>
            <Button
              variant="outline"
              className="cx-spacer"
              icon={ExternalLink}
              label="Open"
              onClick={() => window.open(current, "_blank", "noopener,noreferrer")}
            />
            <Button variant="outline" label="Remove link" onClick={() => submit({ href: null })} />
          </>
        )}
        <Button type="submit" variant="solid" label={current ? "Update" : "Apply"} />
      </div>
    </Form>
  );
}

const ACCEPT = { image: "image/*", video: "video/*", audio: "audio/*", file: "*/*" } as const;

function MediaForm({
  kind,
  submit,
}: {
  kind: "image" | "video" | "audio" | "file";
  submit: Submit;
}) {
  const { upload } = useCompose();
  const id = useId();
  const [tab, setTab] = useState<"upload" | "link">("upload");
  const [url, setUrl] = useState("");
  const [alt, setAlt] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const label = getCommand(kind).label;

  const fromFile = async (file?: File | null) => {
    if (!file) return;
    if (kind !== "file" && !file.type.startsWith(kind)) {
      setError(`Choose ${kind === "image" ? "an image" : `a ${kind}`} file`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const src = await upload(file);
      const args =
        kind === "file"
          ? { src, name: file.name, size: file.size, ...(file.type ? { mime: file.type } : {}) }
          : kind === "image"
            ? { src, alt: alt || file.name.replace(/\.[^.]+$/, "") }
            : { src, title: file.name };
      const r = await submit(args);
      if (!r.ok) setError(r.error);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="cx-tabs" role="group" aria-label={`${label} source`}>
        <Button label="Upload" aria-pressed={tab === "upload"} onClick={() => setTab("upload")} />
        <Button label="Link" aria-pressed={tab === "link"} onClick={() => setTab("link")} />
      </div>
      {tab === "upload" ? (
        <>
          <button
            type="button"
            className="cx-drop"
            data-over={over || undefined}
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              void fromFile(e.dataTransfer.files[0]);
            }}
            disabled={busy}
            autoFocus
          >
            <Upload size={20} aria-hidden />
            <span>
              {busy
                ? "Uploading…"
                : `Choose or drop ${kind === "image" ? "an image" : `a ${kind}`}`}
            </span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPT[kind]}
            hidden
            onChange={(e) => void fromFile(e.target.files?.[0])}
          />
          {kind === "image" && (
            <div className="cx-field" style={{ marginTop: 10 }}>
              <label htmlFor={`${id}-alt`}>Alternative text</label>
              <input
                id={`${id}-alt`}
                className="cx-input"
                value={alt}
                onChange={(e) => setAlt(e.target.value)}
                placeholder="Describe the image"
              />
            </div>
          )}
          {error && (
            <p className="cx-error" role="alert">
              {error}
            </p>
          )}
        </>
      ) : (
        <Form
          onSubmit={() => {
            if (!url.trim()) return Promise.resolve("Enter a URL");
            const src = normalizeUrl(url);
            const name = decodeURIComponent(src.split("/").pop()?.split("?")[0] || "File");
            const args =
              kind === "file"
                ? { src, name }
                : kind === "image"
                  ? { src, ...(alt ? { alt } : {}) }
                  : { src };
            return result(submit(args));
          }}
        >
          <div className="cx-field">
            <label htmlFor={`${id}-url`}>{label} URL</label>
            <input
              id={`${id}-url`}
              className="cx-input"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://"
              autoFocus
              inputMode="url"
            />
          </div>
          {kind === "image" && (
            <div className="cx-field">
              <label htmlFor={`${id}-alt2`}>Alternative text</label>
              <input
                id={`${id}-alt2`}
                className="cx-input"
                value={alt}
                onChange={(e) => setAlt(e.target.value)}
                placeholder="Describe the image"
              />
            </div>
          )}
          <div className="cx-actions">
            <Button type="submit" variant="solid" label={`Insert ${label.toLowerCase()}`} />
          </div>
        </Form>
      )}
    </div>
  );
}

function EmbedForm({ submit }: { submit: Submit }) {
  const id = useId();
  const [url, setUrl] = useState("");
  return (
    <Form
      onSubmit={() => {
        const src = toEmbedUrl(normalizeUrl(url));
        return src ? result(submit({ src })) : Promise.resolve("Enter an https link");
      }}
    >
      <div className="cx-field">
        <label htmlFor={`${id}-url`}>Page or video URL</label>
        <input
          id={`${id}-url`}
          className="cx-input"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://youtube.com/watch?v=…"
          autoFocus
          inputMode="url"
        />
      </div>
      <p className="cx-hint">
        YouTube, Vimeo and Loom links become players. Other https pages embed as they are.
      </p>
      <div className="cx-actions">
        <Button type="submit" variant="solid" label="Embed" />
      </div>
    </Form>
  );
}

function DateForm({
  submit,
  initial,
  update,
}: {
  submit: Submit;
  initial?: string;
  update: boolean;
}) {
  const id = useId();
  const [date, setDate] = useState(initial ?? todayIso());
  return (
    <Form onSubmit={() => (date ? result(submit({ date })) : Promise.resolve("Choose a date"))}>
      <div className="cx-field">
        <label htmlFor={`${id}-date`}>Date</label>
        <input
          id={`${id}-date`}
          type="date"
          className="cx-input"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          autoFocus
        />
      </div>
      <div className="cx-actions">
        {!update && (
          <Button
            variant="outline"
            className="cx-spacer"
            label="Today"
            onClick={() => submit({ date: todayIso() })}
          />
        )}
        <Button type="submit" variant="solid" label={update ? "Update" : "Insert date"} />
      </div>
    </Form>
  );
}

function EquationForm({
  submit,
  display,
  initial,
  update,
}: {
  submit: Submit;
  display: boolean;
  initial: string;
  update: boolean;
}) {
  const id = useId();
  const [latex, setLatex] = useState(initial);
  const [html, setHtml] = useState<string>("");
  useEffect(() => {
    let live = true;
    loadKatex().then((k) => live && setHtml(renderLatex(k, latex, display)));
    return () => {
      live = false;
    };
  }, [latex, display]);
  return (
    <Form
      onSubmit={() =>
        latex.trim() ? result(submit({ latex })) : Promise.resolve("Write an equation")
      }
    >
      <div className="cx-field">
        <label htmlFor={`${id}-tex`}>LaTeX</label>
        <textarea
          id={`${id}-tex`}
          className="cx-textarea"
          value={latex}
          onChange={(e) => setLatex(e.target.value)}
          placeholder="e^{i\pi} + 1 = 0"
          autoFocus
          spellCheck={false}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey))
              e.currentTarget.form?.requestSubmit();
          }}
        />
      </div>
      <div
        className="cx-preview"
        aria-live="polite"
        aria-label="Preview"
        dangerouslySetInnerHTML={{ __html: html }}
      />
      <div className="cx-actions">
        <Button type="submit" variant="solid" label={update ? "Update" : "Insert"} />
      </div>
    </Form>
  );
}
