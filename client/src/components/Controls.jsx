export default function Controls({ config, onChange }) {
  const set = (key) => (e) => {
    const value = key === 'cpu' ? Number(e.target.value) : e.target.value;
    onChange({ ...config, [key]: value });
  };

  return (
    <div className="controls">
      <label>
        Device
        <select value={config.device} onChange={set('device')}>
          <option value="mobile">Mobile</option>
          <option value="desktop">Desktop</option>
        </select>
      </label>
      <label>
        Network
        <select value={config.network} onChange={set('network')}>
          <option value="slow-4g">Slow 4G</option>
          <option value="fast-4g">Fast 4G</option>
          <option value="none">No throttling</option>
        </select>
      </label>
      <label>
        CPU
        <select value={config.cpu} onChange={set('cpu')}>
          <option value="4">4× slowdown</option>
          <option value="6">6× slowdown</option>
          <option value="1">1× (none)</option>
        </select>
      </label>
    </div>
  );
}
