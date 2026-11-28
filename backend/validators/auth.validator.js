const { z } = require('zod');
const { email, password } = require('./common');

const token = z.string().min(20).max(200);

exports.register = z.object({
  name: z.string().trim().min(2, 'Name is required').max(100),
  companyName: z.string().trim().min(2, 'Company name is required').max(120),
  email,
  password,
});

exports.login = z.object({ email, password: z.string().min(1).max(128) });
exports.emailOnly = z.object({ email });
exports.tokenOnly = z.object({ token });
exports.resetPassword = z.object({ token, password });
exports.changePassword = z.object({ currentPassword: z.string().min(1).max(128), newPassword: password });
exports.acceptInvite = z.object({ token, name: z.string().trim().min(2).max(100), password });
exports.updateMe = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  jobTitle: z.string().trim().max(100).optional(),
  phone: z.string().trim().max(30).optional(),
  timezone: z.string().trim().max(60).optional(),
}).strict();
