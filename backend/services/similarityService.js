const { Complaint } = require('../models/Complaint');

const DEFAULT_WINDOW_DAYS = 14;
const DEFAULT_MAX_DISTANCE_METERS = 1500;

const DEFAULT_WEIGHTS = {
  text: 0.4,
  geo: 0.3,
  category: 0.2,
  time: 0.1,
};

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'near', 'from', 'that', 'this', 'have', 'been',
  'very', 'there', 'here', 'issue', 'problem', 'please', 'around', 'some',
]);

function getSimilarityConfig() {
  return {
    windowDays: Math.max(
      1,
      parseInt(process.env.SIMILARITY_WINDOW_DAYS, 10) || DEFAULT_WINDOW_DAYS
    ),
    maxDistanceMeters: Math.max(
      100,
      parseInt(process.env.SIMILARITY_MAX_DISTANCE_METERS, 10) || DEFAULT_MAX_DISTANCE_METERS
    ),
    weights: {
      text: Number(process.env.SIMILARITY_WEIGHT_TEXT) || DEFAULT_WEIGHTS.text,
      geo: Number(process.env.SIMILARITY_WEIGHT_GEO) || DEFAULT_WEIGHTS.geo,
      category: Number(process.env.SIMILARITY_WEIGHT_CATEGORY) || DEFAULT_WEIGHTS.category,
      time: Number(process.env.SIMILARITY_WEIGHT_TIME) || DEFAULT_WEIGHTS.time,
    },
  };
}

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length >= 3 && !STOP_WORDS.has(word));
}

function computeTextSimilarity(textA, textB) {
  const tokensA = tokenize(textA);
  const tokensB = tokenize(textB);
  if (!tokensA.length || !tokensB.length) return 0;

  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection++;
  }
  const union = new Set([...setA, ...setB]).size;
  return union > 0 ? intersection / union : 0;
}

function haversineMeters(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Pure weighted multi-factor similarity scoring function (testable without DB).
 */
function computeSimilarityScore(input, candidate, config = getSimilarityConfig()) {
  const reasons = [];

  // A. Text Similarity (40%)
  const inputText = `${input.title || ''} ${input.description || ''}`;
  const candText = `${candidate.title || ''} ${candidate.description || ''}`;
  const textScore = computeTextSimilarity(inputText, candText);
  if (textScore >= 0.25) {
    reasons.push(`Text similarity (${Math.round(textScore * 100)}%)`);
  }

  // B. Geographic Proximity (30%)
  let geoScore = 0;
  const hasInputCoords =
    typeof input.latitude === 'number' &&
    typeof input.longitude === 'number' &&
    !Number.isNaN(input.latitude) &&
    !Number.isNaN(input.longitude);
  const candLat = candidate.location ? candidate.location.latitude : null;
  const candLng = candidate.location ? candidate.location.longitude : null;
  const hasCandCoords =
    typeof candLat === 'number' &&
    typeof candLng === 'number' &&
    !Number.isNaN(candLat) &&
    !Number.isNaN(candLng);

  let distanceMeters = null;
  if (hasInputCoords && hasCandCoords) {
    distanceMeters = Math.round(
      haversineMeters(input.latitude, input.longitude, candLat, candLng)
    );
    if (distanceMeters <= 100) geoScore = 1.0;
    else if (distanceMeters <= 500) geoScore = 0.75;
    else if (distanceMeters <= config.maxDistanceMeters) geoScore = 0.45;
    else if (distanceMeters <= 5000) geoScore = 0.15;
    else geoScore = 0;

    if (geoScore >= 0.45) {
      reasons.push(`Within ${distanceMeters}m`);
    }
  } else {
    const addrSim = computeTextSimilarity(
      input.address || '',
      candidate.location ? candidate.location.address : ''
    );
    geoScore = Math.min(0.7, addrSim);
    if (addrSim >= 0.3) {
      reasons.push('Matching location address');
    }
  }

  // C. Category Matching (20%)
  const categoryScore =
    input.category && candidate.category && input.category === candidate.category
      ? 1.0
      : 0.0;
  if (categoryScore === 1.0) {
    reasons.push(`Same category (${candidate.category})`);
  }

  // D. Time Relevance (10%) - unresolved older complaints still retain baseline relevance
  let timeScore = 0.4;
  if (candidate.createdAt) {
    const ageDays =
      (Date.now() - new Date(candidate.createdAt).getTime()) / (1000 * 60 * 60 * 24);
    if (ageDays <= config.windowDays) {
      timeScore = Math.max(0.4, 1.0 - (ageDays / config.windowDays) * 0.5);
    } else if (candidate.status !== 'Resolved') {
      timeScore = 0.4;
    } else {
      timeScore = 0.1;
    }
  }

  const w = config.weights;
  const totalScore = Number(
    (
      textScore * w.text +
      geoScore * w.geo +
      categoryScore * w.category +
      timeScore * w.time
    ).toFixed(2)
  );

  let matchLevel = 'No significant match';
  if (totalScore >= 0.68) matchLevel = 'High similarity';
  else if (totalScore >= 0.42) matchLevel = 'Possible similarity';

  return {
    similarityScore: totalScore,
    matchLevel,
    distanceMeters,
    reasons,
    matchReason: reasons.join(' • ') || 'Low overall match',
  };
}

/**
 * Queries unresolved complaints and scores them using the weighted similarity engine.
 * Advisory only; never automatically merges or rejects a new report.
 */
async function findSimilarComplaints(input) {
  if (!input || (!input.category && !input.description)) return [];

  const config = getSimilarityConfig();
  const candidates = await Complaint.find({
    status: { $ne: 'Resolved' },
    duplicateReviewStatus: { $ne: 'confirmed_duplicate' },
  })
    .select('_id complaintId title description category location status supportCount createdAt')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  const matches = [];
  for (const cand of candidates) {
    const scored = computeSimilarityScore(input, cand, config);
    if (scored.matchLevel !== 'No significant match') {
      matches.push({
        _id: cand._id,
        complaintId: cand.complaintId,
        title: cand.title,
        description: cand.description,
        category: cand.category,
        status: cand.status,
        supportCount: cand.supportCount || 0,
        address: cand.location ? cand.location.address : '',
        location: cand.location || null,
        createdAt: cand.createdAt,
        similarityScore: scored.similarityScore,
        matchLevel: scored.matchLevel,
        distanceMeters: scored.distanceMeters,
        reasons: scored.reasons,
        matchReason: scored.matchReason,
      });
    }
  }

  matches.sort((a, b) => b.similarityScore - a.similarityScore);
  return matches.slice(0, 5);
}

module.exports = {
  getSimilarityConfig,
  computeTextSimilarity,
  computeSimilarityScore,
  findSimilarComplaints,
};
