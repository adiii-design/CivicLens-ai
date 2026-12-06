const assert = require('assert');
const { detectHotspots } = require('../services/hotspotService');
const { requireAdmin } = require('../middleware/adminMiddleware');

function runTests() {
  const now = new Date();
  const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString();
  const tenDaysAgo = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000).toISOString();

  const sampleComplaints = [
    // Cluster A (3 complaints in same cell, 2 Roads, 1 Garbage, 2 recent vs 1 older -> increasing)
    {
      category: 'Roads',
      status: 'Submitted',
      location: { latitude: 28.6139, longitude: 77.209, address: 'Main Road Sector 14' },
      createdAt: twoDaysAgo,
    },
    {
      category: 'Roads',
      status: 'In Progress',
      location: { latitude: 28.6142, longitude: 77.2093, address: 'Main Road Sector 14' },
      createdAt: twoDaysAgo,
    },
    {
      category: 'Garbage',
      status: 'Resolved',
      location: { latitude: 28.6145, longitude: 77.2095, address: 'Main Road Sector 14' },
      createdAt: tenDaysAgo,
    },
    // Cluster B (1 complaint in distant cell)
    {
      category: 'Water Supply',
      status: 'Submitted',
      location: { latitude: 28.72, longitude: 77.31, address: 'North Ward 9' },
      createdAt: twoDaysAgo,
    },
    // Missing coordinates (should be excluded safely)
    {
      category: 'Drainage',
      status: 'Submitted',
      location: { latitude: null, longitude: null, address: 'Unmapped Lane' },
      createdAt: twoDaysAgo,
    },
  ];

  const result = detectHotspots(sampleComplaints);

  // Test 1 & 2: Two distinct hotspots + 1 unmapped excluded
  assert.strictEqual(result.summary.totalHotspots, 2, 'Expected 2 clustered hotspots');
  assert.strictEqual(result.summary.unmappedCount, 1, 'Expected 1 unmapped complaint excluded');
  console.log('PASS Test 1-3 (Clustering, Separation & Missing Coords): 2 hotspots, 1 unmapped');

  // Test 4: Top category & counts in Cluster A
  const clusterA = result.hotspots[0];
  assert.strictEqual(clusterA.totalComplaints, 3, 'Cluster A should have 3 complaints');
  assert.strictEqual(clusterA.topCategory, 'Roads', 'Cluster A top category should be Roads');
  assert.strictEqual(clusterA.resolvedCount, 1, 'Cluster A should have 1 resolved');
  assert.strictEqual(clusterA.unresolvedCount, 2, 'Cluster A should have 2 unresolved');
  assert.strictEqual(clusterA.isIncreasing, true, 'Cluster A should show increasing trend');
  console.log(`PASS Test 4-5 (Category, Status & Trend): ${clusterA.areaName} -> ${clusterA.level} (score=${clusterA.intensityScore})`);

  // Test 6: Heatmap points generated cleanly
  assert.strictEqual(result.heatmapPoints.length, 2, 'Expected 2 heatmap points');
  console.log('PASS Test 6 (Heatmap Points):', result.heatmapPoints);

  // Test 7: Admin authorization blocks citizen (403)
  let statusCode = null;
  requireAdmin(
    { user: { role: 'citizen' } },
    { status: (code) => ({ json: () => { statusCode = code; } }) },
    () => { throw new Error('Should not allow citizen'); }
  );
  assert.strictEqual(statusCode, 403, 'Expected 403 for non-admin');
  console.log('PASS Test 7 (Admin Authorization): blocked citizen with 403');
}

runTests();
