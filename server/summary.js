/**
 * Turns a full Lighthouse result (LHR) into a rich, UI-ready summary object.
 * Everything here is defensive (optional chaining + fallbacks) because which
 * audits are present depends on the page and the Lighthouse config.
 */

function ratingFromScore(score) {
  if (score === null || score === undefined) return 'none';
  if (score >= 0.9) return 'good';
  if (score >= 0.5) return 'ok';
  return 'poor';
}

/** A named audit's numericValue / displayValue / score, safely. */
function metricFrom(lhr, auditId) {
  const a = lhr.audits?.[auditId];
  if (!a) return null;
  return {
    id: auditId,
    title: a.title,
    numericValue: a.numericValue ?? null,
    displayValue: a.displayValue ?? null,
    score: a.score ?? null,
    rating: ratingFromScore(a.score),
  };
}

function categoryScores(lhr) {
  const cats = lhr.categories || {};
  return Object.values(cats).map((c) => ({
    id: c.id,
    title: c.title,
    score: c.score === null || c.score === undefined ? null : Math.round(c.score * 100),
    rating: ratingFromScore(c.score),
  }));
}

function opportunities(lhr) {
  return Object.values(lhr.audits || {})
    .filter((a) => a.details?.type === 'opportunity' && a.score !== null && a.score < 1)
    .map((a) => ({
      id: a.id,
      title: a.title,
      description: (a.description || '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1'),
      savingsMs: a.details.overallSavingsMs || 0,
      savingsBytes: a.details.overallSavingsBytes || 0,
    }))
    .sort((a, b) => b.savingsMs - a.savingsMs);
}

function diagnostics(lhr, oppTitles) {
  return Object.values(lhr.audits || {})
    .filter(
      (a) =>
        a.score !== null &&
        a.score < 0.9 &&
        a.scoreDisplayMode === 'binary' &&
        !oppTitles.has(a.title)
    )
    .map((a) => ({
      id: a.id,
      title: a.title,
      score: a.score,
      displayValue: a.displayValue ?? null,
      description: (a.description || '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1'),
    }));
}

function resourceSummary(lhr) {
  const items = lhr.audits?.['resource-summary']?.details?.items || [];
  return items
    .filter((i) => i.resourceType !== 'total' || items.length === 1)
    .map((i) => ({
      type: i.label || i.resourceType,
      requestCount: i.requestCount || 0,
      transferSize: i.transferSize || 0,
    }));
}

function mainThreadBreakdown(lhr) {
  const items = lhr.audits?.['mainthread-work-breakdown']?.details?.items || [];
  return items
    .map((i) => ({ group: i.groupLabel || i.group, duration: i.duration || 0 }))
    .sort((a, b) => b.duration - a.duration);
}

function thirdParty(lhr) {
  const items = lhr.audits?.['third-party-summary']?.details?.items || [];
  return items
    .map((i) => ({
      entity: typeof i.entity === 'object' ? i.entity?.text || i.entity?.url : i.entity,
      transferSize: i.transferSize || 0,
      blockingTime: i.blockingTime || 0,
      mainThreadTime: i.mainThreadTime || 0,
    }))
    .sort((a, b) => b.blockingTime - a.blockingTime)
    .slice(0, 10);
}

function lcpElement(lhr) {
  const items = lhr.audits?.['largest-contentful-paint-element']?.details?.items || [];
  // Newer Lighthouse nests the node under a sub-table; older keeps it flat.
  const node = items[0]?.node || items[0]?.items?.[0]?.node;
  if (!node) return null;
  return { snippet: node.snippet || null, selector: node.selector || null, label: node.nodeLabel || null };
}

function filmstrip(lhr) {
  const items = lhr.audits?.['screenshot-thumbnails']?.details?.items || [];
  return items.map((i) => ({ timing: i.timing, data: i.data }));
}

function auditTotals(lhr) {
  const audits = Object.values(lhr.audits || {});
  const scored = audits.filter((a) => a.score !== null && a.scoreDisplayMode !== 'notApplicable');
  return {
    passed: scored.filter((a) => a.score >= 0.9).length,
    total: scored.length,
  };
}

/**
 * The core numeric metrics we persist per run (and rank batches by). Shared by
 * the single-analyze and batch paths so both store identical shapes.
 */
export function extractCoreMetrics(lhr) {
  const m = lhr.audits?.metrics?.details?.items?.[0] || {};
  return {
    performance_score: Math.round((lhr.categories.performance?.score || 0) * 100),
    lcp: m.largestContentfulPaint || 0,
    cls: m.cumulativeLayoutShift || 0,
    tbt: m.totalBlockingTime || 0,
    fcp: m.firstContentfulPaint || 0,
    speed_index: m.speedIndex || 0,
  };
}

export function extractSummary(lhr) {
  const opps = opportunities(lhr);
  const oppTitles = new Set(opps.map((o) => o.title));

  return {
    finalUrl: lhr.finalDisplayedUrl || lhr.finalUrl || lhr.requestedUrl || null,
    fetchTime: lhr.fetchTime || null,
    lighthouseVersion: lhr.lighthouseVersion || null,
    environment: {
      formFactor: lhr.configSettings?.formFactor || null,
      throttlingMethod: lhr.configSettings?.throttlingMethod || null,
      userAgent: lhr.environment?.networkUserAgent || lhr.userAgent || null,
      benchmarkIndex: lhr.environment?.benchmarkIndex ?? null,
    },
    categories: categoryScores(lhr),
    metrics: [
      metricFrom(lhr, 'first-contentful-paint'),
      metricFrom(lhr, 'largest-contentful-paint'),
      metricFrom(lhr, 'total-blocking-time'),
      metricFrom(lhr, 'cumulative-layout-shift'),
      metricFrom(lhr, 'speed-index'),
      metricFrom(lhr, 'interactive'),
    ].filter(Boolean),
    screenshot: lhr.audits?.['final-screenshot']?.details?.data || null,
    filmstrip: filmstrip(lhr),
    lcpElement: lcpElement(lhr),
    opportunities: opps,
    diagnostics: diagnostics(lhr, oppTitles),
    resourceSummary: resourceSummary(lhr),
    mainThreadBreakdown: mainThreadBreakdown(lhr),
    thirdParty: thirdParty(lhr),
    auditTotals: auditTotals(lhr),
  };
}
