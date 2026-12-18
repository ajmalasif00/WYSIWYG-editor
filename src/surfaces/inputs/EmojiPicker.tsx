"use client";
import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { EMOJI_GROUPS } from "./emojiData";

const COLS = 8;

/** Emoji picker. Loaded on first use (hard rule 5). Search, grouped grid, arrow-key navigation. */
export default function EmojiPicker({ onPick }: { onPick: (emoji: string) => void }) {
  const id = useId();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const gridRef = useRef<HTMLDivElement>(null);

  const groups = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return EMOJI_GROUPS;
    return EMOJI_GROUPS.map((g) => ({
      ...g,
      items: g.items.filter(([, k]) => k.includes(t)),
    })).filter((g) => g.items.length);
  }, [q]);
  const flat = groups.flatMap((g) => g.items);

  const focusAt = (i: number) => {
    const n = Math.max(0, Math.min(flat.length - 1, i));
    setActive(n);
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-i="${n}"]`)?.focus();
  };

  const onKey = (e: KeyboardEvent) => {
    const map: Record<string, number> = {
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowDown: COLS,
      ArrowUp: -COLS,
    };
    if (e.key in map) {
      e.preventDefault();
      focusAt(active + map[e.key]);
    } else if (e.key === "Home") {
      e.preventDefault();
      focusAt(0);
    } else if (e.key === "End") {
      e.preventDefault();
      focusAt(flat.length - 1);
    }
  };

  let i = -1;
  return (
    <div>
      <label htmlFor={`${id}-q`} className="cx-sr-only">
        Search emoji
      </label>
      <input
        id={`${id}-q`}
        className="cx-input"
        placeholder="Search emoji"
        value={q}
        autoFocus
        onChange={(e) => {
          setQ(e.target.value);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            focusAt(0);
          }
          if (e.key === "Enter" && flat[0]) {
            e.preventDefault();
            onPick(flat[0][0]);
          }
        }}
      />
      <div className="cx-emoji-grid" ref={gridRef} role="grid" aria-label="Emoji" onKeyDown={onKey}>
        {flat.length === 0 && <p className="cx-emoji-cat">No match</p>}
        {groups.map((g) => (
          <div role="rowgroup" key={g.name} style={{ display: "contents" }}>
            <div className="cx-emoji-cat" role="presentation">
              {g.name}
            </div>
            {g.items.map(([e, k]) => {
              i++;
              const n = i;
              return (
                <button
                  key={e + k}
                  type="button"
                  role="gridcell"
                  data-i={n}
                  tabIndex={n === active ? 0 : -1}
                  aria-label={k.split(" ")[0]}
                  aria-selected={n === active}
                  title={k.split(" ")[0]}
                  onClick={() => onPick(e)}
                  onFocus={() => setActive(n)}
                >
                  {e}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
