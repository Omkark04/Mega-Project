const { resend, from } = require('../config/mail');
const logger = require('../utils/logger');
const env = require('../config/env');

const base = () => env.CLIENT_URL.split(',')[0].replace(/\/$/, '');

const links = {
  verify: (token) => `${base()}/verify-email?token=${token}`,
  reset: (token) => `${base()}/reset-password?token=${token}`,
  invite: (token) => `${base()}/accept-invite?token=${token}`,
};

const layout = (title, body, ctaLabel, ctaLink) => `
<div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#0f172a">
  <h2 style="color:#4f46e5;margin:0 0 16px">WorkSync</h2>
  <h3 style="margin:0 0 12px">${title}</h3>
  <p style="line-height:1.6;color:#334155">${body}</p>
  <p style="margin:24px 0"><a href="${ctaLink}" style="background:#4f46e5;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">${ctaLabel}</a></p>
  <p style="font-size:12px;color:#64748b">If the button does not work, copy this link: ${ctaLink}</p>
</div>`;

// Never throws: email problems must not break core flows.
async function send({ to, subject, html }) {
  if (!resend) {
    const link = (html.match(/href="([^"]+)"/) || [])[1];
    logger.warn({ to, subject, link }, 'RESEND_API_KEY not set - email not sent (use the link above in development)');
    return null;
  }
  try {
    const { data, error } = await resend.emails.send({ from, to, subject, html });
    if (error) logger.error({ error, to, subject }, 'Resend rejected email');
    return data;
  } catch (err) {
    logger.error({ err, to, subject }, 'Failed to send email');
    return null;
  }
}

exports.isConfigured = !!resend;
exports.links = links;
exports.send = send;

exports.sendVerificationEmail = (user, token) =>
  send({
    to: user.email,
    subject: 'Verify your WorkSync email',
    html: layout(`Welcome, ${user.name}`, 'Confirm your email address to activate your workspace.', 'Verify email', links.verify(token)),
  });

exports.sendPasswordResetEmail = (user, token) =>
  send({
    to: user.email,
    subject: 'Reset your WorkSync password',
    html: layout('Reset your password', 'Use the button below to choose a new password. This link is valid for 30 minutes.', 'Reset password', links.reset(token)),
  });

exports.sendInvitationEmail = ({ email, companyName, inviterName, token }) =>
  send({
    to: email,
    subject: `You're invited to ${companyName} on WorkSync`,
    html: layout(`Join ${companyName}`, `${inviterName} invited you to collaborate on WorkSync. This invitation is valid for 7 days.`, 'Accept invitation', links.invite(token)),
  });

exports.sendNotificationEmail = ({ to, name, title, body, ctaPath = '/notifications', ctaLabel = 'Open WorkSync' }) => {
  const url = `${base()}${ctaPath.startsWith('/') ? ctaPath : `/${ctaPath}`}`;
  return send({
    to,
    subject: `WorkSync: ${title}`,
    html: layout(`Hi ${name || 'there'}`, `<strong>${title}</strong><br/>${body || ''}`, ctaLabel, url),
  });
};
