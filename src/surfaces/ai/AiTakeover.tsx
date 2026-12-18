"use client";
import { BorderBeam } from "border-beam";
import { ArrowUp, Check, Mic, MicOff, RotateCcw, Square, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DUR, fadeIn, riseIn } from "@/motion";
import { aiTools } from "@/registry";
import { useCompose } from "../core/context";
import { useReducedMotion, useTabVisible } from "./env";
import { Button } from "../core/ui";
import {
  captureBase,
  commitPreview,
  previewItems,
  restoreBase,
  toItems,
  type ReviewItem,
} from "./session";
import type { AiProvider } from "./types";

/**
 * AI takeover (DESIGN.md "AI button and takeover"). Loaded on first use with border-beam.
 * Flow: compose (type or speak) → working → review (accept or reject, all or one by one) → done.
 * Every change runs through registry commands; nothing edits the document by a side door.
 */

type Phase = "compose" | "listening" | "working" | "review" | "error";

export type TakeoverHandle = { cancel: () => void };

const ANNOUNCE: Record<Phase, string> = {
  compose: "AI prompt, type or speak",
  listening: "Listening",
  working: "AI is working",
  review: "Review AI changes",
  error: "",
};

/* border-beam's colourful palette sizes its colour blobs in px for a ~376 × 148 card, so on a
   whole editor the colour shows only in passing. This restates the same stroke and inner glow
   (palette, positions and highlight from border-beam 1.4.1) with the blob sizes as percentages of
   that card, so the editor reads like libraries.dev/beam's prompt card scaled up. */
const PALETTE: [string, string, number, number][] = [
  ["255, 50, 100", "33% -7.4%", 70, 40],
  ["40, 140, 255", "12% -5%", 60, 35],
  ["50, 200, 80", "2.1% 68.3%", 40, 70],
  ["30, 185, 170", "2.1% 68.3%", 20, 35],
  ["100, 70, 255", "74.4% 100%", 180, 32],
  ["40, 140, 255", "55% 100%", 85, 26],
  ["255, 120, 40", "93.9% 0%", 74, 32],
  ["240, 50, 180", "100% 27.1%", 26, 42],
  ["180, 40, 240", "100% 27.1%", 52, 48],
];
const pct = (px: number, of: number) => `${((px / of) * 100).toFixed(1)}%`;
const blobs = (scale: number, alpha: string) =>
  PALETTE.map(
    ([rgb, at, w, h]) =>
      `radial-gradient(ellipse ${pct(w * scale, 376)} ${pct(h * scale, 148)} at ${at}, rgba(${rgb}, ${alpha}), transparent)`,
  ).join(",");
const highlight = (dark: boolean) => {
  const c = dark ? "255, 255, 255" : "0, 0, 0";
  const a = dark ? [0.1, 0.3, 0.6, 0.75] : [0.08, 0.2, 0.4, 0.55];
  return `conic-gradient(from var(--beam-angle-{id}), transparent 0%, transparent 54%, rgba(${c}, ${a[0]}) 57%, rgba(${c}, ${a[1]}) 60%, rgba(${c}, ${a[2]}) 63%, rgba(${c}, ${a[3]}) 66%, rgba(${c}, ${a[2]}) 69%, rgba(${c}, ${a[1]}) 72%, rgba(${c}, ${a[0]}) 75%, transparent 78%, transparent 100%)`;
};
// Brighter than the card preset: the stroke, inner glow and bloom are multipliers on border-beam's
// own opacities (0.26 / 0.42 / 0.38 dark; lower in light), raised so the edge reads at a glance.
const frameBeamCss = (dark: boolean) => `
[data-beam="{id}"] {
  --beam-stroke-opacity: ${dark ? 3.2 : 5} !important;
  --beam-inner-opacity: ${dark ? 1.9 : 2.4} !important;
  --beam-bloom-opacity: ${dark ? 1.8 : 2.2} !important;
}
[data-beam="{id}"][data-active]::after, [data-beam="{id}"][data-fading]::after {
  background: ${highlight(dark)}, ${blobs(1, "1")};
}
[data-beam="{id}"][data-active]::before, [data-beam="{id}"][data-fading]::before {
  background: ${blobs(0.9, "0.45")};
}`;

/* ---------- Speech (Web Speech API; DESIGN.md open decision 2: browser recognition) ---------- */

type Recognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult:
    | ((e: {
        resultIndex: number;
        results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
      }) => void)
    | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
};
type RecognitionCtor = new () => Recognition;

function speechCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export default function AiTakeover({
  provider,
  scope,
  onClose,
  onLeave,
  handleRef,
}: {
  provider: AiProvider;
  scope: "document" | "selection";
  /** The exit motion has finished: unmount. */
  onClose: () => void;
  /** The takeover is closing (the editor is already back); its exit motion is still playing. */
  onLeave: () => void;
  handleRef: { current: TakeoverHandle | null };
}) {
  const ctx = useCompose();
  const { editor, ui, announce } = ctx;
  const promptId = useId();
  const [phase, setPhase] = useState<Phase>("compose");
  const [closing, setClosing] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [base] = useState(() => captureBase(editor));
  const [selectionText] = useState(() =>
    scope === "selection" ? editor.state.doc.textBetween(base.from, base.to, "\n") : "",
  );
  const [wasEditable] = useState(() => editor.isEditable);
  const [minHeight] = useState(() =>
    Math.round(Math.min(480, Math.max(180, editor.view.dom.getBoundingClientRect().height))),
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recRef = useRef<Recognition | null>(null);
  const visible = useTabVisible();
  const reduced = useReducedMotion();
  const [canSpeak] = useState(() => !!speechCtor());
  const [frame] = useState(() => editor.view.dom.closest<HTMLElement>(".cx-root"));
  const [dark] = useState(
    () => !!editor.view.dom.closest(".dark") || document.documentElement.classList.contains("dark"),
  );

  // Own the editor while open: read-only, chrome disabled, document hidden while composing.
  useLayoutEffect(() => {
    ui.set({ aiActive: true });
    editor.setEditable(false);
    return () => {
      ui.set({ aiActive: false });
      editor.setEditable(wasEditable);
    };
  }, [editor, ui, wasEditable]);

  useLayoutEffect(() => {
    const body = rootRef.current?.closest<HTMLElement>(".cx-body");
    if (!body) return;
    if (closing) return;
    body.dataset.aiPhase = phase === "review" ? "review" : "compose";
    return () => {
      delete body.dataset.aiPhase;
    };
  }, [phase, closing]);

  // Motion between phases (DESIGN.md catalogue): the document fades back in whenever it returns
  // (review, or closing from compose), and the review card rises in. WAAPI only, so nothing is
  // written to the engine's DOM.
  const docHidden = !closing && phase !== "review";
  const wasHidden = useRef(docHidden);
  useLayoutEffect(() => {
    if (wasHidden.current && !docHidden) {
      fadeIn(editor.view.dom);
      if (phase === "review" && panelRef.current) riseIn(panelRef.current);
    }
    wasHidden.current = docHidden;
  }, [docHidden, phase, editor]);

  // A transition can carry its own announcement (e.g. "AI stopped") instead of the default.
  const nextAnnouncement = useRef<string | null>(null);
  useEffect(() => {
    const text = nextAnnouncement.current ?? ANNOUNCE[phase];
    nextAnnouncement.current = null;
    if (text) announce(text);
    if (phase === "compose") fieldRef.current?.focus();
  }, [phase, announce]);

  const stopListening = () => {
    recRef.current?.stop();
    recRef.current = null;
  };

  // Closing gives the editor back at once, then lets the exit play before unmounting: the beam's
  // own fade-out (0.5 s in border-beam) from compose, the card's fade from review.
  const closeTimer = useRef(0);
  useEffect(() => () => clearTimeout(closeTimer.current), []);
  const finish = (outcome: "applied" | "discarded") => {
    if (closing) return;
    stopListening();
    abortRef.current?.abort();
    if (outcome === "applied") commitPreview(editor);
    else restoreBase(editor, base);
    setClosing(true);
    ui.set({ aiActive: false });
    editor.setEditable(wasEditable);
    onLeave();
    const exit =
      phase === "review" ? (reduced ? DUR.reduced : DUR.menuOut) : reduced ? 0 : DUR.beamFade;
    closeTimer.current = window.setTimeout(onClose, exit);
    announce(outcome === "applied" ? "AI changes applied" : "AI closed, document unchanged");
    requestAnimationFrame(() => editor.commands.focus());
  };

  // The AI button calls this to close the takeover.
  useLayoutEffect(() => {
    handleRef.current = { cancel: () => finish("discarded") };
    return () => {
      handleRef.current = null;
    };
  });

  const submit = async () => {
    const text = prompt.trim();
    if (!text || phase === "working") return;
    stopListening();
    setPhase("working");
    setError("");
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      restoreBase(editor, base);
      const res = await provider.run(
        {
          prompt: text,
          scope,
          ...(selectionText ? { selectionText } : {}),
          document: editor.getJSON(),
          tools: aiTools(),
        },
        { signal: ac.signal },
      );
      if (ac.signal.aborted) return;
      const ran = await previewItems(editor, base, toItems(res.calls));
      setItems(ran);
      setMessage(res.message ?? "");
      setPhase("review");
    } catch (e) {
      if (ac.signal.aborted) return;
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg || "The AI request failed.");
      setPhase("error");
      announce(`AI error: ${msg}`);
    } finally {
      if (abortRef.current === ac) abortRef.current = null;
    }
  };

  const stopWorking = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    nextAnnouncement.current = "AI stopped";
    setPhase("compose");
  };

  const toggleItem = async (i: number) => {
    const next = items.map((it, n) => (n === i ? { ...it, keep: !it.keep } : it));
    setItems(await previewItems(editor, base, next));
  };

  const revise = () => {
    restoreBase(editor, base);
    setItems([]);
    setMessage("");
    setPhase("compose");
  };

  const listen = () => {
    const Ctor = speechCtor();
    if (!Ctor) return;
    if (recRef.current) {
      stopListening();
      setPhase("compose");
      return;
    }
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = document.documentElement.lang || navigator.language;
    const before = prompt ? `${prompt.trimEnd()} ` : "";
    let finalText = "";
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      setPrompt(before + finalText + interim);
    };
    rec.onerror = (e) => {
      announce(
        e.error === "not-allowed"
          ? "Microphone permission was denied"
          : `Voice input stopped: ${e.error}`,
      );
    };
    rec.onend = () => {
      if (recRef.current === rec) {
        recRef.current = null;
        setPhase((p) => (p === "listening" ? "compose" : p));
      }
    };
    recRef.current = rec;
    rec.start();
    setPhase("listening");
  };

  useEffect(() => () => recRef.current?.stop(), []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "Escape" || closing) return;
    e.preventDefault();
    e.stopPropagation();
    if (phase === "working") stopWorking();
    else if (phase === "listening") {
      stopListening();
      setPhase("compose");
    } else finish("discarded");
  };

  const composing = phase === "compose" || phase === "listening" || phase === "working";
  const kept = items.filter((i) => i.keep && i.ok).length;

  const panel = (
    <div
      ref={panelRef}
      className="cx-ai-panel"
      data-phase={phase}
      style={composing || phase === "error" ? { minHeight } : undefined}
    >
      {composing || phase === "error" ? (
        <>
          {selectionText && (
            <p className="cx-ai-scope">
              <span className="cx-ai-scope-label">Acting on the selection</span>
              <q>
                {selectionText.length > 160 ? `${selectionText.slice(0, 160)}…` : selectionText}
              </q>
            </p>
          )}
          <textarea
            id={promptId}
            ref={fieldRef}
            className="cx-ai-field"
            aria-label="AI prompt"
            value={prompt}
            readOnly={phase === "working"}
            aria-busy={phase === "working"}
            aria-describedby={phase === "error" ? `${promptId}-err` : undefined}
            placeholder={
              scope === "selection"
                ? "What should AI do with the selection?"
                : "Ask AI to write or edit…"
            }
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void submit();
              }
            }}
          />
          {phase === "error" && (
            <p id={`${promptId}-err`} className="cx-ai-error">
              {error}
            </p>
          )}
          <div className="cx-ai-actions">
            {canSpeak && phase !== "working" && (
              <Button
                className="cx-ai-chip"
                icon={phase === "listening" ? MicOff : Mic}
                label={phase === "listening" ? "Stop listening" : "Speak"}
                aria-pressed={phase === "listening"}
                onClick={listen}
              />
            )}
            {phase === "listening" && (
              <span className="cx-ai-listening" aria-hidden>
                <span className="cx-ai-dot" /> Listening
              </span>
            )}
            {phase === "working" && (
              <span className="cx-ai-status" aria-hidden>
                Working…
              </span>
            )}
            <span className="cx-ai-spacer" />
            <Button className="cx-ai-chip" label="Cancel" onClick={() => finish("discarded")} />
            {phase === "working" ? (
              <Button
                className="cx-ai-chip cx-ai-go"
                icon={Square}
                label="Stop"
                onClick={stopWorking}
              />
            ) : phase === "error" ? (
              <Button
                className="cx-ai-chip cx-ai-go"
                icon={RotateCcw}
                label="Retry"
                onClick={() => void submit()}
              />
            ) : (
              <Button
                className="cx-ai-chip cx-ai-go"
                icon={ArrowUp}
                label="Send"
                disabled={!prompt.trim()}
                onClick={() => void submit()}
              />
            )}
          </div>
        </>
      ) : (
        <section aria-label="Review AI changes" className="cx-ai-review">
          <h2 className="cx-ai-title">Review AI changes</h2>
          {message && <p className="cx-ai-message">{message}</p>}
          {items.length === 0 ? (
            <p className="cx-ai-message">The AI suggested no changes.</p>
          ) : (
            <ul className="cx-ai-list">
              {items.map((it, i) => (
                <li key={i} data-failed={it.ok === false || undefined}>
                  <label className="cx-ai-item">
                    <input type="checkbox" checked={it.keep} onChange={() => void toggleItem(i)} />
                    <span className="cx-ai-item-label">{it.label}</span>
                    {it.reason && <span className="cx-ai-item-reason">{it.reason}</span>}
                    {it.ok === false && (
                      <span className="cx-ai-item-error">Not applied: {it.error}</span>
                    )}
                  </label>
                </li>
              ))}
            </ul>
          )}
          <div className="cx-ai-actions">
            <Button
              className="cx-ai-chip"
              icon={RotateCcw}
              label="Revise prompt"
              onClick={revise}
            />
            <span className="cx-ai-spacer" />
            <Button
              className="cx-ai-chip"
              icon={X}
              label="Reject"
              onClick={() => finish("discarded")}
            />
            <Button
              className="cx-ai-chip cx-ai-go"
              icon={Check}
              label="Accept"
              disabled={kept === 0}
              onClick={() => finish("applied")}
            >
              {items.length > 1 ? `Accept ${kept} of ${items.length}` : "Accept"}
            </Button>
          </div>
        </section>
      )}
    </div>
  );

  const beamOn = composing && visible && !closing;
  return (
    <div
      ref={rootRef}
      className="cx-ai"
      data-phase={phase}
      data-closing={(closing && phase === "review") || undefined}
      role="region"
      aria-label="AI"
      onKeyDown={onKeyDown}
    >
      {closing && phase !== "review" ? null : panel}
      {/* The beam rides the whole editor's edge, not a box inside it (DESIGN.md "AI takeover").
          It is an overlay in the editor frame, so nothing in the editor remounts. */}
      {frame &&
        createPortal(
          <div
            className="cx-ai-frame"
            aria-hidden
            data-static-glow={(reduced && composing && !closing) || undefined}
            data-error={phase === "error" || undefined}
          >
            {!reduced && (
              <BorderBeam
                // libraries.dev/beam's colourful md preset, slowed 10× at the owner's request so it
                // stays in the background (19.6 s a lap composing, 11 s working).
                size="md"
                colorVariant="colorful"
                theme={dark ? "dark" : "light"}
                active={beamOn}
                duration={phase === "working" ? 11 : 19.6}
                css={frameBeamCss(dark)}
                brightness={dark ? 1.5 : 1.3}
                className="cx-ai-frame-beam"
              >
                <div className="cx-ai-frame-fill" />
              </BorderBeam>
            )}
          </div>,
          frame,
        )}
    </div>
  );
}
