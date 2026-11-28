const env = require('../config/env');

const NAME = 'refreshToken';

// In production:
// - If frontend & backend share a custom parent domain (e.g. app.worksync.com & api.worksync.com with COOKIE_DOMAIN=.worksync.com),
//   SameSite=Lax works as a first-party cookie.
// - If deployed on default domains (e.g. *.vercel.app and *.up.railway.app without COOKIE_DOMAIN),
//   cross-site cookies require SameSite=None and Secure=true.
function resolveSameSite() {
  if (env.COOKIE_SAMESITE) return env.COOKIE_SAMESITE;
  if (env.NODE_ENV === 'production' && !env.COOKIE_DOMAIN) return 'none';
  return 'lax';
}

const options = () => ({
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: resolveSameSite(),
  path: '/api/v1/auth',
  domain: env.COOKIE_DOMAIN || undefined,
});

exports.setRefreshCookie = (res, token) =>
  res.cookie(NAME, token, { ...options(), maxAge: env.REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60 * 1000 });

exports.clearRefreshCookie = (res) => res.clearCookie(NAME, options());

exports.getRefreshCookie = (req) => req.cookies && req.cookies[NAME];
