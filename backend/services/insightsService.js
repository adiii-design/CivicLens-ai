/**
 * CivicLens AI - Predictive Analytics, Emerging Issue Detection & Insights Service (Phase 6)
 *
 * Uses transparent time-series statistics (moving average for small samples, OLS linear
 * regression for >= 3 months) and baseline comparisons. All forecasts are explicitly
 * marked as estimates (`isEstimate: true`) and grounded in actual database records.
 */

const { CATEGORIES } = require('../models/Complaint');
const { detectHotspots } = require('./hotspotService');

const CACHE_TTL_MS = Math.max(5000, parseInt(process.env.INSIGHTS_CACHE_TTL_MS, 10) || 60000);
const insightsCache = new Map();

function getInsightsConfig() {
  return {
    recentDays: Math.max(1, parseInt(process.env.EMERGING_RECENT_DAYS, 10) || 14),
    minRecentCount: Math.max(2, parseInt(process.env.EMERGING_MIN_COUNT, 10) || 3),
    minGrowthRatio: Number(process.env.EMERGING_MIN_GROWTH) || 0.5, // +50%
    unresolvedAlertMin: Math.max(2, parseInt(process.env.UNRESOLVED_ALERT_MIN, 10) || 4),
  };
}

function getCachedInsights(cacheKey) {
  const entry = insightsCache.get(cacheKey);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
    insightsCache.delete(cacheKey);
    return null;
  }
  return entry.data;
}

function setCachedInsights(cacheKey, data) {
  if (insightsCache.size > 50) {
    const oldestKey = insightsCache.keys().next().value;
    insightsCache.delete(oldestKey);
  }
  insightsCache.set(cacheKey, { timestamp: Date.now(), data });
}

function clearInsightsCache() {
  insightsCache.clear();
}

function formatMonthKey(date) {
  const d = new Date(date);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function addMonths(monthKey, offset) {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + offset, 1));
  return formatMonthKey(d);
}

/**
 * Builds a continuous monthly series (filling missing months with 0).
 */
function buildMonthlySeries(complaints) {
  const counts = new Map();
  for (const c of complaints) {
    if (!c.createdAt || c.duplicateReviewStatus === 'confirmed_duplicate') continue;
    const d = new Date(c.createdAt);
    if (Number.isNaN(d.getTime())) continue;
    const key = formatMonthKey(d);
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  if (counts.size === 0) return [];

  const sortedKeys = Array.from(counts.keys()).sort();
  const series = [];
  let cursor = sortedKeys[0];
  const last = sortedKeys[sortedKeys.length - 1];

  while (cursor <= last && series.length < 36) {
    series.push({
      month: cursor,
      count: counts.get(cursor) || 0,
      isEstimate: false,
    });
    cursor = addMonths(cursor, 1);
  }

  return series;
}

/**
 * Forecasts future monthly volumes with prediction intervals.
 */
function forecastTimeSeries(monthlySeries, horizonMonths = 3) {
  if (!monthlySeries || monthlySeries.length === 0) {
    return {
      method: 'insufficient-data',
      lowDataWarning: true,
      note: 'Not enough historical records to generate a statistical forecast.',
      forecasts: [],
    };
  }

  const lastMonth = monthlySeries[monthlySeries.length - 1].month;
  const values = monthlySeries.map((m) => m.count);
  const n = values.length;

  // Small sample (< 3 months): weighted moving average
  if (n < 3) {
    const avg = values.reduce((a, b) => a + b, 0) / n;
    const est = Math.max(0, Math.round(avg));
    const margin = Math.max(1, Math.round(avg * 0.35));

    const forecasts = [];
    for (let i = 1; i <= horizonMonths; i++) {
      forecasts.push({
        month: addMonths(lastMonth, i),
        estimate: est,
        lowerBound: Math.max(0, est - margin),
        upperBound: est + margin,
        isEstimate: true,
      });
    }

    return {
      method: 'moving-average-small-sample',
      lowDataWarning: true,
      note: `Small historical sample (${n} month(s)); using moving-average estimate with wide uncertainty interval.`,
      forecasts,
    };
  }

  // >= 3 months: Ordinary Least Squares (OLS) linear trend
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
    sumXY += i * values[i];
    sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
  const intercept = (sumY - slope * sumX) / n;

  // Residual RMSE for uncertainty interval
  let sqErr = 0;
  for (let i = 0; i < n; i++) {
    const pred = intercept + slope * i;
    sqErr += Math.pow(values[i] - pred, 2);
  }
  const rmse = Math.sqrt(sqErr / n);
  const margin = Math.max(1, Math.round(rmse * 1.5));

  const forecasts = [];
  for (let i = 1; i <= horizonMonths; i++) {
    const raw = intercept + slope * (n - 1 + i);
    const est = Math.max(0, Math.round(raw));
    forecasts.push({
      month: addMonths(lastMonth, i),
      estimate: est,
      lowerBound: Math.max(0, est - margin),
      upperBound: est + margin,
      isEstimate: true,
    });
  }

  return {
    method: 'linear-trend-regression',
    lowDataWarning: n < 5,
    slope: Number(slope.toFixed(2)),
    note:
      n < 5
        ? `Estimated from ${n} months using linear trend regression; treat as an approximate projection.`
        : `Estimated from ${n} months using linear trend regression with ±1.5 RMSE interval.`,
    forecasts,
  };
}

function computeCategoryForecasts(complaints, config = getInsightsConfig()) {
  const nowMs = Date.now();
  const recentMs = config.recentDays * 24 * 60 * 60 * 1000;
  const priorMs = recentMs * 2;

  return CATEGORIES.map((cat) => {
    const catList = complaints.filter(
      (c) => c.category === cat && c.duplicateReviewStatus !== 'confirmed_duplicate'
    );
    const total = catList.length;
    const unresolved = catList.filter((c) => c.status !== 'Resolved').length;

    let recentCount = 0;
    let baselineCount = 0;
    let resHoursSum = 0;
    let resCount = 0;

    for (const c of catList) {
      if (c.createdAt) {
        const ageMs = nowMs - new Date(c.createdAt).getTime();
        if (ageMs <= recentMs) recentCount++;
        else if (ageMs <= priorMs) baselineCount++;
      }
      if (c.status === 'Resolved' && c.createdAt && c.updatedAt) {
        const hrs =
          (new Date(c.updatedAt).getTime() - new Date(c.createdAt).getTime()) /
          (1000 * 60 * 60);
        if (hrs >= 0) {
          resHoursSum += hrs;
          resCount++;
        }
      }
    }

    const monthly = buildMonthlySeries(catList);
    const fc = forecastTimeSeries(monthly, 1);
    const nextMonthEstimate = fc.forecasts[0] ? fc.forecasts[0].estimate : 0;

    let trend = 'stable';
    if (recentCount >= config.minRecentCount && recentCount > baselineCount * 1.25) {
      trend = 'increasing';
    } else if (baselineCount > 0 && recentCount < baselineCount * 0.75) {
      trend = 'decreasing';
    }

    return {
      category: cat,
      total,
      unresolved,
      recentCount,
      baselineCount,
      avgResolutionHours: resCount > 0 ? Number((resHoursSum / resCount).toFixed(1)) : null,
      nextMonthEstimate,
      trend,
      isEstimate: true,
    };
  });
}

function computeAreaTrends(complaints, config = getInsightsConfig()) {
  const nowMs = Date.now();
  const recentMs = config.recentDays * 24 * 60 * 60 * 1000;
  const priorMs = recentMs * 2;

  const areasMap = new Map();
  for (const c of complaints) {
    if (c.duplicateReviewStatus === 'confirmed_duplicate') continue;
    const addr =
      c.location && c.location.address ? String(c.location.address).trim() : 'Unspecified Area';
    if (!areasMap.has(addr)) {
      areasMap.set(addr, {
        area: addr,
        total: 0,
        unresolved: 0,
        recentCount: 0,
        baselineCount: 0,
        latSum: 0,
        lngSum: 0,
        coordCount: 0,
        items: [],
      });
    }
    const entry = areasMap.get(addr);
    entry.total++;
    if (c.status !== 'Resolved') entry.unresolved++;
    entry.items.push(c);

    if (
      c.location &&
      typeof c.location.latitude === 'number' &&
      typeof c.location.longitude === 'number'
    ) {
      entry.latSum += c.location.latitude;
      entry.lngSum += c.location.longitude;
      entry.coordCount++;
    }

    if (c.createdAt) {
      const ageMs = nowMs - new Date(c.createdAt).getTime();
      if (ageMs <= recentMs) entry.recentCount++;
      else if (ageMs <= priorMs) entry.baselineCount++;
    }
  }

  const results = [];
  for (const entry of areasMap.values()) {
    const monthly = buildMonthlySeries(entry.items);
    const fc = forecastTimeSeries(monthly, 1);
    const nextMonthEstimate = fc.forecasts[0] ? fc.forecasts[0].estimate : 0;

    let trend = 'stable';
    if (entry.recentCount >= config.minRecentCount && entry.recentCount > entry.baselineCount * 1.25) {
      trend = 'increasing';
    } else if (entry.baselineCount > 0 && entry.recentCount < entry.baselineCount * 0.75) {
      trend = 'decreasing';
    }

    results.push({
      area: entry.area,
      total: entry.total,
      unresolved: entry.unresolved,
      recentCount: entry.recentCount,
      baselineCount: entry.baselineCount,
      nextMonthEstimate,
      trend,
      centerLat: entry.coordCount > 0 ? Number((entry.latSum / entry.coordCount).toFixed(5)) : null,
      centerLng: entry.coordCount > 0 ? Number((entry.lngSum / entry.coordCount).toFixed(5)) : null,
      isEstimate: true,
    });
  }

  results.sort((a, b) => b.total - a.total);
  return results.slice(0, 12);
}

/**
 * Detects emerging civic issues while filtering out small random fluctuations.
 */
function detectEmergingIssues(categoryForecasts, areaTrends, config = getInsightsConfig()) {
  const alerts = [];

  for (const cat of categoryForecasts) {
    if (cat.recentCount >= config.minRecentCount) {
      const growth =
        cat.baselineCount > 0
          ? (cat.recentCount - cat.baselineCount) / cat.baselineCount
          : 1.0;

      if (growth >= config.minGrowthRatio) {
        alerts.push({
          type: 'category_spike',
          target: cat.category,
          recentCount: cat.recentCount,
          baselineCount: cat.baselineCount,
          unresolvedCount: cat.unresolved,
          changePercent: Math.round(growth * 100),
          severity: cat.recentCount >= config.minRecentCount * 2 ? 'High' : 'Moderate',
          explanation: `"${cat.category}" received ${cat.recentCount} report(s) in the last ${config.recentDays} days vs ${cat.baselineCount} in the prior baseline.`,
        });
      }
    }

    if (cat.unresolved >= config.unresolvedAlertMin) {
      alerts.push({
        type: 'unresolved_backlog',
        target: cat.category,
        recentCount: cat.recentCount,
        baselineCount: cat.baselineCount,
        unresolvedCount: cat.unresolved,
        changePercent: null,
        severity: cat.unresolved >= config.unresolvedAlertMin * 2 ? 'High' : 'Moderate',
        explanation: `"${cat.category}" has ${cat.unresolved} unresolved complaint(s) awaiting completion.`,
      });
    }
  }

  for (const area of areaTrends) {
    if (area.recentCount >= config.minRecentCount) {
      const growth =
        area.baselineCount > 0
          ? (area.recentCount - area.baselineCount) / area.baselineCount
          : 1.0;

      if (growth >= config.minGrowthRatio) {
        alerts.push({
          type: 'area_spike',
          target: area.area,
          recentCount: area.recentCount,
          baselineCount: area.baselineCount,
          unresolvedCount: area.unresolved,
          changePercent: Math.round(growth * 100),
          severity: area.recentCount >= config.minRecentCount * 2 ? 'High' : 'Moderate',
          explanation: `Area "${area.area}" shows increased activity (${area.recentCount} recent vs ${area.baselineCount} baseline).`,
        });
      }
    }
  }

  return alerts.slice(0, 10);
}

/**
 * Generates grounded civic insights and actionable recommendations strictly from computed data.
 */
function generateInsightsAndRecommendations({
  complaints,
  categoryForecasts,
  areaTrends,
  emergingAlerts,
  hotspotSummary,
}) {
  const uniqueComplaints = complaints.filter(
    (c) => c.duplicateReviewStatus !== 'confirmed_duplicate'
  );
  const total = uniqueComplaints.length;
  const insights = [];
  const recommendations = [];

  if (total === 0) {
    return {
      insights: [
        {
          title: 'No Historical Data Yet',
          detail: 'Submit complaints to generate grounded historical insights and trend forecasts.',
          metric: '0 records',
        },
      ],
      recommendations: [],
    };
  }

  // 1. Top category insight
  const sortedCats = [...categoryForecasts].sort((a, b) => b.total - a.total);
  const topCat = sortedCats[0];
  if (topCat && topCat.total > 0) {
    const sharePct = Math.round((topCat.total / total) * 100);
    insights.push({
      title: `Primary Civic Issue: ${topCat.category}`,
      detail: `${topCat.category} accounts for ${topCat.total} of ${total} unique reports (${sharePct}%), with ${topCat.unresolved} currently unresolved.`,
      metric: `${sharePct}% share`,
    });
  }

  // 2. Slowest resolution category insight
  const resolvedCats = categoryForecasts
    .filter((c) => c.avgResolutionHours !== null)
    .sort((a, b) => b.avgResolutionHours - a.avgResolutionHours);
  if (resolvedCats.length > 0) {
    const slowest = resolvedCats[0];
    insights.push({
      title: `Slowest Resolution: ${slowest.category}`,
      detail: `Resolved ${slowest.category} complaints averaged ${slowest.avgResolutionHours} hours from submission to resolution.`,
      metric: `${slowest.avgResolutionHours} hrs avg`,
    });

    if (slowest.unresolved > 0) {
      recommendations.push({
        target: slowest.category,
        reason: `Longest average resolution time (${slowest.avgResolutionHours} hrs) with ${slowest.unresolved} open ticket(s).`,
        supportingData: `${slowest.unresolved} unresolved / ${slowest.total} total`,
        suggestedAction: `Review field crew allocation and SLA bottlenecks for ${slowest.category}.`,
        certaintyNote: 'Based on observed resolution timestamps in MongoDB.',
      });
    }
  }

  // 3. Hotspot & recurring area insight
  if (hotspotSummary && hotspotSummary.totalHotspots > 0) {
    insights.push({
      title: 'Geographic Hotspot Concentration',
      detail: `${hotspotSummary.totalHotspots} hotspot zone(s) detected, including ${hotspotSummary.criticalCount} critical and ${hotspotSummary.increasingCount} with rising 7-day activity.`,
      metric: `${hotspotSummary.totalHotspots} hotspots`,
    });
  }

  // 4. Recommendations from emerging alerts
  for (const alert of emergingAlerts.slice(0, 4)) {
    recommendations.push({
      target: alert.target,
      reason: alert.explanation,
      supportingData: `${alert.recentCount} recent / ${alert.unresolvedCount} unresolved`,
      suggestedAction:
        alert.type === 'area_spike'
          ? `Schedule an on-site inspection in ${alert.target} to verify recurring complaints.`
          : `Prioritize triage for open ${alert.target} complaints to prevent backlog growth.`,
      certaintyNote: 'Advisory recommendation only — requires administrator verification.',
    });
  }

  return { insights, recommendations };
}

/**
 * Full Phase 6 orchestration function (pure over passed complaints array).
 */
function generateCivicInsights(complaints) {
  const monthlySeries = buildMonthlySeries(complaints);
  const overallForecast = forecastTimeSeries(monthlySeries, 3);
  const categoryForecasts = computeCategoryForecasts(complaints);
  const areaTrends = computeAreaTrends(complaints);
  const emergingAlerts = detectEmergingIssues(categoryForecasts, areaTrends);
  const hotspotData = detectHotspots(complaints);

  const { insights, recommendations } = generateInsightsAndRecommendations({
    complaints,
    categoryForecasts,
    areaTrends,
    emergingAlerts,
    hotspotSummary: hotspotData.summary,
  });

  return {
    generatedAt: new Date().toISOString(),
    monthlySeries,
    overallForecast,
    categoryForecasts,
    areaTrends,
    emergingAlerts,
    insights,
    recommendations,
    increasingAreasForMap: areaTrends.filter(
      (a) => a.trend === 'increasing' && a.centerLat !== null && a.centerLng !== null
    ),
  };
}

module.exports = {
  getInsightsConfig,
  getCachedInsights,
  setCachedInsights,
  clearInsightsCache,
  buildMonthlySeries,
  forecastTimeSeries,
  computeCategoryForecasts,
  computeAreaTrends,
  detectEmergingIssues,
  generateCivicInsights,
};
