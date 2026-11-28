const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');

exports.signAccessToken = (user) =>
  jwt.sign(
    { sub: user._id.toString(), role: user.role, companyId: user.companyId ? user.companyId.toString() : null, tokenVersion: user.tokenVersion },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES }
  );

exports.verifyAccessToken = (token) => jwt.verify(token, env.JWT_ACCESS_SECRET);

exports.hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

// Opaque random token (email verify, reset, invite, refresh). Store only the hash.
exports.generateOpaqueToken = () => {
  const token = crypto.randomBytes(32).toString('hex');
  return { token, hash: exports.hashToken(token) };
};
