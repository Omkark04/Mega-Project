const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const compression = require('compression');
const hpp = require('hpp');
const mongoose = require('mongoose');
const pinoHttp = require('pino-http');
const { randomUUID } = require('crypto');

const env = require('./config/env');
const logger = require('./utils/logger');
const routes = require('./routes');
const { globalLimiter } = require('./middleware/rateLimit');
const { notFound, errorHandler } = require('./middleware/error');

// Express 5 compatible NoSQL injection sanitizer (mutates in place without reassigning read-only req.query)
function sanitizeInPlace(obj) {
  if (!obj || typeof obj !== 'object') return;
  for (const key of Object.keys(obj)) {
    if (key.startsWith('$') || key.includes('.')) {
      delete obj[key];
    } else {
      sanitizeInPlace(obj[key]);
    }
  }
}

const app = express();
app.set('trust proxy', 1);

app.use(pinoHttp({ logger, genReqId: (req) => req.headers['x-request-id'] || randomUUID(), autoLogging: { ignore: (req) => req.url === '/health' } }));
app.use(helmet());
app.use(cors({ origin: env.CLIENT_URL.split(','), credentials: true }));
app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());
app.use((req, _res, next) => {
  sanitizeInPlace(req.body);
  sanitizeInPlace(req.query);
  sanitizeInPlace(req.params);
  next();
});
app.use(hpp());
app.use(globalLimiter);

app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.get('/ready', (req, res) =>
  mongoose.connection.readyState === 1 ? res.json({ status: 'ready' }) : res.status(503).json({ status: 'not_ready' }));

app.use('/api/v1', routes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
