/**
 * Compares the current run's key metrics against the previous run for the
 * same URL and flags any that got meaningfully worse. Powers the regression
 * banner, the AI diagnosis context, and the monitor's alerting.
 */
export function detectRegression(current, previous) {
  if (!previous) return null;

  const checks = [
    { key: 'lcp', label: 'LCP', threshold: 0.15 },
    { key: 'cls', label: 'CLS', threshold: 0.15 },
    { key: 'tbt', label: 'TBT', threshold: 0.2 },
  ];

  const regressions = [];
  for (const { key, label, threshold } of checks) {
    const prev = previous[key];
    const curr = current[key];
    if (prev > 0 && (curr - prev) / prev > threshold) {
      const pct = Math.round(((curr - prev) / prev) * 100);
      regressions.push(
        `${label} increased from ${prev.toFixed(2)} to ${curr.toFixed(2)} (${pct}% worse) vs the run on ${previous.timestamp}`
      );
    }
  }

  return regressions.length ? regressions.join('; ') : null;
}
