/**
 * Evaluates a run's core metrics against a URL's performance budget.
 * Only fields that are actually set on the budget are checked, so a partial
 * budget (e.g. just "score >= 90") is valid.
 *
 * @param {object} metrics  { performance_score, lcp, cls, tbt }
 * @param {object|null} settings  a settings row (min_score, max_lcp, ...)
 * @returns {{ hasBudget: boolean, pass: boolean, breaches: string[] }}
 */
export function evaluateBudget(metrics, settings) {
  if (!settings) return { hasBudget: false, pass: true, breaches: [] };

  const ms = (v) => Math.round(v) + ' ms';
  const checks = [
    { key: 'min_score', label: 'Performance score', actual: metrics.performance_score, cmp: 'min', fmt: (v) => Math.round(v) },
    { key: 'max_lcp', label: 'LCP', actual: metrics.lcp, cmp: 'max', fmt: ms },
    { key: 'max_cls', label: 'CLS', actual: metrics.cls, cmp: 'max', fmt: (v) => Number(v).toFixed(3) },
    { key: 'max_tbt', label: 'TBT', actual: metrics.tbt, cmp: 'max', fmt: ms },
  ];

  const breaches = [];
  let hasBudget = false;

  for (const c of checks) {
    const limit = settings[c.key];
    if (limit == null) continue;
    hasBudget = true;
    if (c.cmp === 'min' && c.actual < limit) {
      breaches.push(`${c.label} ${c.fmt(c.actual)} is below budget ${c.fmt(limit)}`);
    }
    if (c.cmp === 'max' && c.actual > limit) {
      breaches.push(`${c.label} ${c.fmt(c.actual)} exceeds budget ${c.fmt(limit)}`);
    }
  }

  return { hasBudget, pass: breaches.length === 0, breaches };
}
