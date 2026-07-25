import TrendChart from './TrendChart.jsx';
import { DEVICE_LABELS, NETWORK_LABELS, fmtBytes, fmtMs } from '../format.js';

function exportReport(id, format) {
  if (!id) return;
  window.open(`/api/reports/${id}/export?format=${format}`, '_blank');
}

export default function Results({ data }) {
  const s = data.summary || {};
  const cfg = data.config;

  const opps = s.opportunities || [];
  const diags = s.diagnostics || [];
  const resources = s.resourceSummary || [];
  const maxBytes = Math.max(...resources.map((r) => r.transferSize), 1);
  const mainThread = s.mainThreadBreakdown || [];
  const maxDur = Math.max(...mainThread.map((m) => m.duration), 1);
  const thirdParty = s.thirdParty || [];
  const env = s.environment || {};

  const lcp = s.lcpElement;
  const hasLcp = lcp && (lcp.snippet || lcp.label);

  const envBits = [
    env.formFactor && `Device: ${env.formFactor}`,
    env.throttlingMethod && `Throttling: ${env.throttlingMethod}`,
    s.auditTotals && `${s.auditTotals.passed}/${s.auditTotals.total} audits passed`,
    s.lighthouseVersion && `Lighthouse ${s.lighthouseVersion}`,
    s.fetchTime && new Date(s.fetchTime).toLocaleString(),
  ].filter(Boolean);

  return (
    <section className="results">
      <div className="results-head">
        <div className="run-config">
          {cfg &&
            `${DEVICE_LABELS[cfg.device] || cfg.device} · ${
              NETWORK_LABELS[cfg.network] || cfg.network
            } · CPU ${cfg.cpu}×`}
        </div>
        <div className="export-actions">
          <button type="button" className="ghost" onClick={() => exportReport(data.id, 'json')}>
            Download JSON
          </button>
          <button type="button" className="ghost" onClick={() => exportReport(data.id, 'html')}>
            Download HTML
          </button>
        </div>
      </div>

      {/* Category scores */}
      <div className="category-scores">
        {(s.categories || []).map((c) => (
          <div key={c.id || c.title} className={`score-circle ${c.rating}`}>
            <span>{c.score ?? '--'}</span>
            <label>{c.title}</label>
          </div>
        ))}
      </div>

      {data.budget?.hasBudget && (
        <div className={`budget-banner ${data.budget.pass ? 'pass' : 'fail'}`}>
          {data.budget.pass
            ? '✓ Meets performance budget'
            : `✗ Budget breach — ${data.budget.breaches.join('; ')}`}
        </div>
      )}

      {data.regressionNote && (
        <div className="regression">Regression detected: {data.regressionNote}</div>
      )}

      {/* Screenshot + filmstrip */}
      {s.screenshot && (
        <div className="card screenshot-box">
          <h2>Screenshot</h2>
          <img className="screenshot" src={s.screenshot} alt="Final page screenshot" />
          <div className="filmstrip">
            {(s.filmstrip || []).map((f, i) => (
              <figure key={i}>
                <img src={f.data} alt="" />
                <figcaption>{Math.round(f.timing)}ms</figcaption>
              </figure>
            ))}
          </div>
        </div>
      )}

      {/* Core Web Vitals */}
      <div className="card">
        <h2>Core Web Vitals</h2>
        <div className="metrics-grid">
          {(s.metrics || []).map((m) => (
            <div key={m.id} className={`metric ${m.rating}`}>
              <label>{m.title}</label>
              <span>{m.displayValue || fmtMs(m.numericValue)}</span>
            </div>
          ))}
        </div>
        {hasLcp && (
          <p className="lcp-element">
            LCP element: <code>{lcp.snippet || lcp.label}</code>
          </p>
        )}
      </div>

      {/* AI Diagnosis */}
      <div className="diagnosis-box card">
        <h2>AI Diagnosis</h2>
        <pre className="diagnosis">{data.aiDiagnosis || 'No diagnosis available.'}</pre>
      </div>

      {/* Opportunities */}
      <div className="card">
        <h2>Opportunities</h2>
        {opps.length ? (
          opps.map((o) => (
            <div className="item" key={o.id}>
              <div className="item-head">
                <span className="item-title">{o.title}</span>
                <span className="savings">
                  {o.savingsMs ? '~' + fmtMs(o.savingsMs) : ''}{' '}
                  {o.savingsBytes ? '· ' + fmtBytes(o.savingsBytes) : ''}
                </span>
              </div>
              <p className="item-desc">{o.description}</p>
            </div>
          ))
        ) : (
          <p className="empty">No opportunities flagged.</p>
        )}
      </div>

      {/* Diagnostics */}
      <div className="card">
        <h2>Diagnostics</h2>
        {diags.length ? (
          diags.map((d) => (
            <div className="item" key={d.id}>
              <div className="item-head">
                <span className="item-title">{d.title}</span>
                <span className="savings">{d.displayValue || ''}</span>
              </div>
              <p className="item-desc">{d.description}</p>
            </div>
          ))
        ) : (
          <p className="empty">No failing diagnostics.</p>
        )}
      </div>

      {/* Resources + Main-thread */}
      <div className="two-col">
        <div className="card">
          <h2>Resource Breakdown</h2>
          {resources.length ? (
            resources.map((r, i) => (
              <div className="bar-row" key={i}>
                <span className="bar-label">
                  {r.type} <em>({r.requestCount})</em>
                </span>
                <span className="bar">
                  <span
                    className="bar-fill"
                    style={{ width: `${(r.transferSize / maxBytes) * 100}%` }}
                  />
                </span>
                <span className="bar-value">{fmtBytes(r.transferSize)}</span>
              </div>
            ))
          ) : (
            <p className="empty">No data.</p>
          )}
        </div>

        <div className="card">
          <h2>Main-Thread Work</h2>
          {mainThread.length ? (
            mainThread.map((m, i) => (
              <div className="bar-row" key={i}>
                <span className="bar-label">{m.group}</span>
                <span className="bar">
                  <span className="bar-fill" style={{ width: `${(m.duration / maxDur) * 100}%` }} />
                </span>
                <span className="bar-value">{fmtMs(m.duration)}</span>
              </div>
            ))
          ) : (
            <p className="empty">No data.</p>
          )}
        </div>
      </div>

      {/* Third-party */}
      {thirdParty.length > 0 && (
        <div className="card thirdparty">
          <h2>Third-Party Impact</h2>
          <table>
            <thead>
              <tr>
                <th>Entity</th>
                <th>Transfer</th>
                <th>Blocking</th>
                <th>Main-thread</th>
              </tr>
            </thead>
            <tbody>
              {thirdParty.map((t, i) => (
                <tr key={i}>
                  <td>{t.entity}</td>
                  <td>{fmtBytes(t.transferSize)}</td>
                  <td>{fmtMs(t.blockingTime)}</td>
                  <td>{fmtMs(t.mainThreadTime)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Trend chart */}
      <TrendChart url={data.url} />

      <div className="env-footer">{envBits.join('  ·  ')}</div>
    </section>
  );
}
