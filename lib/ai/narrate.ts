import "server-only";
import type { ReportContent } from "../erp/reports";
import { aiProvider, anthropic, FALLBACK, MODEL } from "./client";
import { groqChat } from "./groq";

/**
 * The narrative at the top of a report. Claude writes it from the report's
 * own numbers when available; otherwise it is assembled from them directly.
 */
export async function writeNarrative(title: string, from: string, to: string, c: ReportContent): Promise<{ text: string; by: "claude" | "rules" }> {
  const system =
    "You write the executive summary at the top of an internal management report for a COO. Use only the figures provided; never invent numbers. " +
    "Write 3 to 5 plain sentences: overall state, the biggest risk, what is going well, and the one or two things that need a decision. No headings, no bullet points, no greeting.";
  const prompt = `${title}, ${from === to ? from : `${from} to ${to}`}.\n\nReport data (JSON):\n${JSON.stringify(c)}`;
  if (aiProvider() === "groq") {
    try {
      const res = await groqChat({ messages: [{ role: "system", content: system }, { role: "user", content: prompt }], max_tokens: 1200 });
      const text = res.message.content?.trim();
      if (text) return { text, by: "claude" };
    } catch {
      // fall through to the rule-based summary
    }
  } else if (aiProvider() === "claude") {
    try {
      const res = await anthropic().beta.messages.create({
        model: MODEL,
        max_tokens: 2000,
        output_config: { effort: "low" },
        ...FALLBACK,
        system,
        messages: [{ role: "user", content: prompt }],
      });
      if (res.stop_reason !== "refusal") {
        const text = res.content
          .filter((b) => b.type === "text")
          .map((b) => b.text)
          .join("")
          .trim();
        if (text) return { text, by: "claude" };
      }
    } catch {
      // fall through to the rule-based summary
    }
  }
  const parts = [`${c.headline.label}: ${c.headline.value}${c.headline.note ? ` (${c.headline.note})` : ""}.`];
  const m = c.metrics.slice(0, 3).map((x) => `${x.label.toLowerCase()} ${x.value}`);
  if (m.length) parts.push(`Also: ${m.join(", ")}.`);
  if (c.highlights.length) parts.push(`Needs attention: ${c.highlights.slice(0, 3).join("; ")}.`);
  return { text: parts.join(" "), by: "rules" };
}
