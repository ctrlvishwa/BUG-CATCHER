const sanitize = (msg) => {
  if (typeof msg !== 'string') return msg;
  return msg
    .replace(/gsk_[a-zA-Z0-9_-]+/g, '[REDACTED_API_KEY]')
    .replace(/Bearer\s+[a-zA-Z0-9._-]+/gi, 'Bearer [REDACTED_TOKEN]');
};

export const logger = {
  info: (...args) => console.log('[INFO]', ...args.map(a => typeof a === 'string' ? sanitize(a) : a)),
  warn: (...args) => console.warn('[WARN]', ...args.map(a => typeof a === 'string' ? sanitize(a) : a)),
  error: (...args) => console.error('[ERROR]', ...args.map(a => typeof a === 'string' ? sanitize(a) : a)),
  debug: (...args) => {
    if (process.env.NODE_ENV !== 'production') {
      console.log('[DEBUG]', ...args.map(a => typeof a === 'string' ? sanitize(a) : a));
    }
  }
};
