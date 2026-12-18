"use client";
/**
 * TEMPORARY dev-only theme toggle (CLAUDE.md hard rule 4).
 * Imported only by /playground. Deleted at dashboard integration (Step 14),
 * after which the host dashboard owns the `.dark` class.
 */
import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

const KEY = "compose-dev-theme";

// Storage can be missing or throw (sandboxed frames, private modes): the toggle still works.
function read(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}
function write(value: string) {
  try {
    localStorage.setItem(KEY, value);
  } catch {
    /* not remembered */
  }
}

export function DevThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const stored = read();
    const initial = stored ? stored === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.classList.toggle("dark", initial);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync from storage once on mount
    setDark(initial);
  }, []);

  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    write(next ? "dark" : "light");
    setDark(next);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={dark}
      className="inline-flex h-8 items-center gap-2 rounded-md border border-line bg-surface px-3 text-sm font-medium"
    >
      {dark ? <Moon size={16} aria-hidden /> : <Sun size={16} aria-hidden />}
      Dark theme (dev)
    </button>
  );
}
