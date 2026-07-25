import { useEffect, useState } from 'react';
import { scoreClass, fmtMs } from '../format.js';

const RANK = { done: 0, error: 1, running: 2, pending: 3 };

export default function BatchResults({ jobId }) {
  const [job, setJob] = useState(null);

  useEffect(() => {
    if (!jobId) return undefined;
    let active = true;
    let timer;

    const poll = async () => {
      try {
        const res = await fetch('/api/batch/' + jobId);
        const j = await res.json();
        if (!active || !res.ok) return;
        setJob(j);
        if (j.status !== 'done') timer = setTimeout(poll, 1500);
      } catch {
        /* transient network error — stop polling silently */
      }
    };
    poll();

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [jobId]);

  if (!job) {
    return (
      <section className="batch-results">
        <div className="results-head">
          <div className="run-config">Starting…</div>
        </div>
      </section>
    );
  }

  const rows = [...job.results].sort((a, b) => {
    if (RANK[a.status] !== RANK[b.status]) return RANK[a.status] - RANK[b.status];
    return (b.performance_score ?? -1) - (a.performance_score ?? -1);
  });

  return (
    <section className="batch-results">
      <div className="results-head">
        <div className="run-config">
          {job.completed}/{job.total} audited
          {job.status === 'done' ? ' · complete' : ' · running…'}
        </div>
      </div>

      <div className="card">
        <div className="table-scroll">
        <table className="batch">
          <thead>
            <tr>
              <th>#</th>
              <th>URL</th>
              <th>Score</th>
              <th>LCP</th>
              <th>CLS</th>
              <th>TBT</th>
              <th>Report</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.url + i}>
                <td>{r.status === 'done' ? i + 1 : ''}</td>
                <td className="batch-url" title={r.url}>
                  {r.url}
                </td>
                <td>
                  {r.status === 'done' ? (
                    <span className={`score-pill ${scoreClass(r.performance_score)}`}>
                      {r.performance_score}
                    </span>
                  ) : (
                    <span className={`status-${r.status}`}>
                      {r.status === 'error' ? 'failed' : r.status}
                    </span>
                  )}
                </td>
                <td>{r.status === 'done' ? fmtMs(r.lcp) : '--'}</td>
                <td>{r.status === 'done' ? (r.cls ?? 0).toFixed(3) : '--'}</td>
                <td>{r.status === 'done' ? fmtMs(r.tbt) : '--'}</td>
                <td>
                  {r.status === 'done' ? (
                    <>
                      <a href={`/api/reports/${r.id}/export?format=html`} target="_blank" rel="noreferrer">
                        HTML
                      </a>{' '}
                      ·{' '}
                      <a href={`/api/reports/${r.id}/export?format=json`} target="_blank" rel="noreferrer">
                        JSON
                      </a>
                    </>
                  ) : r.status === 'error' ? (
                    <span className="status-error" title={r.error || ''}>
                      {(r.error || '').slice(0, 40)}
                    </span>
                  ) : (
                    ''
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>
    </section>
  );
}
