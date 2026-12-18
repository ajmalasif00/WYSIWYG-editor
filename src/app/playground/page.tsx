import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Playground · Compose",
};

/**
 * Dev-only playground. The editor mounts here from Step 1 onward.
 * DevThemeToggle (Step 2) may be imported only from src/playground/.
 */
export default function PlaygroundPage() {
  return (
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="text-2xl font-semibold">Playground</h1>
      <p className="mt-2" data-testid="playground-empty">
        The editor is not built yet.
      </p>
    </main>
  );
}
