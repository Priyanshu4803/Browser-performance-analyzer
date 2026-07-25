import { GoogleGenAI } from '@google/genai';

const GEMINI_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.0-flash';

/** Active AI provider, for user-facing error messages. */
export const AI_PROVIDER = 'gemini';

const gemini = GEMINI_KEY ? new GoogleGenAI({ apiKey: GEMINI_KEY }) : null;

/**
 * Pulls the useful signal out of a full Lighthouse result (LHR): the core
 * metrics, the top "opportunities" (things Lighthouse thinks will save the
 * most time if fixed), and secondary diagnostics.
 */
export function extractAuditSummary(lhr) {
  const metrics = lhr.audits.metrics?.details?.items?.[0] || {};

  const opportunities = Object.values(lhr.audits)
    .filter((a) => a.details?.type === 'opportunity' && a.score !== null && a.score < 1)
    .map((a) => ({
      title: a.title,
      description: a.description,
      savingsMs: a.details.overallSavingsMs || 0,
      savingsBytes: a.details.overallSavingsBytes || 0,
    }))
    .sort((a, b) => b.savingsMs - a.savingsMs)
    .slice(0, 8);

  const opportunityTitles = new Set(opportunities.map((o) => o.title));

  const diagnostics = Object.values(lhr.audits)
    .filter(
      (a) =>
        a.score !== null &&
        a.score < 0.9 &&
        a.scoreDisplayMode === 'binary' &&
        !opportunityTitles.has(a.title)
    )
    .map((a) => ({ title: a.title, description: a.description }))
    .slice(0, 8);

  return { metrics, opportunities, diagnostics };
}

/**
 * Calls Gemini with the extracted Lighthouse signal and asks for a
 * prioritized, plain-English diagnosis + concrete fixes. If a
 * regressionNote is provided (from db-based trend comparison), the model
 * is asked to reason about the likely cause of the regression too.
 */
export async function generateDiagnosis(lhr, regressionNote) {
  const { metrics, opportunities, diagnostics } = extractAuditSummary(lhr);
  const score = Math.round((lhr.categories.performance?.score || 0) * 100);

  const prompt = `You are a senior web performance engineer. Analyze this Lighthouse report for ${lhr.finalUrl} and produce a prioritized, plain-English diagnosis for a developer who will implement the fixes.

Performance score: ${score}/100

Core metrics:
- Largest Contentful Paint (LCP): ${Math.round(metrics.largestContentfulPaint || 0)}ms
- Cumulative Layout Shift (CLS): ${(metrics.cumulativeLayoutShift || 0).toFixed(3)}
- Total Blocking Time (TBT): ${Math.round(metrics.totalBlockingTime || 0)}ms
- First Contentful Paint (FCP): ${Math.round(metrics.firstContentfulPaint || 0)}ms
- Speed Index: ${Math.round(metrics.speedIndex || 0)}ms

Top opportunities (estimated time savings if fixed):
${opportunities.map((o) => `- ${o.title} (~${Math.round(o.savingsMs)}ms savings): ${o.description.replace(/\[.*?\]\(.*?\)/g, '')}`).join('\n') || 'None flagged.'}

Other diagnostics:
${diagnostics.map((d) => `- ${d.title}: ${d.description.replace(/\[.*?\]\(.*?\)/g, '')}`).join('\n') || 'None flagged.'}

${regressionNote ? `Historical context: compared to the previous run, ${regressionNote}. Call out the likely cause of this regression based on the audits above.` : ''}

Respond with:
1. A 2-3 sentence summary of overall page health.
2. The top 3 issues ranked by impact, each with a specific, actionable fix that references the actual audits above (not generic advice like "optimize images" — say which resources and what to do).
${regressionNote ? '3. A short note on the likely cause of the regression.' : ''}

Keep the whole response under 250 words, no markdown headers, plain text with numbered points.`;

  if (!gemini) {
    throw new Error('No AI provider configured. Set GEMINI_API_KEY in your .env file.');
  }

  // gemini-3.x is a reasoning model: internal "thinking" tokens count against
  // maxOutputTokens, so the cap must cover thinking + the visible answer.
  // 700 left only ~20 tokens for output and truncated mid-sentence.
  const response = await gemini.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
    config: { maxOutputTokens: 4096 },
  });

  const finishReason = response.candidates?.[0]?.finishReason;
  if (finishReason === 'MAX_TOKENS') {
    console.warn(
      `[aiDiagnosis] response hit the token cap (thinking used ${response.usageMetadata?.thoughtsTokenCount} tokens); diagnosis may be truncated.`
    );
  }

  return stripMarkdown(response.text || '');
}

/**
 * The prompt asks for plain text, but the model intermittently returns
 * markdown (bold, bullets, headers). The frontend renders the diagnosis via
 * textContent inside a <pre>, so any markdown shows up as literal `*`/`#`
 * clutter. Strip the common markers so the output reads cleanly.
 */
export function stripMarkdown(text) {
  return text
    .replace(/`{1,3}([^`]*)`{1,3}/g, '$1') // inline/code fences -> contents
    .replace(/\*\*([^*]+)\*\*/g, '$1') // **bold** -> bold
    .replace(/\*([^*]+)\*/g, '$1') // *italic* -> italic
    .replace(/^\s*#{1,6}\s+/gm, '') // # headers
    .replace(/^\s*[*+-]\s+/gm, '- ') // normalize bullet markers
    .trim();
}