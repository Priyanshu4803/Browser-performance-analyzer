/**
 * Audit configuration presets (device / network / CPU) shared by the
 * Lighthouse runner and the API validation layer, so both agree on what a
 * valid config looks like and what each preset means.
 *
 * Network throttling uses Lighthouse's "simulate" (Lantern) method, which is
 * driven by rttMs + throughputKbps. CPU throttling is a separate slowdown
 * multiplier applied on top, which is why the two are independent presets.
 */

export const DEVICES = {
  mobile: {
    label: 'Mobile',
    formFactor: 'mobile',
    screenEmulation: { mobile: true, width: 412, height: 823, deviceScaleFactor: 1.75, disabled: false },
    userAgent:
      'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36',
  },
  desktop: {
    label: 'Desktop',
    formFactor: 'desktop',
    screenEmulation: { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false },
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  },
};

export const NETWORKS = {
  none: { label: 'No throttling', rttMs: 0, throughputKbps: 40000 },
  'slow-4g': { label: 'Slow 4G', rttMs: 150, throughputKbps: 1638.4 },
  'fast-4g': { label: 'Fast 4G', rttMs: 75, throughputKbps: 4096 },
};

export const CPUS = {
  1: '1× (no slowdown)',
  4: '4× slowdown',
  6: '6× slowdown',
};

/** Lighthouse's own mobile defaults, so an unspecified run matches PageSpeed. */
export const DEFAULT_CONFIG = { device: 'mobile', network: 'slow-4g', cpu: 4 };

/**
 * Coerces arbitrary request input into a valid config, falling back to the
 * default for any field that is missing or not a known preset.
 */
export function resolveConfig(raw = {}) {
  const device = DEVICES[raw.device] ? raw.device : DEFAULT_CONFIG.device;
  const network = NETWORKS[raw.network] ? raw.network : DEFAULT_CONFIG.network;
  const cpuNum = Number(raw.cpu);
  const cpu = CPUS[cpuNum] ? cpuNum : DEFAULT_CONFIG.cpu;
  return { device, network, cpu };
}

/** Human-readable one-liner for a resolved config (used in UI + exports). */
export function describeConfig(config) {
  const device = DEVICES[config.device]?.label || config.device;
  const network = NETWORKS[config.network]?.label || config.network;
  return `${device} · ${network} · CPU ${config.cpu}×`;
}
