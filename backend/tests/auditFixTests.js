const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { isValidMongoUri } = require('../scripts/verifyEnv');
const {
  getCachedInsights,
  setCachedInsights,
  clearInsightsCache,
} = require('../services/insightsService');

function runTests() {
  // 1. Local & Atlas MongoDB URI validation
  assert.strictEqual(
    isValidMongoUri('mongodb://127.0.0.1:27017/civiclens_ai'),
    true,
    'Local 127.0.0.1 MongoDB URI should be valid'
  );
  assert.strictEqual(
    isValidMongoUri('mongodb://localhost:27017/civiclens_ai'),
    true,
    'Local localhost MongoDB URI should be valid'
  );
  assert.strictEqual(
    isValidMongoUri('mongodb+srv://user:pass@cluster0.abcde.mongodb.net/civiclens'),
    true,
    'Atlas SRV URI should be valid'
  );
  assert.strictEqual(
    isValidMongoUri('your_mongodb_connection_string'),
    false,
    'Placeholder URI must be invalid'
  );
  console.log('PASS 1 (Local & Atlas MongoDB URI Validation): verified');

  // 2. Insights cache set & clearInsightsCache() invalidation
  setCachedInsights('audit_test_key', { ok: true });
  assert.deepStrictEqual(getCachedInsights('audit_test_key'), { ok: true });
  clearInsightsCache();
  assert.strictEqual(getCachedInsights('audit_test_key'), null, 'Cache should be empty after clearInsightsCache()');
  console.log('PASS 2 (Insights Cache Invalidation): verified');

  // 3. /uploads route is protected and no longer uses public express.static
  const serverSrc = fs.readFileSync(path.resolve(__dirname, '..', 'server.js'), 'utf8');
  assert(!serverSrc.includes("app.use('/uploads', express.static"), 'Public static /uploads must be removed');
  assert(serverSrc.includes("app.get('/uploads/:filename', protect"), '/uploads/:filename must require protect');
  console.log('PASS 3 (Authenticated /uploads Route): verified');
}

runTests();
