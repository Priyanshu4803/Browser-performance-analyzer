import { useEffect, useState } from 'react';
import {
  Chart as ChartJS,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Legend,
  Tooltip,
} from 'chart.js';
import { Line } from 'react-chartjs-2';

ChartJS.register(LineElement, PointElement, LinearScale, CategoryScale, Legend, Tooltip);

export default function TrendChart({ url }) {
  const [history, setHistory] = useState([]);

  useEffect(() => {
    let active = true;
    fetch('/api/history?url=' + encodeURIComponent(url))
      .then((r) => r.json())
      .then((h) => {
        if (active) setHistory(Array.isArray(h) ? h : []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [url]);

  if (history.length < 2) return null;

  const data = {
    labels: history.map((h) => new Date(h.timestamp).toLocaleString()),
    datasets: [
      {
        label: 'Performance Score',
        data: history.map((h) => h.performance_score),
        borderColor: '#4f8cff',
        yAxisID: 'y',
      },
      {
        label: 'LCP (ms)',
        data: history.map((h) => h.lcp),
        borderColor: '#ff6b6b',
        yAxisID: 'y1',
      },
    ],
  };

  const options = {
    scales: {
      y: { beginAtZero: true, max: 100, position: 'left' },
      y1: { beginAtZero: true, position: 'right', grid: { drawOnChartArea: false } },
    },
  };

  return (
    <div className="chart-box card">
      <h2>Trend</h2>
      <Line data={data} options={options} height={100} />
    </div>
  );
}
