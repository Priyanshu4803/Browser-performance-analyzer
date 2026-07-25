import { useEffect, useRef, useState } from 'react';

const EMPTY = {
  min_score: '',
  max_lcp: '',
  max_cls: '',
  max_tbt: '',
  monitor_enabled: false,
  monitor_interval_min: 60,
  device: 'mobile',
  network: 'slow-4g',
  cpu: 4,
};

// Nulls from the API become '' so the inputs stay controlled + clearable.
function fromApi(s) {
  return {
    min_score: s.min_score ?? '',
    max_lcp: s.max_lcp ?? '',
    max_cls: s.max_cls ?? '',
    max_tbt: s.max_tbt ?? '',
    monitor_enabled: !!s.monitor_enabled,
    monitor_interval_min: s.monitor_interval_min ?? 60,
    device: s.device ?? 'mobile',
    network: s.network ?? 'slow-4g',
    cpu: s.cpu ?? 4,
  };
}

export default function BudgetSettings({ url, onSaved, onClose }) {
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    let active = true;
    fetch('/api/settings?url=' + encodeURIComponent(url))
      .then((r) => r.json())
      .then((s) => active && setForm(fromApi(s)))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [url]);

  // Bring the editor into view whenever it opens (or switches to another URL).
  useEffect(() => {
    rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [url]);

  const set = (key) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
  };

  async function save() {
    setSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, ...form }),
      });
      if (!res.ok) throw new Error('Failed to save');
      onSaved?.();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="budget-editor" ref={rootRef}>
      <div className="budget-editor-head">
        <strong>Budget &amp; monitoring</strong>
        <span className="budget-url">{url}</span>
      </div>

      <div className="budget-grid">
        <label>
          Min score
          <input type="number" min="0" max="100" placeholder="—" value={form.min_score} onChange={set('min_score')} />
        </label>
        <label>
          Max LCP (ms)
          <input type="number" min="0" placeholder="—" value={form.max_lcp} onChange={set('max_lcp')} />
        </label>
        <label>
          Max CLS
          <input type="number" min="0" step="0.01" placeholder="—" value={form.max_cls} onChange={set('max_cls')} />
        </label>
        <label>
          Max TBT (ms)
          <input type="number" min="0" placeholder="—" value={form.max_tbt} onChange={set('max_tbt')} />
        </label>
      </div>

      <label className="inline-check">
        <input type="checkbox" checked={form.monitor_enabled} onChange={set('monitor_enabled')} /> Monitor
        automatically
      </label>

      {form.monitor_enabled && (
        <div className="budget-grid">
          <label>
            Every (min)
            <input type="number" min="5" value={form.monitor_interval_min} onChange={set('monitor_interval_min')} />
          </label>
          <label>
            Device
            <select value={form.device} onChange={set('device')}>
              <option value="mobile">Mobile</option>
              <option value="desktop">Desktop</option>
            </select>
          </label>
          <label>
            Network
            <select value={form.network} onChange={set('network')}>
              <option value="slow-4g">Slow 4G</option>
              <option value="fast-4g">Fast 4G</option>
              <option value="none">No throttling</option>
            </select>
          </label>
          <label>
            CPU
            <select value={form.cpu} onChange={set('cpu')}>
              <option value="4">4×</option>
              <option value="6">6×</option>
              <option value="1">1×</option>
            </select>
          </label>
        </div>
      )}

      <div className="budget-actions">
        <button type="button" onClick={save} disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button type="button" className="ghost" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}
