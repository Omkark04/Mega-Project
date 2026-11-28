const { PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const { v4: uuid } = require('uuid');
const { r2, bucket } = require('../config/r2');
const ApiError = require('../utils/ApiError');
const { UPLOAD } = require('../config/constants');

const safeName = (n) => n.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-120);

exports.validateFile = ({ mimeType, size }) => {
  if (!UPLOAD.ALLOWED_MIME.includes(mimeType)) throw new ApiError(422, 'FILE_TYPE_NOT_ALLOWED', 'File type not allowed');
  if (size > UPLOAD.MAX_BYTES) throw new ApiError(413, 'FILE_TOO_LARGE', 'File too large');
};

exports.buildKey = (companyId, contextType, filename) =>
  `companies/${companyId}/${contextType}/${uuid()}-${safeName(filename)}`;

exports.presignUpload = (key, mimeType) =>
  getSignedUrl(r2, new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: mimeType }), { expiresIn: 300 });

exports.presignDownload = (key, filename) =>
  getSignedUrl(
    r2,
    new GetObjectCommand({ Bucket: bucket, Key: key, ResponseContentDisposition: `attachment; filename="${safeName(filename || 'file')}"` }),
    { expiresIn: 300 }
  );

exports.presignPreview = (key) => {
  if (!key || !exports.isConfigured()) return Promise.resolve(null);
  return getSignedUrl(r2, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: 3600 });
};

exports.headObject = (key) => r2.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
exports.deleteObject = (key) => r2.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));

// ---------------------------------------------------------------------------
// Public-facing URL for a stored object (logos/avatars).
// Uses R2_PUBLIC_BASE_URL if set, otherwise a 1-hour signed URL. Returns null if R2 is not configured.
// ---------------------------------------------------------------------------
const envConfig = require('../config/env');

exports.isConfigured = () => !!(envConfig.R2_ACCOUNT_ID && envConfig.R2_ACCESS_KEY_ID && envConfig.R2_SECRET_ACCESS_KEY && envConfig.R2_BUCKET);

exports.resolveFileUrl = async (key) => {
  if (!key || !exports.isConfigured()) return null;
  if (envConfig.R2_PUBLIC_BASE_URL) return `${envConfig.R2_PUBLIC_BASE_URL.replace(/\/$/, '')}/${key}`;
  return getSignedUrl(r2, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: 3600 });
};
