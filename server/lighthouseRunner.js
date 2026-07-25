import * as chromeLauncher from 'chrome-launcher';
import lighthouse from 'lighthouse';
import puppeteer from 'puppeteer';

import { DEVICES, NETWORKS, resolveConfig } from './auditConfig.js';

/**
 * Launches headless Chromium (via puppeteer's bundled binary) and runs a
 * Lighthouse performance audit against the given URL, emulating the requested
 * device, network, and CPU conditions.
 *
 * @param {string} url
 * @param {{device?: string, network?: string, cpu?: number}} [rawConfig]
 * @returns {Promise<object>} the parsed Lighthouse result (LHR) JSON
 */
export async function runLighthouse(url, rawConfig) {
  const config = resolveConfig(rawConfig);
  const device = DEVICES[config.device];
  const network = NETWORKS[config.network];

  // On a server/VM (especially ARM) we use the system-installed Chromium set
  // via CHROME_PATH; locally we fall back to Puppeteer's bundled binary.
  const chromePath =
    process.env.CHROME_PATH || process.env.PUPPETEER_EXECUTABLE_PATH || puppeteer.executablePath();

  const chrome = await chromeLauncher.launch({
    chromePath,
    chromeFlags: [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
    ],
  });

  try {
    const options = {
      logLevel: 'error',
      output: 'json',
      onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
      port: chrome.port,
      // Device emulation
      formFactor: device.formFactor,
      screenEmulation: device.screenEmulation,
      emulatedUserAgent: device.userAgent,
      // Network + CPU throttling (Lantern simulation)
      throttlingMethod: 'simulate',
      throttling: {
        rttMs: network.rttMs,
        throughputKbps: network.throughputKbps,
        cpuSlowdownMultiplier: config.cpu,
        // Only consumed by the 'devtools' method; harmless (and 0 = ignored) here.
        requestLatencyMs: 0,
        downloadThroughputKbps: 0,
        uploadThroughputKbps: 0,
      },
    };
    const runnerResult = await lighthouse(url, options);

    if (!runnerResult || !runnerResult.report) {
      throw new Error('Lighthouse returned no report — the page may have failed to load.');
    }

    return JSON.parse(runnerResult.report);
  } finally {
    await chrome.kill();
  }
}
