/**
 * CivicLens AI - Intelligent Priority Prediction & Recommendation Service (Phase 4)
 *
 * Evaluates category, description safety/impact cues, similar reports, citizen support,
 * hotspot association, and unresolved age. Returns one of: Low, Medium, High, Critical,
 * along with transparent factors and a justified certainty indicator.
 *
 * Never claims to make authoritative emergency or safety decisions.
 */

const CRITICAL_SAFETY_KEYWORDS = [
  'live wire',
  'electrocution',
  'sparking',
  'gas leak',
  'collapse',
  'sinkhole',
  'open manhole',
  'fire',
  'hospital',
  'school',
  'major accident',
  'flooded road',
];

const HIGH_URGENCY_KEYWORDS = [
  'flooding',
  'burst',
  'accident',
  'injury',
  'electric',
  'blocked',
  'highway',
  'deep',
  'sewage',
  'overflow',
  'unsafe',
];

const MEDIUM_URGENCY_KEYWORDS = [
  'overflowing',
  'flickering',
  'dark',
  'crack',
  'leaking',
  'smell',
  'traffic',
  'busy',
  'broken',
  'damaged',
];

function getPriorityConfig() {
  return {
    thresholds: {
      critical: Number(process.env.PRIORITY_CRITICAL_MIN) || 5.0,
      high: Number(process.env.PRIORITY_HIGH_MIN) || 3.25,
      medium: Number(process.env.PRIORITY_MEDIUM_MIN) || 1.75,
    },
  };
}

function suggestPriority({
  category = '',
  aiCategory = null,
  description = '',
  address = '',
  similarCount = 0,
  supportCount = 0,
  hotspotLevel = null,
  unresolvedAgeDays = 0,
}) {
  const cleanDesc = String(description || '').trim();
  const text = cleanDesc.toLowerCase();
  const factors = [];
  let score = 0.75; // Baseline

  // 1. Category impact
  if (
    category === 'Water Supply' ||
    category === 'Drainage' ||
    category === 'Roads' ||
    category === 'Electricity and Streetlights'
  ) {
    score += 1.0;
    factors.push(`Category "${category}" has direct public infrastructure impact.`);
  } else if (category === 'Garbage' || category === 'Public Infrastructure') {
    score += 0.6;
    factors.push(`Category "${category}" requires scheduled municipal resolution.`);
  } else if (category) {
    score += 0.4;
    factors.push(`Category "${category}" recorded.`);
  }

  if (aiCategory && category && aiCategory === category) {
    factors.push(`AI analysis corroborated category "${category}".`);
  }

  // 2. Public safety & urgency cues in description
  const matchedCritical = CRITICAL_SAFETY_KEYWORDS.filter((kw) => text.includes(kw));
  const matchedHigh = HIGH_URGENCY_KEYWORDS.filter((kw) => text.includes(kw));
  const matchedMedium = MEDIUM_URGENCY_KEYWORDS.filter((kw) => text.includes(kw));

  if (matchedCritical.length > 0) {
    score += 2.75;
    factors.push(`Public safety hazard terms detected (${matchedCritical.slice(0, 3).join(', ')}).`);
  } else if (matchedHigh.length > 0) {
    score += 1.65;
    factors.push(`High-impact disruption terms detected (${matchedHigh.slice(0, 3).join(', ')}).`);
  } else if (matchedMedium.length > 0) {
    score += 0.85;
    factors.push(`Moderate disruption terms detected (${matchedMedium.slice(0, 3).join(', ')}).`);
  }

  // 3. Similar reports & citizen support
  if (similarCount >= 3) {
    score += 1.1;
    factors.push(`${similarCount} similar reports exist in this area.`);
  } else if (similarCount >= 1) {
    score += 0.55;
    factors.push(`${similarCount} similar report(s) exist in this area.`);
  }

  if (supportCount >= 5) {
    score += 0.75;
    factors.push(`Supported by ${supportCount} citizens.`);
  } else if (supportCount >= 2) {
    score += 0.35;
    factors.push(`Supported by ${supportCount} citizens.`);
  }

  // 4. Hotspot association (contributes weight, never auto-forces Critical alone)
  if (hotspotLevel === 'Critical activity') {
    score += 1.0;
    factors.push('Located within a Critical-activity civic hotspot.');
  } else if (hotspotLevel === 'High activity') {
    score += 0.55;
    factors.push('Located within a High-activity civic hotspot.');
  }

  // 5. Duration of unresolved complaint
  if (unresolvedAgeDays >= 14) {
    score += 1.0;
    factors.push(`Unresolved for ${Math.round(unresolvedAgeDays)} days.`);
  } else if (unresolvedAgeDays >= 7) {
    score += 0.5;
    factors.push(`Unresolved for ${Math.round(unresolvedAgeDays)} days.`);
  }

  const { thresholds } = getPriorityConfig();
  let suggestedPriority = 'Low';
  if (score >= thresholds.critical) {
    suggestedPriority = 'Critical';
  } else if (score >= thresholds.high) {
    suggestedPriority = 'High';
  } else if (score >= thresholds.medium) {
    suggestedPriority = 'Medium';
  }

  // Justified certainty indicator based on completeness of available information
  let confidenceLevel = 'Medium';
  let needsManualReview = false;
  if (cleanDesc.length < 25 || !category || (!address && similarCount === 0)) {
    confidenceLevel = 'Low';
    needsManualReview = true;
    factors.push('Limited description/location details; manual review recommended.');
  } else if (
    cleanDesc.length >= 40 &&
    Boolean(address) &&
    (matchedCritical.length > 0 || matchedHigh.length > 0 || similarCount > 0 || hotspotLevel)
  ) {
    confidenceLevel = 'High';
  }

  if (factors.length === 0) {
    factors.push('Baseline priority assigned from available complaint details.');
  }

  return {
    suggestedPriority,
    confidenceLevel,
    needsManualReview,
    score: Number(score.toFixed(2)),
    factors,
    reasonSummary: factors.join(' '),
    disclaimer:
      'Advisory priority recommendation only — not an official emergency or safety assessment. Administrators can override at any time.',
  };
}

module.exports = {
  getPriorityConfig,
  suggestPriority,
};
