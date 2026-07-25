import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const db = new Database(path.join(__dirname, '..', 'data.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    url TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    performance_score REAL,
    lcp REAL,
    cls REAL,
    tbt REAL,
    fcp REAL,
    speed_index REAL,
    raw_json TEXT,
    ai_diagnosis TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_runs_url ON runs (url);
`);

// Migration: add the audit-config columns to pre-existing databases. Older
// rows keep NULL config, which simply means they won't match new configs in
// the regression lookup below.
const existingCols = db.prepare(`PRAGMA table_info(runs)`).all().map((c) => c.name);
for (const [name, type] of [['device', 'TEXT'], ['network', 'TEXT'], ['cpu', 'INTEGER']]) {
  if (!existingCols.includes(name)) db.exec(`ALTER TABLE runs ADD COLUMN ${name} ${type}`);
}

// Per-URL performance budgets + monitoring config.
db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    url TEXT PRIMARY KEY,
    min_score REAL,
    max_lcp REAL,
    max_cls REAL,
    max_tbt REAL,
    monitor_enabled INTEGER DEFAULT 0,
    monitor_interval_min INTEGER DEFAULT 60,
    device TEXT DEFAULT 'mobile',
    network TEXT DEFAULT 'slow-4g',
    cpu INTEGER DEFAULT 4,
    last_monitor_run TEXT,
    updated_at TEXT
  );
`);

// Log of alerts raised by the monitor (regressions, budget breaches, errors).
db.exec(`
  CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    url TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    type TEXT,
    message TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_alerts_ts ON alerts (timestamp);
`);

const insertStmt = db.prepare(`
  INSERT INTO runs (url, timestamp, performance_score, lcp, cls, tbt, fcp, speed_index, raw_json, ai_diagnosis, device, network, cpu)
  VALUES (@url, @timestamp, @performance_score, @lcp, @cls, @tbt, @fcp, @speed_index, @raw_json, @ai_diagnosis, @device, @network, @cpu)
`);

export function insertRun(run) {
  const info = insertStmt.run(run);
  return info.lastInsertRowid;
}

export function getHistory(url) {
  return db
    .prepare(
      `SELECT id, url, timestamp, performance_score, lcp, cls, tbt, fcp, speed_index, device, network, cpu
       FROM runs WHERE url = ? ORDER BY timestamp ASC`
    )
    .all(url);
}

/**
 * Latest run for a URL under the *same* audit config. Comparing across
 * different devices/throttling would make regression detection meaningless,
 * so the config is part of the match.
 */
export function getLatestForUrl(url, config) {
  return db
    .prepare(
      `SELECT * FROM runs
       WHERE url = ? AND device = ? AND network = ? AND cpu = ?
       ORDER BY timestamp DESC LIMIT 1`
    )
    .get(url, config.device, config.network, config.cpu);
}

export function getRunById(id) {
  return db.prepare(`SELECT * FROM runs WHERE id = ?`).get(id);
}

/** Latest run per distinct URL (for the dashboard overview). */
export function getTrackedUrls() {
  return db
    .prepare(
      `SELECT r.* FROM runs r
       JOIN (SELECT url, MAX(id) AS max_id FROM runs GROUP BY url) latest
         ON r.id = latest.max_id
       ORDER BY r.timestamp DESC`
    )
    .all();
}

/** The most recent N performance scores for a URL, oldest-first (sparkline). */
export function getRecentScores(url, limit = 12) {
  const rows = db
    .prepare(`SELECT performance_score FROM runs WHERE url = ? ORDER BY id DESC LIMIT ?`)
    .all(url, limit);
  return rows.map((r) => r.performance_score).reverse();
}

// ---- Settings / budgets ----------------------------------------------------

export function getSettings(url) {
  return db.prepare(`SELECT * FROM settings WHERE url = ?`).get(url);
}

export function getAllSettings() {
  return db.prepare(`SELECT * FROM settings`).all();
}

const upsertSettingsStmt = db.prepare(`
  INSERT INTO settings
    (url, min_score, max_lcp, max_cls, max_tbt, monitor_enabled, monitor_interval_min, device, network, cpu, updated_at)
  VALUES
    (@url, @min_score, @max_lcp, @max_cls, @max_tbt, @monitor_enabled, @monitor_interval_min, @device, @network, @cpu, @updated_at)
  ON CONFLICT(url) DO UPDATE SET
    min_score = @min_score,
    max_lcp = @max_lcp,
    max_cls = @max_cls,
    max_tbt = @max_tbt,
    monitor_enabled = @monitor_enabled,
    monitor_interval_min = @monitor_interval_min,
    device = @device,
    network = @network,
    cpu = @cpu,
    updated_at = @updated_at
`);

export function upsertSettings(row) {
  upsertSettingsStmt.run(row);
  return getSettings(row.url);
}

export function updateLastMonitorRun(url, timestamp) {
  db.prepare(`UPDATE settings SET last_monitor_run = ? WHERE url = ?`).run(timestamp, url);
}

// ---- Alerts ----------------------------------------------------------------

export function insertAlert(alert) {
  return db
    .prepare(`INSERT INTO alerts (url, timestamp, type, message) VALUES (@url, @timestamp, @type, @message)`)
    .run(alert).lastInsertRowid;
}

export function getAlerts(limit = 50) {
  return db.prepare(`SELECT * FROM alerts ORDER BY id DESC LIMIT ?`).all(limit);
}