import { extractSummary } from './summary.js';
import { describeConfig } from './auditConfig.js';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  );

/**
 * Builds a self-contained, shareable HTML summary of a stored run. Inlines all
 * styling so the downloaded file renders standalone with no dependencies.
 */
export function buildReportHtml(run, lhr) {
  const s = extractSummary(lhr);
  const config = describeConfig({ device: run.device, network: run.network, cpu: run.cpu });

  const categories = (s.categories || [])
    .map(
      (c) =>
        `<div class="score ${c.rating}"><b>${c.score ?? '--'}</b><span>${esc(c.title)}</span></div>`
    )
    .join('');

  const metrics = (s.metrics || [])
    .map(
      (m) =>
        `<tr class="${m.rating}"><td>${esc(m.title)}</td><td>${esc(
          m.displayValue ?? (m.numericValue != null ? Math.round(m.numericValue) + ' ms' : '--')
        )}</td></tr>`
    )
    .join('');

  const opportunities = (s.opportunities || [])
    .slice(0, 10)
    .map(
      (o) =>
        `<li><b>${esc(o.title)}</b>${
          o.savingsMs ? ` <em>~${Math.round(o.savingsMs)} ms</em>` : ''
        }<br><small>${esc(o.description)}</small></li>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Performance Report — ${esc(run.url)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 820px; margin: 0 auto; padding: 32px 20px 60px; color: #1a1d27; }
  h1 { font-size: 22px; margin-bottom: 4px; word-break: break-all; }
  .meta { color: #6b7280; font-size: 14px; margin-bottom: 24px; }
  .scores { display: flex; gap: 12px; flex-wrap: wrap; margin-bottom: 24px; }
  .score { border-radius: 10px; padding: 14px 18px; text-align: center; min-width: 96px; background: #f3f4f6; }
  .score b { display: block; font-size: 26px; }
  .score span { font-size: 12px; color: #4b5563; }
  .good { color: #0a7d33; } .ok { color: #9a6a00; } .poor { color: #c02626; }
  table { border-collapse: collapse; width: 100%; margin-bottom: 24px; }
  td { padding: 8px 10px; border-bottom: 1px solid #e5e7eb; }
  h2 { font-size: 16px; margin-top: 28px; }
  pre { white-space: pre-wrap; background: #f9fafb; padding: 16px; border-radius: 10px; line-height: 1.5; }
  ul { padding-left: 18px; } li { margin-bottom: 10px; }
  em { color: #c02626; font-style: normal; }
  small { color: #6b7280; }
</style></head><body>
  <h1>${esc(run.url)}</h1>
  <div class="meta">${esc(new Date(run.timestamp).toLocaleString())} &middot; ${esc(config)} &middot; Lighthouse ${esc(
    s.lighthouseVersion || ''
  )}</div>
  <div class="scores">${categories}</div>
  <h2>AI Diagnosis</h2>
  <pre>${esc(run.ai_diagnosis || 'No diagnosis available.')}</pre>
  <h2>Core Web Vitals</h2>
  <table>${metrics}</table>
  <h2>Top Opportunities</h2>
  <ul>${opportunities || '<li>None flagged.</li>'}</ul>
</body></html>`;
}
