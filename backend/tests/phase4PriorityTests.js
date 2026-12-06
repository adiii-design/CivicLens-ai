const assert = require('assert');
const { suggestPriority } = require('../services/priorityService');
const { requireAdmin } = require('../middleware/adminMiddleware');

function runTests() {
  // 1. Critical public-safety-related complaint
  const criticalRes = suggestPriority({
    category: 'Electricity and Streetlights',
    description: 'Live wire sparking near school entrance after storm, high risk of electrocution',
    address: 'School Road, Ward 4',
    similarCount: 2,
    supportCount: 5,
    hotspotLevel: 'High activity',
  });
  assert.strictEqual(criticalRes.suggestedPriority, 'Critical', 'Expected Critical priority');
  console.log(`PASS 1 (Critical Safety): ${criticalRes.suggestedPriority} (score=${criticalRes.score})`);

  // 2. High-impact civic complaint
  const highRes = suggestPriority({
    category: 'Water Supply',
    description: 'Mainline water pipe burst causing flooding on the road intersection',
    address: 'MG Road, Sector 14',
    similarCount: 1,
  });
  assert.strictEqual(highRes.suggestedPriority, 'High', 'Expected High priority');
  console.log(`PASS 2 (High Impact): ${highRes.suggestedPriority} (score=${highRes.score})`);

  // 3. Regular medium-priority complaint
  const medRes = suggestPriority({
    category: 'Garbage',
    description: 'Community garbage bin is overflowing near the market entrance',
    address: 'East Market, Block B',
  });
  assert.strictEqual(medRes.suggestedPriority, 'Medium', 'Expected Medium priority');
  console.log(`PASS 3 (Medium Regular): ${medRes.suggestedPriority} (score=${medRes.score})`);

  // 4. Minor low-priority complaint
  const lowRes = suggestPriority({
    category: 'Other',
    description: 'Minor faded paint on park bench signage near walking trail',
    address: 'Green Park',
  });
  assert.strictEqual(lowRes.suggestedPriority, 'Low', 'Expected Low priority');
  console.log(`PASS 4 (Low Minor): ${lowRes.suggestedPriority} (score=${lowRes.score})`);

  // 5. Incomplete / short description -> Low certainty + manual review
  const incompleteRes = suggestPriority({
    category: 'Roads',
    description: 'Broken road',
    address: '',
  });
  assert.strictEqual(incompleteRes.confidenceLevel, 'Low', 'Expected Low certainty');
  assert.strictEqual(incompleteRes.needsManualReview, true, 'Expected manual review flag');
  console.log(`PASS 5 (Incomplete / Low Certainty): certainty=${incompleteRes.confidenceLevel}, manualReview=${incompleteRes.needsManualReview}`);

  // 6. Hotspot alone does not force Critical
  const hotspotOnlyRes = suggestPriority({
    category: 'Other',
    description: 'Minor faded signage along the footpath near park',
    address: 'Sector 14',
    hotspotLevel: 'Critical activity',
  });
  assert.notStrictEqual(hotspotOnlyRes.suggestedPriority, 'Critical', 'Hotspot alone should not force Critical');
  console.log(`PASS 6 (Hotspot Non-Auto-Critical): ${hotspotOnlyRes.suggestedPriority}`);

  // 7. Citizen blocked from admin priority override (403)
  let statusCode = null;
  requireAdmin(
    { user: { role: 'citizen' } },
    { status: (code) => ({ json: () => { statusCode = code; } }) },
    () => { throw new Error('Should not allow citizen'); }
  );
  assert.strictEqual(statusCode, 403, 'Expected 403 for citizen priority override attempt');
  console.log('PASS 7 (Citizen Priority Override Block): returned 403');
}

runTests();
