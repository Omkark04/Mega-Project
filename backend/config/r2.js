const { S3Client } = require('@aws-sdk/client-s3');
const env = require('./env');

// Cloudflare R2 is S3-compatible.
// Disable automatic CRC32 checksums on presigned URLs (AWS SDK v3.729+ defaults to WHEN_SUPPORTED,
// which injects x-amz-checksum-crc32=AAAAAA== into browser PUT URLs and breaks R2 uploads).
const r2 = new S3Client({
  region: 'auto',
  endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
  },
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
});

module.exports = { r2, bucket: env.R2_BUCKET };
