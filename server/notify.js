/**
 * Sends an alert to an outbound webhook if one is configured. Works with any
 * endpoint that accepts a JSON `{ text }` body — Slack and Discord (with
 * /slack) incoming webhooks both do. Always logs to the console as a fallback.
 *
 * Configure via SLACK_WEBHOOK_URL (or ALERT_WEBHOOK_URL) in your .env file.
 */
export async function sendAlert(text) {
  console.log('[ALERT]', text.replace(/\n/g, ' '));

  const webhook = process.env.SLACK_WEBHOOK_URL || process.env.ALERT_WEBHOOK_URL;
  if (!webhook) return;

  try {
    await fetch(webhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
  } catch (err) {
    console.error('Failed to send alert webhook:', err.message);
  }
}
