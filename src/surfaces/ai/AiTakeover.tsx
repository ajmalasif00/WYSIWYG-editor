"use client";
import { BorderBeam } from "border-beam";
import { ArrowUp, Check, Mic, MicOff, RotateCcw, Square, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { aiTools } from "@/registry";
import { prefersReducedMotion } from "@/motion";
import { useCompose } from "../core/context";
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

// The md presets bake a faint stroke into border-beam's opacity calc (0.12 light, 0.26 dark);
// these are multipliers on it, so the beam reads as the takeover's border (~0.75).
const beamCss = (dark: boolean) => `[data-beam="{id}"] {
  --beam-stroke-opacity: ${dark ? 3 : 6} !important;
  --beam-inner-opacity: ${dark ? 1.2 : 1.6} !important;
}`;

/* ---------- Environment hooks (tab visibility, reduced motion, theme) ---------- */

const subscribeVisibility = (cb: () => void) => {
  document.addEventListener("visibilitychange", cb);
  return () => document.removeEventListener("visibilitychange", cb);
};
const useTabVisible = () =>
  useSyncExternalStore(
    subscribeVisibility,
    () => document.visibilityState === "visible",
    () => true,
  );

const subscribeMotion = (cb: () => void) => {
  const mq = matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
const useReducedMotion = () =>
  useSyncExternalStore(subscribeMotion, prefersReducedMotion, () => false);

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
  handleRef,
}: {
  provider: AiProvider;
  scope: "document" | "selection";
  onClose: () => void;
  handleRef: { current: TakeoverHandle | null };
}) {
  const ctx = useCompose();
  const { editor, ui, announce } = ctx;
  const promptId = useId();
  const [phase, setPhase] = useState<Phase>("compose");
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
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recRef = useRef<Recognition | null>(null);
  const visible = useTabVisible();
  const reduced = useReducedMotion();
  const [canSpeak] = useState(() => !!speechCtor());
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
    body.dataset.aiPhase = phase === "review" ? "review" : "compose";
    return () => {
      delete body.dataset.aiPhase;
    };
  }, [phase]);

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

  const finish = (outcome: "applied" | "discarded") => {
    stopListening();
    abortRef.current?.abort();
    if (outcome === "applied") commitPreview(editor);
    else restoreBase(editor, base);
    onClose();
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
    if (e.key !== "Escape") return;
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
          <label htmlFor={promptId} className="cx-sr-only">
            AI prompt
          </label>
          <textarea
            id={promptId}
            ref={fieldRef}
            className="cx-ai-field"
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
            {canSpeak && phase !== "working" && (
              <Button
                icon={phase === "listening" ? MicOff : Mic}
                label={phase === "listening" ? "Stop listening" : "Speak"}
                aria-pressed={phase === "listening"}
                onClick={listen}
              />
            )}
            <Button icon={X} label="Cancel" onClick={() => finish("discarded")} />
            {phase === "working" ? (
              <Button icon={Square} label="Stop" variant="outline" onClick={stopWorking} />
            ) : phase === "error" ? (
              <Button
                icon={RotateCcw}
                label="Retry"
                variant="solid"
                onClick={() => void submit()}
              />
            ) : (
              <Button
                icon={ArrowUp}
                label="Send"
                variant="solid"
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
            <Button icon={RotateCcw} label="Revise prompt" onClick={revise} />
            <span className="cx-ai-spacer" />
            <Button icon={X} label="Reject" onClick={() => finish("discarded")} />
            <Button
              icon={Check}
              label="Accept"
              variant="solid"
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

  const beamOn = composing && visible;
  return (
    <div
      ref={rootRef}
      className="cx-ai"
      data-phase={phase}
      role="region"
      aria-label="AI"
      onKeyDown={onKeyDown}
    >
      {composing && !reduced ? (
        <BorderBeam
          size="md"
          colorVariant="ocean"
          theme={dark ? "dark" : "light"}
          active={beamOn}
          duration={phase === "working" ? 1.1 : 2.6}
          strength={1}
          // The presets are tuned for subtle cards; a takeover needs the beam to read as the border.
          css={beamCss(dark)}
          className="cx-ai-beam"
        >
          {panel}
        </BorderBeam>
      ) : (
        <div className="cx-ai-beam" data-static-glow={composing || undefined}>
          {panel}
        </div>
      )}
    </div>
  );
}
