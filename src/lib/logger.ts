const REDACTED_KEYS = new Set([
  'phone',
  'address',
  'drop_address',
  'email',
  'password',
  'otp',
  'delivery_otp',
  'pickup_code',
  'qr_token',
  'token',
  'secret',
]);

function sanitize(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (REDACTED_KEYS.has(key.toLowerCase())) {
      out[key] = '[REDACTED]';
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      out[key] = sanitize(value as Record<string, unknown>);
    } else {
      out[key] = value;
    }
  }
  return out;
}

export const logger = {
  info(event: string, meta: Record<string, unknown> = {}) {
    console.info(
      JSON.stringify({
        level: 'info',
        ts: new Date().toISOString(),
        event,
        ...sanitize(meta),
      })
    );
  },
  warn(event: string, meta: Record<string, unknown> = {}) {
    console.warn(
      JSON.stringify({
        level: 'warn',
        ts: new Date().toISOString(),
        event,
        ...sanitize(meta),
      })
    );
  },
  error(event: string, meta: Record<string, unknown> = {}) {
    console.error(
      JSON.stringify({
        level: 'error',
        ts: new Date().toISOString(),
        event,
        ...sanitize(meta),
      })
    );
  },
};
