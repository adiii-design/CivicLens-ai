const assert = require('assert');
const {
  buildMonthlySeries,
  forecastTimeSeries,
  generateCivicInsights,
} = require('../services/insightsService');
const { requireAdmin } = require('../middleware/adminMiddleware');

function runTests() {
  // 1. Missing historical data handled safely
  const emptyForecast = forecastTimeSeries([]);
  assert.strictEqual(emptyForecast.method, 'insufficient-data');
  assert.strictEqual(emptyForecast.forecasts.length, 0);
  console.log('PASS 1 (Missing Historical Data): handled safely');

  // 2. Small dataset (< 3 months) uses moving average with isEstimate: true
  const smallSeries = [
    { month: '2026-11', count: 4, isEstimate: false },
    { month: '2026-12', count: 6, isEstimate: false },
  ];
  const smallFc = forecastTimeSeries(smallSeries, 3);
  assert.strictEqual(smallFc.method, 'moving-average-small-sample');
  assert.strictEqual(smallFc.lowDataWarning, true);
  assert.strictEqual(smallFc.forecasts.length, 3);
  assert(smallFc.forecasts.every((f) => f.isEstimate === true));
  console.log('PASS 2 (Small Dataset Moving Average):', smallFc.forecasts.map((f) => `${f.month}:${f.estimate}`).join(', '));

  // 3. Multi-month (>= 4 months) linear trend regression + gap filling
  const multiMonthComplaints = [
    { category: 'Roads', status: 'Resolved', location: { address: 'MG Road', latitude: 28.61, longitude: 77.21 }, createdAt: '2026-08-10T10:00:00Z', updatedAt: '2026-08-11T10:00:00Z' },
    { category: 'Roads', status: 'Resolved', location: { address: 'MG Road', latitude: 28.61, longitude: 77.21 }, createdAt: '2026-09-10T10:00:00Z', updatedAt: '2026-09-12T10:00:00Z' },
    { category: 'Roads', status: 'Submitted', location: { address: 'MG Road', latitude: 28.61, longitude: 77.21 }, createdAt: '2026-11-10T10:00:00Z' },
    { category: 'Roads', status: 'Submitted', location: { address: 'MG Road', latitude: 28.61, longitude: 77.21 }, createdAt: '2026-11-12T10:00:00Z' },
  ];
  const series = buildMonthlySeries(multiMonthComplaints);
  // 2026-08, 2026-09, 2026-10 (gap filled with 0), 2026-11
  assert.strictEqual(series.length, 4, 'Expected 4 months including gap-filled 2026-10');
  assert.strictEqual(series[2].count, 0, 'Missing month 2026-10 should be 0');
  const regFc = forecastTimeSeries(series, 2);
  assert.strictEqual(regFc.method, 'linear-trend-regression');
  assert.strictEqual(regFc.forecasts.length, 2);
  console.log('PASS 3 (Gap Filling & Linear Regression):', regFc.forecasts.map((f) => `${f.month}:${f.estimate}[${f.lowerBound}-${f.upperBound}]`).join(', '));

  // 4. Emerging issue detection ignores single random fluctuation, flags >=3 recent spike
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const synthetic = [
    // 3 recent Drainage reports in Sector 9 (spike!)
    { category: 'Drainage', status: 'Submitted', location: { address: 'Sector 9', latitude: 28.62, longitude: 77.22 }, createdAt: new Date(now - 2 * day).toISOString() },
    { category: 'Drainage', status: 'Submitted', location: { address: 'Sector 9', latitude: 28.62, longitude: 77.22 }, createdAt: new Date(now - 3 * day).toISOString() },
    { category: 'Drainage', status: 'Submitted', location: { address: 'Sector 9', latitude: 28.62, longitude: 77.22 }, createdAt: new Date(now - 4 * day).toISOString() },
    // 1 single Garbage report (random fluctuation - should NOT trigger spike alert)
    { category: 'Garbage', status: 'Submitted', location: { address: 'Park Lane', latitude: 28.65, longitude: 77.25 }, createdAt: new Date(now - 1 * day).toISOString() },
  ];

  const insights = generateCivicInsights(synthetic);
  const drainageAlert = insights.emergingAlerts.find((a) => a.target === 'Drainage' && a.type === 'category_spike');
  const garbageAlert = insights.emergingAlerts.find((a) => a.target === 'Garbage' && a.type === 'category_spike');
  assert(Boolean(drainageAlert), 'Expected Drainage spike alert');
  assert(!garbageAlert, 'Single Garbage report should not trigger spike alert');
  assert(insights.insights[0].detail.includes('Drainage'), 'Grounded top insight should cite Drainage');
  console.log('PASS 4 (Emerging Detection & Grounded Insights): Drainage alerted, single Garbage ignored');

  // 5. Admin authorization enforced
  let statusCode = null;
  requireAdmin(
    { user: { role: 'citizen' } },
    { status: (code) => ({ json: () => { statusCode = code; } }) },
    () => { throw new Error('Citizen should not pass admin middleware'); }
  );
  assert.strictEqual(statusCode, 403);
  console.log('PASS 5 (Admin Authorization): blocked citizen with 403');
}

runTests();
