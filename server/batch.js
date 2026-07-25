import { runLighthouse } from './lighthouseRunner.js';
import { generateDiagnosis } from './aiDiagnosis.js';
import { insertRun } from './db.js';
import { extractCoreMetrics } from './summary.js';

/** Hard ceiling on URLs per batch, to bound a run that could take minutes. */
export const MAX_BATCH_URLS = 25;

// In-memory job store. Jobs are ephemeral (lost on restart), which is fine for
// a local personal tool — the actual results are persisted to SQLite as runs.
const jobs = new Map();
let seq = 0;

function isValidUrl(u) {
  try {
    const parsed = new URL(u);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Fetches a sitemap and returns the page URLs in it. Handles a sitemap index
 * (a sitemap of sitemaps) by recursing into children until `limit` page URLs
 * have been collected.
 */
export async function fetchSitemapUrls(sitemapUrl, limit) {
  const res = await fetch(sitemapUrl);
  if (!res.ok) throw new Error(`sitemap fetch returned ${res.status}`);
  const xml = await res.text();

  const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1]);
  const isIndex = /<sitemapindex/i.test(xml);
  if (!isIndex) return locs.slice(0, limit);

  const pages = [];
  for (const childSitemap of locs) {
    if (pages.length >= limit) break;
    try {
      const sub = await fetchSitemapUrls(childSitemap, limit - pages.length);
      pages.push(...sub);
    } catch {
      // Skip a child sitemap that fails; keep collecting from the rest.
    }
  }
  return pages;
}

/**
 * Resolves the final, deduped, validated, capped list of URLs to audit from a
 * raw URL list and/or a sitemap URL.
 */
export async function resolveBatchUrls({ urls, sitemap, limit }) {
  const collected = [];
  if (Array.isArray(urls)) collected.push(...urls);
  if (sitemap) collected.push(...(await fetchSitemapUrls(sitemap, limit)));

  const seen = new Set();
  const result = [];
  for (const raw of collected) {
    const u = String(raw).trim();
    if (!u || seen.has(u) || !isValidUrl(u)) continue;
    seen.add(u);
    result.push(u);
    if (result.length >= limit) break;
  }
  return result;
}

/** Serialisable view of a job (no internal fields) for the API to return. */
function publicView(job) {
  return {
    id: job.id,
    status: job.status,
    total: job.total,
    completed: job.results.filter((r) => r.status === 'done' || r.status === 'error').length,
    config: job.config,
    diagnose: job.diagnose,
    results: job.results,
  };
}

export function getBatchJob(id) {
  const job = jobs.get(id);
  return job ? publicView(job) : null;
}

export function createBatchJob({ urls, config, diagnose }) {
  const id = String(++seq);
  const job = {
    id,
    config,
    diagnose,
    status: 'running',
    total: urls.length,
    results: urls.map((url) => ({ url, status: 'pending' })),
  };
  jobs.set(id, job);
  // Fire-and-forget; the client polls getBatchJob for progress.
  processJob(job).catch((err) => {
    job.status = 'done';
    job.error = err.message;
  });
  return publicView(job);
}

async function processJob(job) {
  for (const item of job.results) {
    item.status = 'running';
    try {
      const lhr = await runLighthouse(item.url, job.config);
      const metrics = extractCoreMetrics(lhr);

      let aiDiagnosis = null;
      if (job.diagnose) {
        try {
          aiDiagnosis = await generateDiagnosis(lhr);
        } catch (err) {
          aiDiagnosis = `AI diagnosis unavailable (${err.message}).`;
        }
      }

      const runId = insertRun({
        url: item.url,
        timestamp: new Date().toISOString(),
        raw_json: JSON.stringify(lhr),
        ai_diagnosis: aiDiagnosis,
        ...metrics,
        ...job.config,
      });

      Object.assign(item, { status: 'done', id: runId, ...metrics });
    } catch (err) {
      item.status = 'error';
      item.error = err.message;
    }
  }
  job.status = 'done';
}
