import { useState } from 'react';
import Controls from './components/Controls.jsx';
import Loader from './components/Loader.jsx';
import Results from './components/Results.jsx';
import BatchResults from './components/BatchResults.jsx';
import Dashboard from './components/Dashboard.jsx';

export default function App() {
  const [mode, setMode] = useState('single');
  const [config, setConfig] = useState({ device: 'mobile', network: 'slow-4g', cpu: 4 });

  // Single-URL state
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  // Batch state
  const [urlsText, setUrlsText] = useState('');
  const [sitemap, setSitemap] = useState('');
  const [diagnose, setDiagnose] = useState(false);
  const [batchJobId, setBatchJobId] = useState(null);

  async function analyze(target) {
    if (!target) return;
    setLoading(true);
    setResult(null);

    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: target, ...config }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Analysis failed');
      setResult(data);
    } catch (err) {
      alert(err.message);
    } finally {
      setLoading(false);
    }
  }

  function runSingle(e) {
    e.preventDefault();
    analyze(url.trim());
  }

  // Triggered from the dashboard "Re-run" action.
  function analyzeFromDashboard(target) {
    setMode('single');
    setUrl(target);
    analyze(target);
  }

  async function runBatch() {
    const urls = urlsText
      .split('\n')
      .map((u) => u.trim())
      .filter(Boolean);
    const sitemapUrl = sitemap.trim();

    if (!urls.length && !sitemapUrl) {
      alert('Enter one or more URLs, or a sitemap URL.');
      return;
    }

    setBatchJobId(null);
    try {
      const res = await fetch('/api/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          urls,
          sitemap: sitemapUrl || undefined,
          diagnose,
          ...config,
        }),
      });
      const job = await res.json();
      if (!res.ok) throw new Error(job.error || 'Batch failed to start');
      setBatchJobId(job.id);
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <>
      <header>
        <h1>Browser Performance Analyzer</h1>
        <p className="subtitle">From one URL to a full batch — Lighthouse scores + AI diagnosis.</p>
      </header>

      <main className={mode === 'dashboard' ? 'wide' : undefined}>
        <div className="mode-tabs">
          <button
            type="button"
            className={`tab${mode === 'single' ? ' active' : ''}`}
            onClick={() => setMode('single')}
          >
            Single URL
          </button>
          <button
            type="button"
            className={`tab${mode === 'batch' ? ' active' : ''}`}
            onClick={() => setMode('batch')}
          >
            Batch / Sitemap
          </button>
          <button
            type="button"
            className={`tab${mode === 'dashboard' ? ' active' : ''}`}
            onClick={() => setMode('dashboard')}
          >
            Dashboard
          </button>
        </div>

        {mode !== 'dashboard' && (
        <form className="analyze-form" onSubmit={runSingle}>
          {mode === 'single' && (
            <div className="form-row">
              <input
                className="url-input"
                type="url"
                placeholder="https://example.com"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
              <button type="submit">Analyze</button>
            </div>
          )}

          {mode === 'batch' && (
            <div>
              <textarea
                className="urls-input"
                rows={4}
                placeholder={'One URL per line\nhttps://example.com\nhttps://example.com/about'}
                value={urlsText}
                onChange={(e) => setUrlsText(e.target.value)}
              />
              <div className="form-row">
                <input
                  className="sitemap-input"
                  type="url"
                  placeholder="…or a sitemap.xml URL"
                  value={sitemap}
                  onChange={(e) => setSitemap(e.target.value)}
                />
                <button type="button" onClick={runBatch}>
                  Run Batch
                </button>
              </div>
              <label className="inline-check">
                <input
                  type="checkbox"
                  checked={diagnose}
                  onChange={(e) => setDiagnose(e.target.checked)}
                />{' '}
                Generate AI diagnosis for each page (slower)
              </label>
            </div>
          )}

          <Controls config={config} onChange={setConfig} />
        </form>
        )}

        {mode === 'single' && loading && <Loader />}
        {mode === 'single' && !loading && result && <Results data={result} />}
        {mode === 'batch' && batchJobId && <BatchResults jobId={batchJobId} />}
        {mode === 'dashboard' && <Dashboard onAnalyze={analyzeFromDashboard} />}
      </main>
    </>
  );
}
