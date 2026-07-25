import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
 
import { runLighthouse } from './lighthouseRunner.js';
import {
  insertRun,
  getHistory,
  getLatestForUrl,
  getRunById,
  getTrackedUrls,
  getRecentScores,
  getSettings,
  getAllSettings,
  upsertSettings,
  getAlerts,
} from './db.js';
import { generateDiagnosis } from './aiDiagnosis.js';
import { extractSummary, extractCoreMetrics } from './summary.js';
import { resolveConfig } from './auditConfig.js';
import { buildReportHtml } from './reportExport.js';
import { createBatchJob, getBatchJob, resolveBatchUrls, MAX_BATCH_URLS } from './batch.js';
import { detectRegression } from './regression.js';
import { evaluateBudget } from './budgets.js';
import { startMonitor } from './monitor.js';
 
const __dirname = path.dirname(fileURLToPath(import.meta.url));
 
const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));
 
app.post('/api/analyze', async (req, res) => {
  const { url } = req.body || {};
  if (!url) return res.status(400).json({ error: 'url is required' });
 
  try {
    // eslint-disable-next-line no-new
    new URL(url);
  } catch {
    return res.status(400).json({ error: 'invalid url' });
  }
 
  const config = resolveConfig(req.body);

  try {
    const previous = getLatestForUrl(url, config);
    const lhr = await runLighthouse(url, config);
 
    const current = extractCoreMetrics(lhr);
 
    const regressionNote = detectRegression(current, previous);
    const summary = extractSummary(lhr);
    const budget = evaluateBudget(current, getSettings(url));

    let aiDiagnosis;
    try {
      aiDiagnosis = await generateDiagnosis(lhr, regressionNote);
    } catch (err) {
      const status = err.status || err.statusCode;
      const hint =
        status === 429
          ? 'Gemini rejected the request with a quota error. This usually means the API key belongs to a project with no available quota. Enable billing on the project or use a key with free-tier quota, then update GEMINI_API_KEY in your .env file.'
          : 'Check your GEMINI_API_KEY in the .env file.';
      aiDiagnosis = `AI diagnosis unavailable via Gemini (${err.message}). ${hint}`;
    }
 
    const timestamp = new Date().toISOString();
    const id = insertRun({
      url,
      timestamp,
      raw_json: JSON.stringify(lhr),
      ai_diagnosis: aiDiagnosis,
      ...current,
      ...config,
    });
 
    res.json({ id, url, timestamp, ...current, config, aiDiagnosis, regressionNote, summary, budget });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});
 
app.get('/api/history', (req, res) => {
  const { url } = req.query;
  if (!url) return res.status(400).json({ error: 'url query param required' });
  res.json(getHistory(url));
});
 
app.get('/api/reports/:id', (req, res) => {
  const run = getRunById(req.params.id);
  if (!run) return res.status(404).json({ error: 'not found' });
  const lhr = JSON.parse(run.raw_json);
  res.json({ ...run, raw_json: lhr, summary: extractSummary(lhr) });
});

/**
 * Downloadable export of a stored run: the raw Lighthouse JSON, or a
 * self-contained HTML summary. The Content-Disposition header makes the
 * browser save the file rather than render it inline.
 */
app.get('/api/reports/:id/export', (req, res) => {
  const run = getRunById(req.params.id);
  if (!run) return res.status(404).json({ error: 'not found' });

  const format = req.query.format === 'html' ? 'html' : 'json';
  const filename = `report-${run.id}.${format}`;
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

  if (format === 'json') {
    res.type('application/json').send(run.raw_json);
  } else {
    res.type('text/html').send(buildReportHtml(run, JSON.parse(run.raw_json)));
  }
});

/**
 * Kicks off a batch audit of many URLs (given explicitly and/or pulled from a
 * sitemap). Returns a jobId immediately; the client polls GET /api/batch/:id
 * for the live leaderboard as each URL finishes.
 */
app.post('/api/batch', async (req, res) => {
  const config = resolveConfig(req.body);
  const diagnose = !!req.body.diagnose;
  const limit = Math.min(Number(req.body.limit) || MAX_BATCH_URLS, MAX_BATCH_URLS);

  let urls;
  try {
    urls = await resolveBatchUrls({ urls: req.body.urls, sitemap: req.body.sitemap, limit });
  } catch (err) {
    return res.status(400).json({ error: `Failed to read sitemap: ${err.message}` });
  }

  if (!urls.length) {
    return res.status(400).json({ error: 'No valid URLs provided (check the list or sitemap).' });
  }

  const job = createBatchJob({ urls, config, diagnose });
  res.json(job);
});

app.get('/api/batch/:id', (req, res) => {
  const job = getBatchJob(req.params.id);
  if (!job) return res.status(404).json({ error: 'not found' });
  res.json(job);
});

/**
 * Dashboard overview: the latest run for every tracked URL, each with a score
 * sparkline, budget status, and monitor state — plus recent alerts.
 */
app.get('/api/dashboard', (req, res) => {
  const settingsByUrl = Object.fromEntries(getAllSettings().map((s) => [s.url, s]));

  const urls = getTrackedUrls().map((run) => {
    const settings = settingsByUrl[run.url] || null;
    const metrics = {
      performance_score: run.performance_score,
      lcp: run.lcp,
      cls: run.cls,
      tbt: run.tbt,
    };
    const budget = evaluateBudget(metrics, settings);

    return {
      url: run.url,
      latestId: run.id,
      timestamp: run.timestamp,
      ...metrics,
      config: { device: run.device, network: run.network, cpu: run.cpu },
      sparkline: getRecentScores(run.url, 12),
      budget,
      monitor: settings
        ? {
            enabled: !!settings.monitor_enabled,
            intervalMin: settings.monitor_interval_min,
            lastRun: settings.last_monitor_run,
          }
        : { enabled: false },
    };
  });

  res.json({ urls, alerts: getAlerts(15) });
});

/** Read a URL's budget + monitor settings (empty defaults if none saved). */
app.get('/api/settings', (req, res) => {
  const { url } = req.query;
  if (!url) return res.status(400).json({ error: 'url query param required' });
  const existing = getSettings(url);
  res.json(
    existing || {
      url,
      min_score: null,
      max_lcp: null,
      max_cls: null,
      max_tbt: null,
      monitor_enabled: 0,
      monitor_interval_min: 60,
      device: 'mobile',
      network: 'slow-4g',
      cpu: 4,
    }
  );
});

/** Create/update a URL's budget + monitor settings. */
app.put('/api/settings', (req, res) => {
  const { url } = req.body || {};
  if (!url) return res.status(400).json({ error: 'url is required' });

  const numOrNull = (v) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v));
  const config = resolveConfig(req.body);

  const saved = upsertSettings({
    url,
    min_score: numOrNull(req.body.min_score),
    max_lcp: numOrNull(req.body.max_lcp),
    max_cls: numOrNull(req.body.max_cls),
    max_tbt: numOrNull(req.body.max_tbt),
    monitor_enabled: req.body.monitor_enabled ? 1 : 0,
    monitor_interval_min: Math.max(5, Number(req.body.monitor_interval_min) || 60),
    device: config.device,
    network: config.network,
    cpu: config.cpu,
    updated_at: new Date().toISOString(),
  });

  res.json(saved);
});

app.get('/api/alerts', (req, res) => {
  res.json(getAlerts(Number(req.query.limit) || 50));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Browser Performance Analyzer running at http://localhost:${PORT}`);
  startMonitor();
});