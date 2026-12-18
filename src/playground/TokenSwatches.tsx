"use client";
import { useSyncExternalStore } from "react";
import { CONTRAST_PAIRS, contrast, type Theme } from "@/styles/contrast";

function subscribe(cb: () => void) {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => mo.disconnect();
}
const useTheme = (): Theme =>
  useSyncExternalStore(
    subscribe,
    () => (document.documentElement.classList.contains("dark") ? "dark" : "light"),
    () => "light",
  );

export function TokenSwatches({ tokens }: { tokens: Record<Theme, Record<string, string>> }) {
  const theme = useTheme();
  const t = tokens[theme];
  const failures = CONTRAST_PAIRS.filter(
    ({ fg, bg, min }) => contrast(t[fg], t[bg], t.surface) < min,
  );

  return (
    <main className="mx-auto max-w-5xl space-y-10 p-8">
      <section>
        <h1 className="text-2xl font-semibold">Tokens ({theme})</h1>
        <p className="mt-1 text-fg-muted" role="status" data-testid="contrast-summary">
          {failures.length === 0
            ? `All ${CONTRAST_PAIRS.length} contrast pairs pass in the ${theme} theme.`
            : `${failures.length} contrast pairs fail in the ${theme} theme.`}
        </p>
      </section>

      <section aria-labelledby="sw-h">
        <h2 id="sw-h" className="mb-3 text-lg font-semibold">
          Colours
        </h2>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-3">
          {Object.keys(t).map((name) => (
            <li key={name} className="overflow-hidden rounded-lg border border-line bg-surface">
              <div
                className="h-12 border-b border-line"
                style={{ background: `var(--compose-${name})` }}
              />
              <div className="p-2 text-xs">
                <div className="font-medium">--compose-{name}</div>
                <div className="text-fg-muted">{t[name]}</div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="pairs-h">
        <h2 id="pairs-h" className="mb-3 text-lg font-semibold">
          Contrast pairs
        </h2>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="text-left">
              <th className="border-b border-line p-2">Sample</th>
              <th className="border-b border-line p-2">Foreground on background</th>
              <th className="border-b border-line p-2">Ratio</th>
              <th className="border-b border-line p-2">Result</th>
            </tr>
          </thead>
          <tbody>
            {CONTRAST_PAIRS.map(({ fg, bg, min }) => {
              const r = contrast(t[fg], t[bg], t.surface);
              return (
                <tr key={`${fg}-${bg}`}>
                  <td className="border-b border-line p-2">
                    <span
                      className="inline-block rounded px-2 py-1"
                      style={{ color: `var(--compose-${fg})`, background: `var(--compose-${bg})` }}
                    >
                      Aa text
                    </span>
                  </td>
                  <td className="border-b border-line p-2">
                    {fg} on {bg}
                  </td>
                  <td className="border-b border-line p-2 tabular-nums">
                    {r.toFixed(2)} (min {min})
                  </td>
                  <td className="border-b border-line p-2">{r >= min ? "Pass" : "Fail"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </main>
  );
}
