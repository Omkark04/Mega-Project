const rateLimit = require('express-rate-limit');

const make = (windowMs, limit, message) =>
  rateLimit({
    windowMs, limit, standardHeaders: true, legacyHeaders: false,
    handler: (req, res) => res.status(429).json({ success: false, error: { code: 'RATE_LIMITED', message } }),
  });

exports.globalLimiter = make(15 * 60 * 1000, 300, 'Too many requests');
exports.authLimiter = make(15 * 60 * 1000, process.env.NODE_ENV === 'production' ? 20 : 300, 'Too many authentication attempts');
exports.aiLimiter = make(60 * 60 * 1000, 20, 'AI request limit reached');
exports.uploadLimiter = make(15 * 60 * 1000, 60, 'Too many upload requests');
