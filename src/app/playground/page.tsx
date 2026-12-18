import type { Metadata } from "next";
import { EditorPlayground } from "@/playground/EditorPlayground";

export const metadata: Metadata = {
  title: "Playground · Compose",
};

export default function PlaygroundPage() {
  return (
    <main className="mx-auto w-full max-w-4xl p-4 sm:p-8">
      <h1 className="cx-sr-only">Playground</h1>
      <EditorPlayground />
    </main>
  );
}
