// Usage: npm run r2:cors
const { PutBucketCorsCommand } = require('@aws-sdk/client-s3');
const env = require('../config/env');
const { r2, bucket } = require('../config/r2');

const origins = [...new Set(['http://localhost:5173', ...env.CLIENT_URL.split(',').map((s) => s.trim()).filter(Boolean)])];

const corsRules = [
  {
    AllowedOrigins: origins,
    AllowedMethods: ['GET', 'PUT', 'HEAD'],
    AllowedHeaders: ['Content-Type', 'Authorization', 'x-amz-*'],
    ExposeHeaders: ['ETag'],
    MaxAgeSeconds: 3600,
  },
];

(async () => {
  if (!bucket) {
    console.error('R2_BUCKET / R2_BUCKET_NAME is not set in backend/.env');
    process.exit(1);
  }
  try {
    await r2.send(new PutBucketCorsCommand({ Bucket: bucket, CORSConfiguration: { CORSRules: corsRules } }));
    console.log(`CORS policy applied to R2 bucket "${bucket}" for origins:`, origins);
  } catch (err) {
    console.error('Could not update R2 CORS via API token:', err.message);
    console.log('\nPaste this JSON manually in Cloudflare Dashboard -> R2 ->', bucket, '-> Settings -> CORS Policy:\n');
    console.log(JSON.stringify(corsRules, null, 2));
    process.exit(1);
  }
})();
