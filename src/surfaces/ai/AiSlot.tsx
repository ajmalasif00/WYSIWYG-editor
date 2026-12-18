"use client";
import { Wand } from "lucide-react";
import { lazy, Suspense, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Tip } from "../core/ui";
import type { TakeoverHandle } from "./AiTakeover";
import { useCompose } from "../core/context";
import { useTabVisible, useTyping } from "./env";
import type { AiProvider } from "./types";

export type { AiProvider, AiRequest, AiResponse, AiCall } from "./types";

// The takeover and border-beam load on first use (hard rule 5).
const loadTakeover = () => import("./AiTakeover");
const AiTakeover = lazy(loadTakeover);

/** Ten 1.5 px sparks from the wand's tip: start offset, travel, duration, delay (libraries.dev). */
const SPARKS = (
  [
    [-1, -3, 0, -11, 900, 0],
    [2, -2, 9, -9, 1000, 120],
    [2, 5, 9, 9, 950, 240],
    [-5, -2, -9, -9, 1000, 360],
    [3, 1, 12, 1, 920, 480],
    [-1, -3, 0, -11, 950, 520],
    [2, -2, 9, -9, 900, 650],
    [2, 5, 9, 9, 1000, 760],
    [-5, -2, -9, -9, 930, 180],
    [3, 1, 12, 1, 980, 300],
  ] as const
).map(
  ([ox, oy, sx, sy, sd, delay]) =>
    ({
      "--ox": `${ox}px`,
      "--oy": `${oy}px`,
      "--sx": `${sx}px`,
      "--sy": `${sy}px`,
      "--sd": `${sd}ms`,
      "--sdelay": `${delay}ms`,
    }) as CSSProperties,
);

/**
 * The AI button (its own control, outside the four categories) and the takeover it opens.
 * Without a provider nothing renders and "Ask AI" is hidden.
 */
export function AiSlot({
  provider,
  children,
}: {
  provider?: AiProvider;
  children: (slots: { aiButton: ReactNode; takeover: ReactNode; askAi: () => void }) => ReactNode;
}) {
  // `leaving`: the takeover has handed the editor back and is playing its exit.
  const [session, setSession] = useState<{
    scope: "document" | "selection";
    n: number;
    leaving?: boolean;
  } | null>(null);
  const handle = useRef<TakeoverHandle | null>(null);
  const visible = useTabVisible();
  const typing = useTyping(useCompose().editor.view.dom);

  if (!provider) return <>{children({ aiButton: null, takeover: null, askAi: () => {} })}</>;

  const open = (scope: "document" | "selection") =>
    setSession((s) => (s && !s.leaving ? s : { scope, n: Date.now() }));
  const active = !!session && !session.leaving;

  // The "Compose with AI" pill: libraries.dev's Pro button (MIT), as on its "Tune in Studio"
  // button. A colour wash drifts round the rim and sparks fly from the wand on hover. The wash
  // rests while the user types (it repaints on the main thread), while the takeover is open, and
  // in a hidden tab; under reduced motion it holds its first frame (ui.css).
  const aiButton = (
    <Tip label={active ? "Close AI" : "Write or edit with AI"}>
      <button
        type="button"
        className="cx-ai-btn"
        aria-label="Compose with AI"
        aria-pressed={active}
        data-resting={active || typing || !visible ? "" : undefined}
        onPointerEnter={() => void loadTakeover()}
        onFocus={() => void loadTakeover()}
        onClick={() => (active ? handle.current?.cancel() : open("document"))}
      >
        <Wand size={16} strokeWidth={2} aria-hidden />
        <span className="cx-ai-btn-sparks" aria-hidden>
          {SPARKS.map((s, i) => (
            <i key={i} style={s} />
          ))}
        </span>
        <span className="cx-ai-btn-label">
          <span className="cx-ai-btn-long">Compose with </span>AI
        </span>
      </button>
    </Tip>
  );

  const n = session?.n;
  const takeover = session ? (
    <Suspense
      fallback={<div className="cx-ai cx-ai-loading" aria-busy="true" aria-label="Loading AI" />}
    >
      <AiTakeover
        key={session.n}
        provider={provider}
        scope={session.scope}
        handleRef={handle}
        onLeave={() => setSession((s) => (s && s.n === n ? { ...s, leaving: true } : s))}
        onClose={() => setSession((s) => (s?.n === n ? null : s))}
      />
    </Suspense>
  ) : null;

  return <>{children({ aiButton, takeover, askAi: () => open("selection") })}</>;
}
