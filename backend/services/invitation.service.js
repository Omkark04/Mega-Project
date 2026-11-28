const Invitation = require('../models/Invitation');
const User = require('../models/User');
const Company = require('../models/Company');
const Department = require('../models/Department');
const ApiError = require('../utils/ApiError');
const { scoped } = require('../utils/tenant');
const { generateOpaqueToken } = require('../utils/tokens');
const env = require('../config/env');
const mail = require('./mail.service');
const activity = require('./activity.service');

const EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;

// Always expose the direct invite link to the Company Admin so they can copy & share it
// even if Resend is in sandbox mode or email delivery is delayed.
const buildInviteLink = (token) => mail.links.invite(token);

const sanitize = (inv) => {
  const o = inv.toObject ? inv.toObject() : inv;
  delete o.tokenHash;
  return o;
};

async function deliver(req, inv, token) {
  const company = await Company.findById(req.companyId).select('name');
  await mail.sendInvitationEmail({ email: inv.email, companyName: company.name, inviterName: req.user.name, token });
}

exports.list = async (req, { status }) => {
  // lazily mark overdue invitations as expired
  await scoped(Invitation, req).updateMany({ status: 'pending', expiresAt: { $lte: new Date() } }, { status: 'expired' });
  const filter = status ? { status } : {};
  return scoped(Invitation, req).find(filter).select('-tokenHash').sort({ createdAt: -1 }).limit(200)
    .populate('departmentId', 'name').populate('invitedBy', 'name').lean();
};

exports.create = async (req, { name, email, password, role, departmentId, jobTitle }) => {
  if (await User.exists({ email })) throw ApiError.conflict('This email already has a WorkSync account');
  if (departmentId && !(await scoped(Department, req).findById(departmentId))) throw ApiError.badRequest('Department not found');

  // If the admin set a password directly while inviting, create the verified employee account immediately
  // and record the invitation as accepted so they can sign in right away.
  if (password) {
    const user = await User.create({
      name: name || email.split('@')[0],
      email,
      password,
      role,
      companyId: req.companyId,
      departmentId: departmentId || undefined,
      jobTitle: jobTitle || undefined,
      isEmailVerified: true,
      isActive: true,
    });
    const { hash } = generateOpaqueToken();
    const inv = await scoped(Invitation, req).create({
      name: user.name,
      email,
      role,
      departmentId: departmentId || undefined,
      jobTitle,
      invitedBy: req.user._id,
      tokenHash: hash,
      status: 'accepted',
      acceptedAt: new Date(),
      expiresAt: new Date(Date.now() + EXPIRY_MS),
    });
    activity.log({
      companyId: req.companyId,
      actorId: req.user._id,
      action: 'invitation.accepted',
      entity: { type: 'user', id: user._id },
      metadata: { name: user.name, email: user.email, role },
    });
    return { ...sanitize(inv), accountCreatedDirectly: true, user: user.toJSON() };
  }

  if (await scoped(Invitation, req).findOne({ email, status: 'pending', expiresAt: { $gt: new Date() } })) {
    throw ApiError.conflict('A pending invitation already exists for this email. Use resend instead.');
  }

  const { token, hash } = generateOpaqueToken();
  const inv = await scoped(Invitation, req).create({
    name: name || undefined,
    email,
    role,
    departmentId: departmentId || undefined,
    jobTitle,
    invitedBy: req.user._id,
    tokenHash: hash,
    status: 'pending',
    expiresAt: new Date(Date.now() + EXPIRY_MS),
  });
  await deliver(req, inv, token);
  activity.log({ companyId: req.companyId, actorId: req.user._id, action: 'invitation.sent', entity: { type: 'invitation', id: inv._id }, metadata: { name, email, role } });
  return { ...sanitize(inv), devInviteLink: buildInviteLink(token) };
};

exports.resend = async (req, id) => {
  const inv = await scoped(Invitation, req).findById(id);
  if (!inv || !['pending', 'expired'].includes(inv.status)) throw ApiError.notFound('Invitation not found');
  if (await User.exists({ email: inv.email })) throw ApiError.conflict('This email already has a WorkSync account');

  const { token, hash } = generateOpaqueToken();
  inv.tokenHash = hash;
  inv.status = 'pending';
  inv.expiresAt = new Date(Date.now() + EXPIRY_MS);
  await inv.save();
  await deliver(req, inv, token);
  return { ...sanitize(inv), devInviteLink: buildInviteLink(token) };
};

exports.revoke = async (req, id) => {
  const inv = await scoped(Invitation, req).findById(id);
  if (!inv || inv.status !== 'pending') throw ApiError.notFound('Invitation not found');
  inv.status = 'revoked';
  await inv.save();
  activity.log({ companyId: req.companyId, actorId: req.user._id, action: 'invitation.revoked', entity: { type: 'invitation', id: inv._id }, metadata: { email: inv.email } });
  return { revoked: true };
};
