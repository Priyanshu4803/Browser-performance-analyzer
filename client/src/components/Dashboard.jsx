import { useCallback, useEffect, useState } from 'react';
import Sparkline from './Sparkline.jsx';
import BudgetSettings from './BudgetSettings.jsx';
import { scoreClass, fmtMs } from '../format.js';

function timeAgo(ts) {
  if (!ts) return 'never';
  const diff = Date.now() - new Date(ts).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

export default function Dashboard({ onAnalyze }) {
  const [data, setData] = useState(null);
  const [editing, setEditing] = useState(null);

  const load = useCallback(() => {
    fetch('/api/dashboard')
      .then((r) => r.json())
      .then(setData)
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!data) {
    return (
      <section className="dashboard">
        <div className="run-config">Loading dashboard…</div>
      </section>
    );
  }

  const { urls, alerts } = data;

  return (
    <section className="dashboard">
      <div className="results-head">
        <div className="run-config">
          {urls.length} tracked URL{urls.length === 1 ? '' : 's'}
        </div>
        <div className="export-actions">
          <button type="button" className="ghost" onClick={load}>
            Refresh
          </button>
        </div>
      </div>

      {urls.length === 0 ? (
        <div className="card">
          <p className="empty">No audits yet. Run a single audit or a batch to start tracking URLs here.</p>
        </div>
      ) : (
        <div className="card">
          <div className="table-scroll">
          <table className="batch dashboard-table">
            <thead>
              <tr>
                <th>URL</th>
                <th>Score</th>
                <th>Trend</th>
                <th>LCP</th>
                <th>CLS</th>
                <th>Budget</th>
                <th>Monitor</th>
                <th>Last run</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {urls.map((u) => (
                <tr key={u.url}>
                  <td className="batch-url" title={u.url}>
                    {u.url}
                  </td>
                  <td>
                    <span className={`score-pill ${scoreClass(u.performance_score)}`}>
                      {u.performance_score}
                    </span>
                  </td>
                  <td>
                    <Sparkline data={u.sparkline} />
                  </td>
                  <td>{fmtMs(u.lcp)}</td>
                  <td>{(u.cls ?? 0).toFixed(3)}</td>
                  <td>
                    {u.budget?.hasBudget ? (
                      <span
                        className={`badge ${u.budget.pass ? 'badge-pass' : 'badge-fail'}`}
                        title={u.budget.breaches.join('\n')}
                      >
                        {u.budget.pass ? 'Pass' : 'Fail'}
                      </span>
                    ) : (
                      <span className="badge badge-none">—</span>
                    )}
                  </td>
                  <td>
                    {u.monitor?.enabled ? (
                      <span className="badge badge-on" title={`Every ${u.monitor.intervalMin}m`}>
                        On
                      </span>
                    ) : (
                      <span className="badge badge-none">Off</span>
                    )}
                  </td>
                  <td className="muted">{timeAgo(u.timestamp)}</td>
                  <td className="row-actions">
                    <button type="button" className="link-btn" onClick={() => onAnalyze(u.url)}>
                      Re-run
                    </button>
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => setEditing(editing === u.url ? null : u.url)}
                    >
                      Budget
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>

          {editing && (
            <BudgetSettings
              url={editing}
              onClose={() => setEditing(null)}
              onSaved={() => {
                setEditing(null);
                load();
              }}
            />
          )}
        </div>
      )}

      <div className="card">
        <h2>Recent Alerts</h2>
        {alerts.length ? (
          alerts.map((a) => (
            <div className="item alert-item" key={a.id}>
              <div className="item-head">
                <span className="item-title">
                  <span className={`badge badge-${a.type}`}>{a.type}</span> {a.url}
                </span>
                <span className="muted">{timeAgo(a.timestamp)}</span>
              </div>
              <p className="item-desc">{a.message}</p>
            </div>
          ))
        ) : (
          <p className="empty">No alerts yet. Enable monitoring on a URL to get notified of regressions and budget breaches.</p>
        )}
      </div>
    </section>
  );
}
