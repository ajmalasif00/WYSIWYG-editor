import type { AiCall, AiProvider } from "@/surfaces/ai/AiSlot";

/**
 * Offline demo provider for the playground: no network, no key. It maps a few phrases to
 * registry command calls so every takeover state can be tried and tested. A real provider
 * (e.g. Claude via a server route) returns the same shape: registry command calls.
 */
const HELP =
  "Demo AI understands: bold, italic, heading, bullet list, uppercase, “add a summary”, “bold <word>”. Type “fail” to see the error state.";

function plan(
  prompt: string,
  scope: "document" | "selection",
  selection = "",
): { calls: AiCall[]; message?: string } {
  const p = prompt.toLowerCase();
  if (p.includes("fail"))
    throw new Error("The demo AI could not complete the request (you asked it to fail).");
  const calls: AiCall[] = [];
  const word = /\bbold\s+[“"']?([^“”"']+?)[”"']?\s*$/i.exec(prompt)?.[1];
  if (scope === "document" && word) {
    calls.push({ command: "selectText", args: { text: word }, reason: `Find “${word}”` });
    calls.push({ command: "bold", reason: "Make it bold" });
  } else {
    if (p.includes("heading"))
      calls.push({ command: "heading2", reason: "Turn the block into a heading" });
    if (/\b(bullet|list)\b/.test(p))
      calls.push({ command: "bulletList", reason: "Make it a bulleted list" });
    if (p.includes("bold")) calls.push({ command: "bold", reason: "Emphasise the text" });
    if (p.includes("italic")) calls.push({ command: "italic", reason: "Italicise the text" });
    if (/upper ?case|capitals?/.test(p) && selection) {
      calls.push({
        command: "insertText",
        args: { text: selection.toUpperCase() },
        reason: "Rewrite in capitals",
      });
    }
  }
  if (/summary|summari[sz]e|conclusion/.test(p)) {
    calls.push({
      command: "selectText",
      args: { place: "end" },
      reason: "Go to the end of the document",
    });
    calls.push({
      command: "insertText",
      args: { text: "\n\nSummary" },
      reason: "Add a summary heading line",
    });
    calls.push({ command: "heading2", reason: "Style it as a heading" });
    calls.push({
      command: "insertText",
      args: { text: "\n\nThis document introduces the editor and shows each block it supports." },
      reason: "Write the summary",
    });
  }
  return calls.length ? { calls } : { calls, message: HELP };
}

export const demoAi: AiProvider = {
  name: "Demo AI (offline)",
  run(req, { signal }) {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => {
        try {
          resolve(plan(req.prompt, req.scope, req.selectionText));
        } catch (e) {
          reject(e);
        }
      }, 900);
      signal.addEventListener("abort", () => {
        clearTimeout(t);
        reject(new DOMException("Aborted", "AbortError"));
      });
    });
  },
};
