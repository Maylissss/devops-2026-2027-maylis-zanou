const crypto = require('node:crypto');

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };

function formatValue(value) {
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  const text = value instanceof Error ? value.message : String(value);
  return /[\s="]/.test(text) || text === '' ? JSON.stringify(text) : text;
}

function formatFields(fields) {
  return Object.entries(fields)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([key, value]) => `${key}=${formatValue(value)}`)
    .join(' ');
}

function createLogger(service, env = process.env) {
  const configured = String(env.LOG_LEVEL || 'info').toLowerCase();
  const threshold = LEVELS[configured] ?? LEVELS.info;

  function write(level, message, fields = {}) {
    if (LEVELS[level] < threshold) return;
    const pairs = formatFields(fields);
    const line = `${new Date().toISOString()} ${level.toUpperCase().padEnd(5)} ${service} ${message}${pairs ? ` ${pairs}` : ''}\n`;
    (LEVELS[level] >= LEVELS.warn ? process.stderr : process.stdout).write(line);
  }

  return {
    level: Object.keys(LEVELS).find((name) => LEVELS[name] === threshold),
    debug: (message, fields) => write('debug', message, fields),
    info: (message, fields) => write('info', message, fields),
    warn: (message, fields) => write('warn', message, fields),
    error: (message, fields) => write('error', message, fields),
  };
}

function newRequestId() {
  return crypto.randomBytes(3).toString('hex');
}

function requestLogger(log) {
  return (req, res, next) => {
    const incoming = req.get('x-request-id');
    req.id = incoming && /^[\w.-]{1,64}$/.test(incoming) ? incoming : newRequestId();
    res.setHeader('X-Request-Id', req.id);
    const startedAt = process.hrtime.bigint();

    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
      const message = `${req.method} ${req.originalUrl} ${res.statusCode} ${durationMs.toFixed(1)}ms`;
      const fields = { id: req.id };
      if (res.statusCode >= 500) log.error(message, fields);
      else if (res.statusCode >= 400) log.warn(message, fields);
      else log.info(message, fields);
    });

    next();
  };
}

module.exports = { createLogger, requestLogger };
