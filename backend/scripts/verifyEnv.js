const path = require('path');
const dotenv = require('dotenv');

function isValidMongoUri(rawUri) {
  const uri = String(rawUri || '').trim();
  if (!uri) return false;
  if (
    uri.includes('YOUR_USERNAME') ||
    uri.includes('YOUR_CLUSTER') ||
    uri.includes('your_mongodb_connection_string')
  ) {
    return false;
  }

  const isAtlas =
    uri.startsWith('mongodb+srv://') && /@[^/]+\.mongodb\.net(\/|$|\?)/i.test(uri);
  const isLocal = /^mongodb:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/[a-zA-Z0-9_-]+/i.test(
    uri
  );

  return isAtlas || isLocal;
}

if (require.main === module) {
  dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env') });

  const portOk = process.env.PORT === '5000';
  const mongoOk = isValidMongoUri(process.env.MONGODB_URI);
  const jwtSecret = (process.env.JWT_SECRET || '').trim();
  const jwtOk =
    jwtSecret.length >= 32 &&
    jwtSecret !== 'your_secret_key' &&
    jwtSecret !== 'GENERATE_A_SECURE_SECRET';
  const jwtExpOk = Boolean(process.env.JWT_EXPIRES_IN);
  const corsOk = Boolean(process.env.CORS_ORIGIN);
  const aiOk = Boolean(process.env.AI_SERVICE_URL);
  const adminOk = Boolean(
    process.env.ADMIN_EMAIL &&
      process.env.ADMIN_PASSWORD &&
      process.env.ADMIN_PASSWORD !== 'change_this_secure_password' &&
      process.env.ADMIN_PASSWORD !== 'SET_A_SECURE_PASSWORD'
  );

  console.log(`PORT: ${portOk ? 'CONFIGURED' : 'INVALID'}`);
  console.log(`MongoDB URI: ${mongoOk ? 'CORRECT' : 'INVALID'}`);
  console.log(`JWT Secret: ${jwtOk ? 'CONFIGURED' : 'INVALID'}`);
  console.log(`JWT Expiration: ${jwtExpOk ? 'CONFIGURED' : 'MISSING'}`);
  console.log(`CORS Origin: ${corsOk ? 'CONFIGURED' : 'MISSING'}`);
  console.log(`AI Service URL: ${aiOk ? 'CONFIGURED' : 'MISSING'}`);
  console.log(`Admin Configuration: ${adminOk ? 'CONFIGURED' : 'MISSING'}`);

  if (!portOk || !mongoOk || !jwtOk || !jwtExpOk || !corsOk || !aiOk || !adminOk) {
    process.exit(1);
  }
}

module.exports = { isValidMongoUri };
