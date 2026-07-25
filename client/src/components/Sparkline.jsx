// Lightweight inline-SVG sparkline for performance-score history (0–100).
export default function Sparkline({ data, width = 90, height = 24 }) {
  if (!data || data.length < 2) return <span className="spark-empty">—</span>;

  const step = width / (data.length - 1);
  const points = data
    .map((v, i) => `${(i * step).toFixed(1)},${(height - (v / 100) * height).toFixed(1)}`)
    .join(' ');

  const last = data[data.length - 1];
  const stroke = last >= 90 ? '#4ade80' : last >= 50 ? '#fbbf24' : '#f87171';

  return (
    <svg width={width} height={height} className="sparkline" aria-hidden="true">
      <polyline points={points} fill="none" stroke={stroke} strokeWidth="1.5" />
    </svg>
  );
}
