const { Complaint, CATEGORIES } = require('../models/Complaint');
const { detectHotspots } = require('../services/hotspotService');

function buildPublicMatch(query = {}) {
  const match = {
    duplicateReviewStatus: { $ne: 'confirmed_duplicate' },
  };

  if (query.category && query.category !== 'all' && CATEGORIES.includes(query.category)) {
    match.category = query.category;
  }

  if (query.status && query.status !== 'all') {
    match.status = String(query.status);
  }

  if (query.area && query.area !== 'all') {
    match['location.address'] = String(query.area);
  }

  if (query.startDate || query.endDate) {
    match.createdAt = {};
    if (query.startDate) {
      const start = new Date(query.startDate);
      if (!Number.isNaN(start.getTime())) match.createdAt.$gte = start;
    }
    if (query.endDate) {
      const end = new Date(query.endDate);
      if (!Number.isNaN(end.getTime())) {
        end.setHours(23, 59, 59, 999);
        match.createdAt.$lte = end;
      }
    }
    if (!Object.keys(match.createdAt).length) delete match.createdAt;
  }

  return match;
}

/**
 * Generalizes coordinates to 2 decimal places (~1.1 km) to protect household-level privacy.
 */
function generalizeCoord(val) {
  if (typeof val !== 'number' || Number.isNaN(val)) return null;
  return Number(val.toFixed(2));
}

/**
 * Strips all private citizen & internal admin fields from a complaint record.
 */
function sanitizePublicComplaint(c) {
  const shortDesc = String(c.description || '').trim();
  return {
    complaintId: c.complaintId,
    category: c.category,
    shortDescription: shortDesc.length > 110 ? `${shortDesc.slice(0, 107)}...` : shortDesc,
    area: c.location && c.location.address ? c.location.address : 'Unspecified Area',
    status: c.status,
    priority: c.priority,
    createdAt: c.createdAt,
    updatedAt: c.status === 'Resolved' ? c.updatedAt : null,
    location:
      c.location &&
      typeof c.location.latitude === 'number' &&
      typeof c.location.longitude === 'number'
        ? {
            latitude: generalizeCoord(c.location.latitude),
            longitude: generalizeCoord(c.location.longitude),
          }
        : null,
  };
}

function escapeCsvCell(val) {
  const str = String(val === null || val === undefined ? '' : val);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildPublicCsv(records) {
  const header = 'ComplaintID,Category,Area,Status,Priority,SubmittedDate,ResolvedDate';
  const rows = records.map((c) => {
    const pub = sanitizePublicComplaint(c);
    return [
      escapeCsvCell(pub.complaintId),
      escapeCsvCell(pub.category),
      escapeCsvCell(pub.area),
      escapeCsvCell(pub.status),
      escapeCsvCell(pub.priority),
      escapeCsvCell(pub.createdAt ? new Date(pub.createdAt).toISOString().slice(0, 10) : ''),
      escapeCsvCell(pub.updatedAt ? new Date(pub.updatedAt).toISOString().slice(0, 10) : ''),
    ].join(',');
  });
  return [header, ...rows].join('\n');
}

/**
 * GET /api/public/overview
 */
const getPublicOverview = async (req, res, next) => {
  try {
    const match = buildPublicMatch(req.query);

    const [statusAgg, avgResolutionAgg] = await Promise.all([
      Complaint.aggregate([
        { $match: match },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Complaint.aggregate([
        { $match: { ...match, status: 'Resolved', updatedAt: { $ne: null }, createdAt: { $ne: null } } },
        {
          $project: {
            resolutionHours: {
              $divide: [{ $subtract: ['$updatedAt', '$createdAt'] }, 1000 * 60 * 60],
            },
          },
        },
        { $group: { _id: null, avgHours: { $avg: '$resolutionHours' } } },
      ]),
    ]);

    const overview = {
      total: 0,
      resolved: 0,
      pending: 0,
      underReview: 0,
      inProgress: 0,
      resolutionPercentage: 0,
      avgResolutionHours: null,
    };

    statusAgg.forEach((item) => {
      overview.total += item.count;
      if (item._id === 'Resolved') overview.resolved = item.count;
      else if (item._id === 'Submitted') overview.pending += item.count;
      else if (item._id === 'Under Review') overview.underReview += item.count;
      else if (item._id === 'Assigned' || item._id === 'In Progress') {
        overview.inProgress += item.count;
      }
    });

    if (overview.total > 0) {
      overview.resolutionPercentage = Math.round((overview.resolved / overview.total) * 100);
    }

    if (avgResolutionAgg.length > 0 && typeof avgResolutionAgg[0].avgHours === 'number') {
      overview.avgResolutionHours = Number(avgResolutionAgg[0].avgHours.toFixed(1));
    }

    return res.status(200).json({ success: true, data: overview });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/public/areas
 */
const getPublicAreas = async (req, res, next) => {
  try {
    const match = buildPublicMatch(req.query);

    const agg = await Complaint.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$location.address',
          total: { $sum: 1 },
          resolved: { $sum: { $cond: [{ $eq: ['$status', 'Resolved'] }, 1, 0] } },
          pending: { $sum: { $cond: [{ $ne: ['$status', 'Resolved'] }, 1, 0] } },
          categories: { $push: '$category' },
          latestAt: { $max: '$createdAt' },
        },
      },
      { $sort: { total: -1 } },
      { $limit: 25 },
    ]);

    const areas = agg.map((item) => {
      const catCounts = {};
      (item.categories || []).forEach((c) => {
        catCounts[c] = (catCounts[c] || 0) + 1;
      });
      const topCat = Object.entries(catCounts).sort((a, b) => b[1] - a[1])[0];

      return {
        area: item._id || 'Unspecified Area',
        total: item.total,
        resolved: item.resolved,
        pending: item.pending,
        resolutionPercentage: item.total > 0 ? Math.round((item.resolved / item.total) * 100) : 0,
        topCategory: topCat ? topCat[0] : 'Other',
        latestAt: item.latestAt,
      };
    });

    return res.status(200).json({ success: true, data: { areas } });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/public/categories
 */
const getPublicCategories = async (req, res, next) => {
  try {
    const match = buildPublicMatch(req.query);
    const agg = await Complaint.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$category',
          total: { $sum: 1 },
          resolved: { $sum: { $cond: [{ $eq: ['$status', 'Resolved'] }, 1, 0] } },
          pending: { $sum: { $cond: [{ $ne: ['$status', 'Resolved'] }, 1, 0] } },
        },
      },
    ]);

    const categories = CATEGORIES.map((cat) => {
      const found = agg.find((i) => i._id === cat);
      return {
        category: cat,
        total: found ? found.total : 0,
        resolved: found ? found.resolved : 0,
        pending: found ? found.pending : 0,
      };
    });

    return res.status(200).json({ success: true, data: { categories } });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/public/trends
 */
const getPublicTrends = async (req, res, next) => {
  try {
    const match = buildPublicMatch(req.query);
    const agg = await Complaint.aggregate([
      { $match: match },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
          total: { $sum: 1 },
          resolved: { $sum: { $cond: [{ $eq: ['$status', 'Resolved'] }, 1, 0] } },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 12 },
    ]);

    const trends = agg.map((item) => ({
      month: item._id,
      total: item.total,
      resolved: item.resolved,
    }));

    return res.status(200).json({ success: true, data: { trends } });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/public/map
 */
const getPublicMap = async (req, res, next) => {
  try {
    const match = buildPublicMatch(req.query);
    const records = await Complaint.find(match)
      .select('complaintId category description location status priority createdAt updatedAt')
      .sort({ createdAt: -1 })
      .limit(400)
      .lean();

    const publicMarkers = [];
    const generalizedForHotspots = [];

    for (const c of records) {
      const pub = sanitizePublicComplaint(c);
      if (pub.location) {
        publicMarkers.push(pub);
        generalizedForHotspots.push({
          category: c.category,
          status: c.status,
          location: {
            latitude: pub.location.latitude,
            longitude: pub.location.longitude,
            address: pub.area,
          },
          createdAt: c.createdAt,
        });
      }
    }

    const { hotspots, heatmapPoints, summary } = detectHotspots(generalizedForHotspots);

    return res.status(200).json({
      success: true,
      data: {
        markers: publicMarkers,
        hotspots,
        heatmapPoints,
        summary,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/public/recent
 */
const getPublicRecent = async (req, res, next) => {
  try {
    const match = buildPublicMatch(req.query);
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(25, Math.max(1, parseInt(req.query.limit, 10) || 8));
    const skip = (page - 1) * limit;

    const [records, total] = await Promise.all([
      Complaint.find(match)
        .select('complaintId category description location status priority createdAt updatedAt')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Complaint.countDocuments(match),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        complaints: records.map(sanitizePublicComplaint),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/public/export.csv
 */
const exportPublicCsv = async (req, res, next) => {
  try {
    const match = buildPublicMatch(req.query);
    const records = await Complaint.find(match)
      .select('complaintId category description location status priority createdAt updatedAt')
      .sort({ createdAt: -1 })
      .limit(1000)
      .lean();

    const csv = buildPublicCsv(records);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="civiclens-public-report.csv"');
    return res.status(200).send(csv);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  buildPublicMatch,
  generalizeCoord,
  sanitizePublicComplaint,
  buildPublicCsv,
  getPublicOverview,
  getPublicAreas,
  getPublicCategories,
  getPublicTrends,
  getPublicMap,
  getPublicRecent,
  exportPublicCsv,
};
