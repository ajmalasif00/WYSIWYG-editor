import Link from "next/link";
import type { ReactNode } from "react";
import { DevThemeToggle } from "./DevThemeToggle";

export function PlaygroundShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-bg text-fg">
      <header className="flex flex-wrap items-center gap-4 border-b border-line bg-surface px-6 py-3">
        <span className="font-semibold">Compose playground</span>
        <nav aria-label="Playground" className="flex gap-4 text-sm">
          <Link className="underline-offset-4 hover:underline" href="/playground">
            Editor
          </Link>
          <Link className="underline-offset-4 hover:underline" href="/playground/tokens">
            Tokens
          </Link>
        </nav>
        <div className="ml-auto">
          <DevThemeToggle />
        </div>
      </header>
      {children}
    </div>
  );
}
