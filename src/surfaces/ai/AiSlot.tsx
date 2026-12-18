"use client";
import { Sparkles } from "lucide-react";
import { lazy, Suspense, useRef, useState, type ReactNode } from "react";
import { Button, Tip } from "../core/ui";
import type { TakeoverHandle } from "./AiTakeover";
import type { AiProvider } from "./types";

export type { AiProvider, AiRequest, AiResponse, AiCall } from "./types";

// The takeover and border-beam load on first use (hard rule 5).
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

  if (!provider) return <>{children({ aiButton: null, takeover: null, askAi: () => {} })}</>;

  const open = (scope: "document" | "selection") =>
    setSession((s) => s ?? { scope, n: Date.now() });

  const aiButton = (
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
