const { v4: uuid } = require('uuid');
const env = require('../config/env');
const User = require('../models/User');
const Company = require('../models/Company');
const AuthToken = require('../models/AuthToken');
const Invitation = require('../models/Invitation');
const ApiError = require('../utils/ApiError');
const slugify = require('../utils/slugify');
const { signAccessToken, generateOpaqueToken, hashToken } = require('../utils/tokens');
const { permissionsFor } = require('../utils/permissions');
const { serializeCompany } = require('../utils/serializers');
const mail = require('./mail.service');
const activity = require('./activity.service');
const notifications = require('./notification.service');

const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;
const REFRESH_REUSE_GRACE_MS = 10 * 1000; // tolerate multi-tab refresh races
const DAY = 24 * 60 * 60 * 1000;

const autoVerify = () => env.NODE_ENV !== 'production' && env.SKIP_EMAIL_VERIFICATION === 'true';

async function uniqueSlug(name) {
  const base = slugify(name) || 'workspace';
  let slug = base;
  for (let i = 0; i < 6 && (await Company.exists({ slug })); i += 1) {
    slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
  }
  return slug;
}

async function profileOf(user) {
  const company = user.companyId ? await Company.findById(user.companyId) : null;
  return {
    user: user.toJSON(),
    permissions: permissionsFor(user.role),
    company: company ? await serializeCompany(company) : null,
  };
}

async function issueSession(user, meta = {}, familyId = uuid()) {
  const { token, hash } = generateOpaqueToken();
  await AuthToken.create({
    userId: user._id,
    type: 'refresh',
    tokenHash: hash,
    familyId,
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_EXPIRES_DAYS * DAY),
    userAgent: meta.userAgent,
    ip: meta.ip,
  });
  return { accessToken: signAccessToken(user), refreshToken: token };
}

const revokeAllRefreshTokens = (userId) =>
  AuthToken.updateMany({ userId, type: 'refresh', revokedAt: { $exists: false } }, { revokedAt: new Date() });

async function assertCanSignIn(user) {
  if (!user.isActive || user.deletedAt) throw ApiError.forbidden('Account deactivated', 'ACCOUNT_DEACTIVATED');
  if (!user.isEmailVerified) throw ApiError.forbidden('Please verify your email before signing in', 'EMAIL_NOT_VERIFIED');
  if (user.companyId) {
    const company = await Company.findById(user.companyId).select('status');
    if (!company || company.status !== 'active') throw ApiError.forbidden('Company suspended', 'COMPANY_SUSPENDED');
  }
}

async function sendVerification(user) {
  await AuthToken.deleteMany({ userId: user._id, type: 'email_verify', usedAt: { $exists: false } });
  const { token, hash } = generateOpaqueToken();
  await AuthToken.create({ userId: user._id, type: 'email_verify', tokenHash: hash, expiresAt: new Date(Date.now() + DAY) });
  await mail.sendVerificationEmail(user, token);
}

// ---------------------------------------------------------------------------

exports.register = async ({ name, email, password, companyName }) => {
  if (await User.exists({ email })) throw ApiError.conflict('An account with this email already exists');

  const company = await Company.create({ name: companyName, slug: await uniqueSlug(companyName) });
  let user;
  try {
    user = await User.create({
      name, email, password, role: 'company_admin', companyId: company._id, isEmailVerified: autoVerify(),
    });
  } catch (err) {
    await Company.deleteOne({ _id: company._id });
    throw err;
  }
  company.ownerId = user._id;
  await company.save();

  activity.log({ companyId: company._id, actorId: user._id, action: 'company.created', entity: { type: 'company', id: company._id }, metadata: { name: company.name } });

  if (!user.isEmailVerified) await sendVerification(user);
  return { emailVerificationRequired: !user.isEmailVerified };
};

exports.verifyEmail = async (token) => {
  const rec = await AuthToken.findOne({ type: 'email_verify', tokenHash: hashToken(token) });
  if (!rec) throw ApiError.badRequest('Invalid or expired verification link');
  if (rec.usedAt) return { verified: true }; // idempotent (double click / prefetch)
  if (rec.expiresAt <= new Date()) throw ApiError.badRequest('Invalid or expired verification link');

  await User.updateOne({ _id: rec.userId }, { isEmailVerified: true });
  rec.usedAt = new Date();
  await rec.save();
  return { verified: true };
};

exports.resendVerification = async (email) => {
  const user = await User.findOne({ email });
  if (user && !user.isEmailVerified && user.isActive) await sendVerification(user);
  return { sent: true }; // generic response (no account enumeration)
};

exports.login = async ({ email, password }, meta) => {
  const invalid = () => ApiError.unauthenticated('Invalid email or password', 'INVALID_CREDENTIALS');
  const user = await User.findOne({ email }).select('+password');
  if (!user || !user.password || user.deletedAt) throw invalid();

  if (user.lockUntil && user.lockUntil > new Date()) {
    throw new ApiError(423, 'ACCOUNT_LOCKED', 'Too many failed attempts. Please try again later.');
  }

  if (!(await user.comparePassword(password))) {
    user.failedLoginCount += 1;
    if (user.failedLoginCount >= MAX_FAILED_LOGINS) {
      user.lockUntil = new Date(Date.now() + LOCK_MINUTES * 60 * 1000);
      user.failedLoginCount = 0;
    }
    await user.save();
    throw invalid();
  }

  await assertCanSignIn(user);

  user.failedLoginCount = 0;
  user.lockUntil = undefined;
  user.lastLoginAt = new Date();
  await user.save();

  const session = await issueSession(user, meta);
  return { ...session, profile: await profileOf(user) };
};

exports.refresh = async (rawToken, meta) => {
  const fail = () => ApiError.unauthenticated('Session expired');
  if (!rawToken) throw fail();

  const rec = await AuthToken.findOne({ type: 'refresh', tokenHash: hashToken(rawToken) });
  if (!rec || rec.revokedAt || rec.expiresAt <= new Date()) throw fail();

  if (rec.usedAt) {
    if (Date.now() - rec.usedAt.getTime() > REFRESH_REUSE_GRACE_MS) {
      // Reuse of a rotated token => possible theft. Kill the whole family.
      await AuthToken.updateMany({ familyId: rec.familyId, type: 'refresh' }, { revokedAt: new Date() });
      throw fail();
    }
  } else {
    rec.usedAt = new Date();
    await rec.save();
  }

  const user = await User.findById(rec.userId);
  if (!user) throw fail();
  await assertCanSignIn(user);

  const session = await issueSession(user, meta, rec.familyId);
  return { ...session, profile: await profileOf(user) };
};

exports.logout = async (rawToken) => {
  if (!rawToken) return;
  const rec = await AuthToken.findOne({ type: 'refresh', tokenHash: hashToken(rawToken) });
  if (rec) await AuthToken.updateMany({ familyId: rec.familyId, type: 'refresh' }, { revokedAt: new Date() });
};

exports.logoutAll = async (user) => {
  await revokeAllRefreshTokens(user._id);
  await User.updateOne({ _id: user._id }, { $inc: { tokenVersion: 1 } });
};

exports.forgotPassword = async (email) => {
  const user = await User.findOne({ email });
  if (user && user.isActive && !user.deletedAt) {
    await AuthToken.deleteMany({ userId: user._id, type: 'password_reset', usedAt: { $exists: false } });
    const { token, hash } = generateOpaqueToken();
    await AuthToken.create({ userId: user._id, type: 'password_reset', tokenHash: hash, expiresAt: new Date(Date.now() + 30 * 60 * 1000) });
    await mail.sendPasswordResetEmail(user, token);
  }
  return { sent: true };
};

exports.resetPassword = async ({ token, password }) => {
  const rec = await AuthToken.findOne({
    type: 'password_reset', tokenHash: hashToken(token), usedAt: { $exists: false }, expiresAt: { $gt: new Date() },
  });
  if (!rec) throw ApiError.badRequest('Invalid or expired reset link');

  const user = await User.findById(rec.userId);
  if (!user) throw ApiError.badRequest('Invalid or expired reset link');

  user.password = password;
  user.tokenVersion += 1;
  user.failedLoginCount = 0;
  user.lockUntil = undefined;
  user.isEmailVerified = true; // the reset link proves mailbox ownership
  await user.save();

  rec.usedAt = new Date();
  await rec.save();
  await revokeAllRefreshTokens(user._id);
  return { reset: true };
};

exports.changePassword = async (authUser, { currentPassword, newPassword }, meta) => {
  const user = await User.findById(authUser._id).select('+password');
  if (!(await user.comparePassword(currentPassword))) throw ApiError.badRequest('Current password is incorrect');

  user.password = newPassword;
  user.tokenVersion += 1; // invalidates all other access tokens
  await user.save();
  await revokeAllRefreshTokens(user._id);

  const session = await issueSession(user, meta);
  return { ...session, profile: await profileOf(user) };
};

exports.getMe = (user) => profileOf(user);

exports.updateMe = async (user, body) => {
  ['name', 'phone', 'timezone', 'jobTitle'].forEach((f) => {
    if (body[f] !== undefined) user[f] = body[f];
  });
  await user.save();
  return profileOf(user);
};

// ----- invitations (public side) -----

async function findValidInvitation(token) {
  const inv = await Invitation.findOne({ tokenHash: hashToken(token), status: 'pending', expiresAt: { $gt: new Date() } });
  if (!inv) throw ApiError.notFound('This invitation is invalid or has expired');
  return inv;
}

exports.getInvite = async (token) => {
  const inv = await findValidInvitation(token);
  const company = await Company.findById(inv.companyId).select('name status');
  if (!company || company.status !== 'active') throw ApiError.notFound('This invitation is invalid or has expired');
  return { name: inv.name || '', email: inv.email, role: inv.role, jobTitle: inv.jobTitle || '', companyName: company.name };
};

exports.acceptInvite = async ({ token, name, password }) => {
  const inv = await findValidInvitation(token);
  const company = await Company.findById(inv.companyId).select('name status');
  if (!company || company.status !== 'active') throw ApiError.notFound('This invitation is invalid or has expired');
  if (await User.exists({ email: inv.email })) throw ApiError.conflict('An account with this email already exists');

  const user = await User.create({
    name,
    email: inv.email,
    password,
    role: inv.role,
    companyId: inv.companyId,
    departmentId: inv.departmentId,
    jobTitle: inv.jobTitle,
    isEmailVerified: true, // the invite link was delivered to this mailbox
  });

  inv.status = 'accepted';
  inv.acceptedAt = new Date();
  await inv.save();

  activity.log({ companyId: inv.companyId, actorId: user._id, action: 'invitation.accepted', entity: { type: 'user', id: user._id }, metadata: { name: user.name, email: user.email } });
  if (inv.invitedBy) {
    notifications.notify({
      companyId: inv.companyId, userId: inv.invitedBy, type: 'invite_accepted', actorId: user._id,
      title: `${user.name} joined ${company.name}`, body: `${user.email} accepted your invitation`,
      entity: { type: 'user', id: user._id },
    }).catch(() => null);
  }
  return { accepted: true };
};
