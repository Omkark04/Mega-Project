const pino = require('pino');

const isDev = (process.env.NODE_ENV || 'development') === 'development';

let hasPinoPretty = false;
if (isDev) {
  try {
    require.resolve('pino-pretty');
    hasPinoPretty = true;
  } catch {
    hasPinoPretty = false;
  }
}

module.exports = pino({
  level: process.env.LOG_LEVEL || 'info',
  redact: ['req.headers.authorization', 'req.headers.cookie', 'password', 'token'],
  transport: isDev && hasPinoPretty ? { target: 'pino-pretty', options: { colorize: true } } : undefined,
});
