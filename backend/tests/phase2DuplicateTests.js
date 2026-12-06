const assert = require('assert');
const { computeSimilarityScore } = require('../services/similarityService');
const { requireAdmin } = require('../middleware/adminMiddleware');
const ComplaintSupport = require('../models/ComplaintSupport');

function runTests() {
  const now = new Date().toISOString();

  const baseInput = {
    title: 'Large pothole on Main Road near metro gate',
    description: 'Deep pothole causing severe traffic jam near metro gate on Main Road',
    category: 'Roads',
    latitude: 28.6139,
    longitude: 77.209,
    address: 'Main Road, Sector 14',
  };

  // Test 1: Similar description, same category, nearby location -> Potential duplicate
  const nearbySameCat = {
    title: 'Deep pothole on Main Road near metro',
    description: 'Pothole causing traffic jam near metro gate on Main Road',
    category: 'Roads',
    status: 'Submitted',
    location: { latitude: 28.6142, longitude: 77.2093, address: 'Main Road, Sector 14' },
    createdAt: now,
  };
  const res1 = computeSimilarityScore(baseInput, nearbySameCat);
  assert(
    res1.similarityScore >= 0.42 && res1.matchLevel !== 'No significant match',
    `Test 1 failed: expected match, got ${res1.similarityScore} (${res1.matchLevel})`
  );
  console.log(`PASS Test 1 (Nearby + Same Category): score=${res1.similarityScore}, level=${res1.matchLevel}`);

  // Test 2: Different category -> Lower similarity score
  const diffCat = {
    ...nearbySameCat,
    category: 'Garbage',
  };
  const res2 = computeSimilarityScore(baseInput, diffCat);
  assert(
    res2.similarityScore < res1.similarityScore,
    `Test 2 failed: expected lower score for different category (${res2.similarityScore} vs ${res1.similarityScore})`
  );
  console.log(`PASS Test 2 (Different Category): score=${res2.similarityScore} < ${res1.similarityScore}`);

  // Test 3: Distant location (>10km away) -> Not High similarity
  const distantSameCat = {
    ...nearbySameCat,
    location: { latitude: 28.75, longitude: 77.35, address: 'Far Away Highway' },
  };
  const res3 = computeSimilarityScore(baseInput, distantSameCat);
  assert(
    res3.similarityScore < res1.similarityScore && res3.matchLevel !== 'High similarity',
    `Test 3 failed: distant complaint should not be High similarity (${res3.similarityScore})`
  );
  console.log(`PASS Test 3 (Distant Location): score=${res3.similarityScore}, level=${res3.matchLevel}`);

  // Test 4: ComplaintSupport unique compound index exists
  const indexes = ComplaintSupport.schema.indexes();
  const hasUniqueSupportIdx = indexes.some(
    ([fields, opts]) => fields.complaint === 1 && fields.userId === 1 && opts.unique === true
  );
  assert(hasUniqueSupportIdx, 'Test 4 failed: ComplaintSupport missing unique { complaint, userId } index');
  console.log('PASS Test 4 (ComplaintSupport Unique Index): verified');

  // Test 5: Citizen blocked from admin middleware (403)
  let statusCode = null;
  requireAdmin(
    { user: { role: 'citizen' } },
    { status: (code) => ({ json: () => { statusCode = code; } }) },
    () => { throw new Error('Should not call next() for citizen'); }
  );
  assert.strictEqual(statusCode, 403, 'Test 5 failed: citizen should get 403 on admin route');
  console.log('PASS Test 5 (Citizen Admin-Route Block): returned 403');
}

runTests();
