import type { JSONContent } from "@tiptap/core";
import type { AiTool } from "@/registry";

/** One registry command the AI wants to run. */
export type AiCall = { command: string; args?: unknown; reason?: string };

export type AiRequest = {
  prompt: string;
  /** "selection" when started from "Ask AI" on selected text (DESIGN.md open decision 5). */
  scope: "document" | "selection";
  selectionText?: string;
  document: JSONContent;
  /** Every registry command the AI may call, as JSON-schema tools. */
  tools: AiTool[];
};

export type AiResponse = { calls: AiCall[]; message?: string };

/**
 * Supplied by the host. The editor stays provider-agnostic: a provider turns a prompt into
 * registry command calls, and every change goes through the registry (CLAUDE.md, Step 10).
 */
export type AiProvider = {
  name?: string;
  run(req: AiRequest, opts: { signal: AbortSignal }): Promise<AiResponse>;
};
