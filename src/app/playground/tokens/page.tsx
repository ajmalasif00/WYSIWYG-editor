import type { Metadata } from "next";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { TokenSwatches } from "@/playground/TokenSwatches";
import { readTokens } from "@/styles/contrast";

export const metadata: Metadata = { title: "Tokens · Compose" };

export default function TokensPage() {
  const tokens = readTokens(readFileSync(join(process.cwd(), "src/styles/tokens.css"), "utf8"));
  return <TokenSwatches tokens={tokens} />;
}
