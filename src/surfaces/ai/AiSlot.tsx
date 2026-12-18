"use client";
import type { ReactNode } from "react";

/** Placeholder until Step 10: renders no AI UI. */
export type AiProvider = { name: string };

export function AiSlot({
  children,
}: {
  provider?: AiProvider;
  children: (slots: { aiButton: ReactNode; takeover: ReactNode; askAi: () => void }) => ReactNode;
}) {
  return <>{children({ aiButton: null, takeover: null, askAi: () => {} })}</>;
}
