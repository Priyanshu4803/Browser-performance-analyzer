export const NETWORK_LABELS = { none: 'No throttling', 'slow-4g': 'Slow 4G', 'fast-4g': 'Fast 4G' };
export const DEVICE_LABELS = { mobile: 'Mobile', desktop: 'Desktop' };

export function scoreClass(score) {
  if (score >= 90) return 'good';
  if (score >= 50) return 'ok';
  return 'poor';
}

export function fmtBytes(bytes) {
  if (!bytes) return '0 KB';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

export function fmtMs(ms) {
  if (ms == null) return '--';
  return Math.round(ms).toLocaleString() + ' ms';
}
