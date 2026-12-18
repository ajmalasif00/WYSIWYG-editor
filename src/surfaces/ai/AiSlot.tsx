"use client";
import { BorderBeam } from "border-beam";
import { Sparkles } from "lucide-react";
import { lazy, Suspense, useRef, useState, type ReactNode } from "react";
import { Button, Tip } from "../core/ui";
import type { TakeoverHandle } from "./AiTakeover";
import { useCompose } from "../core/context";
import { useDarkTheme, useReducedMotion, useTabVisible, useTyping } from "./env";
import type { AiProvider } from "./types";

export type { AiProvider, AiRequest, AiResponse, AiCall } from "./types";

// The takeover loads on first use (hard rule 5). border-beam ships with the editor chunk because
// the AI button wears it (14.1 KB gzip, counted in the editor budget).
const loadTakeover = () => import("./AiTakeover");
const AiTakeover = lazy(loadTakeover);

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
  const [session, setSession] = useState<{ scope: "document" | "selection"; n: number } | null>(
    null,
  );
  const handle = useRef<TakeoverHandle | null>(null);
  const visible = useTabVisible();
  const reduced = useReducedMotion();
  const dark = useDarkTheme();
  const typing = useTyping(useCompose().editor.view.dom);

  if (!provider) return <>{children({ aiButton: null, takeover: null, askAi: () => {} })}</>;

  const open = (scope: "document" | "selection") =>
    setSession((s) => s ?? { scope, n: Date.now() });

  const button = (
    <Tip label={session ? "Close AI" : "Write or edit with AI"}>
      <Button
        icon={Sparkles}
        label="AI"
        className="cx-ai-btn"
        aria-pressed={!!session}
        onPointerEnter={() => void loadTakeover()}
        onFocus={() => void loadTakeover()}
        onClick={() => (session ? handle.current?.cancel() : open("document"))}
      >
        AI
      </Button>
    </Tip>
  );

  // The AI button wears border-beam's button preset. It rests while the takeover is open (the
  // takeover has its own beam) and while the user types (its keyframes run on the main thread),
  // pauses in a hidden tab, and is a static glow under reduced motion.
  const aiButton = reduced ? (
    <span className="cx-ai-btn-beam" data-static-glow="">
      {button}
    </span>
  ) : (
    <BorderBeam
      size="sm"
      colorVariant="ocean"
      theme={dark ? "dark" : "light"}
      active={!session && visible && !typing}
      duration={3.2}
      className="cx-ai-btn-beam"
    >
      {button}
    </BorderBeam>
  );

  const takeover = session ? (
    <Suspense
      fallback={<div className="cx-ai cx-ai-loading" aria-busy="true" aria-label="Loading AI" />}
    >
      <AiTakeover
        key={session.n}
        provider={provider}
        scope={session.scope}
        handleRef={handle}
        onClose={() => setSession(null)}
      />
    </Suspense>
  ) : null;

  return <>{children({ aiButton, takeover, askAi: () => open("selection") })}</>;
}
