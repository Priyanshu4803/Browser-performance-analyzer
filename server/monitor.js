import { runLighthouse } from './lighthouseRunner.js';
import {
  insertRun,
  getAllSettings,
  getLatestForUrl,
  updateLastMonitorRun,
  insertAlert,
} from './db.js';
import { extractCoreMetrics } from './summary.js';
import { detectRegression } from './regression.js';
import { evaluateBudget } from './budgets.js';
import { sendAlert } from './notify.js';

const CHECK_INTERVAL_MS = 60 * 1000; // how often we look for due monitors
let ticking = false;

/**
 * Runs a single monitored audit: audit → store → check regression + budget →
 * raise an alert if anything is wrong.
 */
async function runMonitorAudit(s) {
  const config = { device: s.device, network: s.network, cpu: s.cpu };
  const url = s.url;
  const previous = getLatestForUrl(url, config);
  const timestamp = new Date().toISOString();

  try {
    const lhr = await runLighthouse(url, config);
    const metrics = extractCoreMetrics(lhr);

    insertRun({
      url,
      timestamp,
      raw_json: JSON.stringify(lhr),
      ai_diagnosis: null,
      ...metrics,
      ...config,
    });
    updateLastMonitorRun(url, timestamp);

    const regression = detectRegression(metrics, previous);
    const budget = evaluateBudget(metrics, s);

    const problems = [];
    if (!budget.pass) problems.push(`Budget breach — ${budget.breaches.join('; ')}`);
    if (regression) problems.push(`Regression — ${regression}`);

    if (problems.length) {
      const message = problems.join(' | ');
      insertAlert({ url, timestamp, type: !budget.pass ? 'budget' : 'regression', message });
      await sendAlert(`⚠️ ${url}\n${message}`);
    }
  } catch (err) {
    updateLastMonitorRun(url, timestamp);
    insertAlert({ url, timestamp, type: 'error', message: `Audit failed: ${err.message}` });
    await sendAlert(`❌ ${url} audit failed: ${err.message}`);
  }
}

/** One scheduler tick: audit every monitor whose interval has elapsed. */
async function tick() {
  if (ticking) return; // never overlap ticks (audits are slow + serial)
  ticking = true;
  try {
    const now = Date.now();
    const due = getAllSettings().filter((s) => {
      if (!s.monitor_enabled) return false;
      const last = s.last_monitor_run ? new Date(s.last_monitor_run).getTime() : 0;
      const intervalMs = (s.monitor_interval_min || 60) * 60 * 1000;
      return now - last >= intervalMs;
    });

    for (const s of due) {
      await runMonitorAudit(s);
    }
  } catch (err) {
    console.error('Monitor tick error:', err.message);
  } finally {
    ticking = false;
  }
}

export function startMonitor() {
  setInterval(tick, CHECK_INTERVAL_MS);
  console.log(`Monitor scheduler started (checks every ${CHECK_INTERVAL_MS / 1000}s).`);
}
