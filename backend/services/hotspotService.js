/**
 * CivicLens AI - Civic Hotspot Detection & Spatial Clustering Service (Phase 3)
 *
 * Groups complaints with valid coordinates into spatial grid cells, computes
 * category frequencies, unresolved ratios, and recent-vs-previous activity trends.
 *
 * Intensity formula (transparent heuristic, not a predictive model):
 *   score = totalComplaints
 *         + (unresolvedCount * 0.75)
 *         + (isIncreasing ? 1.5 : 0)
 *         + (repeatedSameCategory ? 1.0 : 0)
 */

function getHotspotConfig() {
  return {
    gridSizeDeg: Math.max(
      0.001,
      Number(process.env.HOTSPOT_GRID_SIZE_DEG) || 0.008 // ~880m grid cell
    ),
    recentDays: Math.max(1, parseInt(process.env.HOTSPOT_RECENT_DAYS, 10) || 7),
    thresholds: {
      moderate: Number(process.env.HOTSPOT_MODERATE_MIN) || 3,
      high: Number(process.env.HOTSPOT_HIGH_MIN) || 6,
      critical: Number(process.env.HOTSPOT_CRITICAL_MIN) || 10,
    },
  };
}

function isValidCoord(lat, lng) {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    !Number.isNaN(lat) &&
    !Number.isNaN(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function getCellKey(lat, lng, gridSizeDeg) {
  const latIdx = Math.floor(lat / gridSizeDeg);
  const lngIdx = Math.floor(lng / gridSizeDeg);
  return `${latIdx}_${lngIdx}`;
}

function classifyHotspotLevel(score, thresholds) {
  if (score >= thresholds.critical) return 'Critical activity';
  if (score >= thresholds.high) return 'High activity';
  if (score >= thresholds.moderate) return 'Moderate activity';
  return 'Low activity';
}

/**
 * Pure clustering & intensity calculation function (testable without MongoDB).
 */
function detectHotspots(complaints, config = getHotspotConfig()) {
  const clusters = new Map();
  let unmappedCount = 0;

  const nowMs = Date.now();
  const recentMs = config.recentDays * 24 * 60 * 60 * 1000;
  const previousWindowMs = recentMs * 2;

  for (const c of complaints) {
    const lat = c.location ? c.location.latitude : null;
    const lng = c.location ? c.location.longitude : null;

    if (!isValidCoord(lat, lng)) {
      unmappedCount++;
      continue;
    }

    const key = getCellKey(lat, lng, config.gridSizeDeg);
    if (!clusters.has(key)) {
      clusters.set(key, {
        hotspotId: key,
        latSum: 0,
        lngSum: 0,
        totalComplaints: 0,
        pendingCount: 0,
        inProgressCount: 0,
        resolvedCount: 0,
        unresolvedCount: 0,
        recentCount: 0,
        previousCount: 0,
        categoryCounts: {},
        addressCounts: {},
        latestAt: null,
      });
    }

    const cell = clusters.get(key);
    cell.latSum += lat;
    cell.lngSum += lng;
    cell.totalComplaints += 1;

    if (c.status === 'Resolved') {
      cell.resolvedCount += 1;
    } else {
      cell.unresolvedCount += 1;
      if (c.status === 'Submitted' || c.status === 'Under Review') {
        cell.pendingCount += 1;
      } else {
        cell.inProgressCount += 1;
      }
    }

    const cat = c.category || 'Other';
    cell.categoryCounts[cat] = (cell.categoryCounts[cat] || 0) + 1;

    const addr =
      c.location && c.location.address ? String(c.location.address).trim() : '';
    if (addr) {
      cell.addressCounts[addr] = (cell.addressCounts[addr] || 0) + 1;
    }

    if (c.createdAt) {
      const createdMs = new Date(c.createdAt).getTime();
      const ageMs = nowMs - createdMs;
      if (ageMs <= recentMs) cell.recentCount += 1;
      else if (ageMs <= previousWindowMs) cell.previousCount += 1;

      if (!cell.latestAt || createdMs > new Date(cell.latestAt).getTime()) {
        cell.latestAt = c.createdAt;
      }
    }
  }

  const hotspots = [];
  const summary = {
    totalHotspots: 0,
    lowCount: 0,
    moderateCount: 0,
    highCount: 0,
    criticalCount: 0,
    increasingCount: 0,
    unmappedCount,
  };

  for (const cell of clusters.values()) {
    const centerLat = Number((cell.latSum / cell.totalComplaints).toFixed(5));
    const centerLng = Number((cell.lngSum / cell.totalComplaints).toFixed(5));

    const sortedCats = Object.entries(cell.categoryCounts).sort((a, b) => b[1] - a[1]);
    const topCategory = sortedCats.length ? sortedCats[0][0] : 'Other';
    const topCategoryCount = sortedCats.length ? sortedCats[0][1] : 0;

    const sortedAddrs = Object.entries(cell.addressCounts).sort((a, b) => b[1] - a[1]);
    const areaName = sortedAddrs.length
      ? sortedAddrs[0][0]
      : `Zone (${centerLat.toFixed(3)}, ${centerLng.toFixed(3)})`;

    const isIncreasing = cell.recentCount > cell.previousCount;
    const repeatedSameCategory = topCategoryCount >= 2;

    const intensityScore = Number(
      (
        cell.totalComplaints +
        cell.unresolvedCount * 0.75 +
        (isIncreasing ? 1.5 : 0) +
        (repeatedSameCategory ? 1.0 : 0)
      ).toFixed(2)
    );

    const level = classifyHotspotLevel(intensityScore, config.thresholds);

    summary.totalHotspots += 1;
    if (level === 'Critical activity') summary.criticalCount += 1;
    else if (level === 'High activity') summary.highCount += 1;
    else if (level === 'Moderate activity') summary.moderateCount += 1;
    else summary.lowCount += 1;
    if (isIncreasing) summary.increasingCount += 1;

    hotspots.push({
      hotspotId: cell.hotspotId,
      areaName,
      centerLat,
      centerLng,
      totalComplaints: cell.totalComplaints,
      pendingCount: cell.pendingCount,
      inProgressCount: cell.inProgressCount,
      resolvedCount: cell.resolvedCount,
      unresolvedCount: cell.unresolvedCount,
      topCategory,
      topCategoryCount,
      categoryCounts: cell.categoryCounts,
      recentCount: cell.recentCount,
      previousCount: cell.previousCount,
      isIncreasing,
      repeatedSameCategory,
      intensityScore,
      level,
      latestAt: cell.latestAt,
    });
  }

  hotspots.sort((a, b) => b.intensityScore - a.intensityScore);

  const maxScore = hotspots.length ? hotspots[0].intensityScore : 1;
  const heatmapPoints = hotspots.map((h) => [
    h.centerLat,
    h.centerLng,
    Number(Math.min(1, Math.max(0.25, h.intensityScore / maxScore)).toFixed(2)),
  ]);

  const areaDistribution = hotspots.slice(0, 8).map((h) => ({
    areaName: h.areaName,
    count: h.totalComplaints,
    level: h.level,
  }));

  return {
    hotspots,
    heatmapPoints,
    summary,
    areaDistribution,
  };
}

module.exports = {
  getHotspotConfig,
  isValidCoord,
  getCellKey,
  classifyHotspotLevel,
  detectHotspots,
};
