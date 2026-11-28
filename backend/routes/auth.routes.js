const router = require('express').Router();
const c = require('../controllers/auth.controller');
const v = require('../validators/auth.validator');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');

router.post('/register', authLimiter, validate({ body: v.register }), c.register);
router.post('/verify-email', authLimiter, validate({ body: v.tokenOnly }), c.verifyEmail);
router.post('/resend-verification', authLimiter, validate({ body: v.emailOnly }), c.resendVerification);
router.post('/login', authLimiter, validate({ body: v.login }), c.login);
router.post('/refresh', c.refresh); // cookie-based; not rate limited by authLimiter (runs on every page load)
router.post('/logout', c.logout); // public on purpose: must work with an expired access token
router.post('/logout-all', authenticate, c.logoutAll);
router.post('/forgot-password', authLimiter, validate({ body: v.emailOnly }), c.forgotPassword);
router.post('/reset-password', authLimiter, validate({ body: v.resetPassword }), c.resetPassword);
router.post('/change-password', authenticate, authLimiter, validate({ body: v.changePassword }), c.changePassword);
router.post('/accept-invite', authLimiter, validate({ body: v.acceptInvite }), c.acceptInvite);
router.get('/invite/:token', c.getInvite);
router.get('/me', authenticate, c.me);
router.patch('/me', authenticate, validate({ body: v.updateMe }), c.updateMe);

module.exports = router;
