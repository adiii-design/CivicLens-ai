const mongoose = require('mongoose');
const { Complaint, STATUSES, CATEGORIES, PRIORITIES } = require('../models/Complaint');
const Notification = require('../models/Notification');
const { detectHotspots, getHotspotConfig } = require('../services/hotspotService');
const {
  getCachedInsights,
  setCachedInsights,
  clearInsightsCache,
  generateCivicInsights,
} = require('../services/insightsService');

const ALLOWED_TRANSITIONS = {
  Submitted: ['Under Review', 'Assigned', 'In Progress', 'Resolved'],
  'Under Review': ['Assigned', 'In Progress', 'Resolved', 'Submitted'],
  Assigned: ['In Progress', 'Under Review', 'Resolved'],
  'In Progress': ['Resolved', 'Assigned'],
  Resolved: ['In Progress'],
};

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildAdminFilter(query = {}) {
  const filter = {};

  if (query.category && query.category !== 'all' && CATEGORIES.includes(query.category)) {
    filter.category = query.category;
  }

  if (query.status && query.status !== 'all' && STATUSES.includes(query.status)) {
    filter.status = query.status;
  }

  if (query.priority && query.priority !== 'all' && PRIORITIES.includes(query.priority)) {
    filter.priority = query.priority;
  }

  if (query.startDate || query.endDate) {
    filter.createdAt = {};
    if (query.startDate) {
      const start = new Date(query.startDate);
      if (!Number.isNaN(start.getTime())) filter.createdAt.$gte = start;
    }
    if (query.endDate) {
      const end = new Date(query.endDate);
      if (!Number.isNaN(end.getTime())) {
        end.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = end;
      }
    }
    if (!Object.keys(filter.createdAt).length) delete filter.createdAt;
  }

  if (query.search && String(query.search).trim()) {
    const regex = new RegExp(escapeRegex(String(query.search).trim()), 'i');
    filter.$or = [
      { complaintId: regex },
      { title: regex },
      { description: regex },
      { 'location.address': regex },
    ];
  }

  return filter;
}

const getAllComplaints = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const skip = (page - 1) * limit;

    const filter = buildAdminFilter(req.query);
    const sortBy = String(req.query.sortBy || 'newest');

    let complaints = [];
    let totalFiltered = 0;

    if (sortBy === 'priority') {
      const [aggList, count] = await Promise.all([
        Complaint.aggregate([
          { $match: filter },
          {
            $addFields: {
              priorityRank: {
                $switch: {
                  branches: [
                    { case: { $eq: ['$priority', 'Critical'] }, then: 4 },
                    { case: { $eq: ['$priority', 'High'] }, then: 3 },
                    { case: { $eq: ['$priority', 'Medium'] }, then: 2 },
                    { case: { $eq: ['$priority', 'Low'] }, then: 1 },
                  ],
                  default: 0,
                },
              },
            },
          },
          { $sort: { priorityRank: -1, createdAt: -1 } },
          { $skip: skip },
          { $limit: limit },
        ]),
        Complaint.countDocuments(filter),
      ]);
      complaints = aggList;
      totalFiltered = count;
    } else {
      const [list, count] = await Promise.all([
        Complaint.find(filter)
          .populate('userId', 'name email phone')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        Complaint.countDocuments(filter),
      ]);
      complaints = list;
      totalFiltered = count;
    }

    return res.status(200).json({
      success: true,
      data: {
        complaints,
        pagination: {
          page,
          limit,
          total: totalFiltered,
          totalPages: Math.max(1, Math.ceil(totalFiltered / limit)),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

const getAnalyticsOverview = async (req, res, next) => {
  try {
    const matchFilter = buildAdminFilter(req.query);
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [statusAgg, categoryAgg, submittedToday] = await Promise.all([
      Complaint.aggregate([
        { $match: matchFilter },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Complaint.aggregate([
        { $match: matchFilter },
        { $group: { _id: '$category', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 1 },
      ]),
      Complaint.countDocuments({
        ...matchFilter,
        createdAt: {
          ...(matchFilter.createdAt || {}),
          $gte:
            matchFilter.createdAt && matchFilter.createdAt.$gte > startOfToday
              ? matchFilter.createdAt.$gte
              : startOfToday,
        },
      }),
    ]);

    const overview = {
      total: 0,
      pending: 0,
      inProgress: 0,
      active: 0,
      resolved: 0,
      resolutionPercentage: 0,
      submittedToday,
      topCategory: categoryAgg.length > 0 ? categoryAgg[0]._id : 'None',
    };

    statusAgg.forEach((item) => {
      overview.total += item.count;
      if (item._id === 'Submitted' || item._id === 'Under Review') {
        overview.pending += item.count;
      } else if (item._id === 'Assigned' || item._id === 'In Progress') {
        overview.inProgress += item.count;
      } else if (item._id === 'Resolved') {
        overview.resolved += item.count;
      }
    });

    overview.active = overview.pending + overview.inProgress;

    if (overview.total > 0) {
      overview.resolutionPercentage = Math.round(
        (overview.resolved / overview.total) * 100
      );
    }

    return res.status(200).json({
      success: true,
      data: overview,
    });
  } catch (error) {
    next(error);
  }
};

const getCategoryAnalytics = async (req, res, next) => {
  try {
    const matchFilter = buildAdminFilter(req.query);
    const agg = await Complaint.aggregate([
      { $match: matchFilter },
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]);

    const items = CATEGORIES.map((cat) => {
      const found = agg.find((item) => item._id === cat);
      return { category: cat, count: found ? found.count : 0 };
    });

    return res.status(200).json({
      success: true,
      data: { items },
    });
  } catch (error) {
    next(error);
  }
};

const getStatusAnalytics = async (req, res, next) => {
  try {
    const matchFilter = buildAdminFilter(req.query);
    const agg = await Complaint.aggregate([
      { $match: matchFilter },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);

    const items = STATUSES.map((st) => {
      const found = agg.find((item) => item._id === st);
      return { status: st, count: found ? found.count : 0 };
    });

    return res.status(200).json({
      success: true,
      data: { items },
    });
  } catch (error) {
    next(error);
  }
};

const getMonthlyAnalytics = async (req, res, next) => {
  try {
    const matchFilter = buildAdminFilter(req.query);
    const agg = await Complaint.aggregate([
      { $match: matchFilter },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 12 },
    ]);

    const items = agg.map((item) => ({
      month: item._id,
      count: item.count,
    }));

    return res.status(200).json({
      success: true,
      data: { items },
    });
  } catch (error) {
    next(error);
  }
};

const getPriorityAnalytics = async (req, res, next) => {
  try {
    const matchFilter = buildAdminFilter(req.query);
    // Exclude confirmed duplicates from aggregate counts to avoid double-counting
    const dedupMatch = {
      ...matchFilter,
      duplicateReviewStatus: { $ne: 'confirmed_duplicate' },
    };

    const [agg, byCategoryAgg, resolutionAgg, unresolvedCritical, unresolvedHigh] =
      await Promise.all([
        Complaint.aggregate([
          { $match: dedupMatch },
          { $group: { _id: '$priority', count: { $sum: 1 } } },
        ]),
        Complaint.aggregate([
          { $match: dedupMatch },
          {
            $group: {
              _id: { category: '$category', priority: '$priority' },
              count: { $sum: 1 },
            },
          },
        ]),
        Complaint.aggregate([
          { $match: dedupMatch },
          {
            $group: {
              _id: '$priority',
              resolved: {
                $sum: { $cond: [{ $eq: ['$status', 'Resolved'] }, 1, 0] },
              },
              unresolved: {
                $sum: { $cond: [{ $ne: ['$status', 'Resolved'] }, 1, 0] },
              },
            },
          },
        ]),
        Complaint.countDocuments({
          ...dedupMatch,
          priority: 'Critical',
          status: { $ne: 'Resolved' },
        }),
        Complaint.countDocuments({
          ...dedupMatch,
          priority: 'High',
          status: { $ne: 'Resolved' },
        }),
      ]);

    const items = PRIORITIES.map((pr) => {
      const found = agg.find((item) => item._id === pr);
      return { priority: pr, count: found ? found.count : 0 };
    });

    const resolutionByPriority = PRIORITIES.map((pr) => {
      const found = resolutionAgg.find((item) => item._id === pr);
      return {
        priority: pr,
        resolved: found ? found.resolved : 0,
        unresolved: found ? found.unresolved : 0,
      };
    });

    const byCategory = CATEGORIES.map((cat) => {
      const counts = {};
      PRIORITIES.forEach((pr) => {
        const match = byCategoryAgg.find(
          (i) => i._id.category === cat && i._id.priority === pr
        );
        counts[pr] = match ? match.count : 0;
      });
      return { category: cat, ...counts };
    });

    return res.status(200).json({
      success: true,
      data: {
        items,
        byCategory,
        resolutionByPriority,
        alerts: {
          unresolvedCritical,
          unresolvedHigh,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/analytics/locations
 * Aggregates top reported addresses/locations.
 */
const getLocationAnalytics = async (req, res, next) => {
  try {
    const matchFilter = buildAdminFilter(req.query);
    const agg = await Complaint.aggregate([
      { $match: matchFilter },
      { $group: { _id: '$location.address', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 8 },
    ]);

    const items = agg.map((item) => ({
      location: item._id || 'Unspecified',
      count: item.count,
    }));

    return res.status(200).json({
      success: true,
      data: { items },
    });
  } catch (error) {
    next(error);
  }
};

const getMapComplaints = async (req, res, next) => {
  try {
    const filter = buildAdminFilter(req.query);

    const allMatching = await Complaint.find(filter)
      .select('complaintId title category status priority location createdAt')
      .sort({ createdAt: -1 })
      .limit(500)
      .lean();

    const mappedComplaints = [];
    const unmappedComplaints = [];

    for (const item of allMatching) {
      const lat = item.location ? item.location.latitude : null;
      const lng = item.location ? item.location.longitude : null;
      const hasValidCoords =
        typeof lat === 'number' &&
        typeof lng === 'number' &&
        !Number.isNaN(lat) &&
        !Number.isNaN(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180;

      if (hasValidCoords) {
        mappedComplaints.push(item);
      } else {
        unmappedComplaints.push(item);
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        mappedComplaints,
        unmappedComplaints,
      },
    });
  } catch (error) {
    next(error);
  }
};

const updateComplaintStatus = async (req, res, next) => {
  try {
    const { status, note } = req.body;

    if (!status || !STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Allowed values: ${STATUSES.join(', ')}.`,
      });
    }

    const paramId = String(req.params.id).trim();
    const query = mongoose.Types.ObjectId.isValid(paramId)
      ? { $or: [{ _id: paramId }, { complaintId: paramId }] }
      : { complaintId: paramId };

    const complaint = await Complaint.findOne(query);
    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: 'Complaint not found.',
      });
    }

    if (complaint.status === status) {
      return res.status(400).json({
        success: false,
        message: `Complaint is already marked as "${status}".`,
      });
    }

    const allowedNext = ALLOWED_TRANSITIONS[complaint.status] || [];
    if (!allowedNext.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status transition from "${complaint.status}" to "${status}".`,
      });
    }

    const cleanNote = note
      ? String(note).trim().slice(0, 300)
      : `Status updated to ${status}`;

    complaint.status = status;
    if (note) complaint.adminRemarks = cleanNote;
    complaint.statusHistory.push({
      actionType: 'status_change',
      status,
      priority: complaint.priority,
      assignedTo: complaint.assignedTo || '',
      changedBy: req.user._id,
      note: cleanNote,
      changedAt: new Date(),
    });

    await complaint.save();
    clearInsightsCache();

    await Notification.create({
      userId: complaint.userId,
      complaintId: complaint.complaintId,
      title: `Complaint ${complaint.complaintId} updated`,
      message: `Status changed to "${status}". ${cleanNote}`,
      status,
    });

    return res.status(200).json({
      success: true,
      message: `Complaint ${complaint.complaintId} updated to ${status}.`,
      data: { complaint },
    });
  } catch (error) {
    next(error);
  }
};

const assignComplaint = async (req, res, next) => {
  try {
    const { assignedTo, note } = req.body;

    if (!assignedTo || String(assignedTo).trim().length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Please provide an assignee or department name.',
      });
    }

    const paramId = String(req.params.id).trim();
    const query = mongoose.Types.ObjectId.isValid(paramId)
      ? { $or: [{ _id: paramId }, { complaintId: paramId }] }
      : { complaintId: paramId };

    const complaint = await Complaint.findOne(query);
    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: 'Complaint not found.',
      });
    }

    const assignee = String(assignedTo).trim().slice(0, 120);
    const cleanNote = note
      ? String(note).trim().slice(0, 300)
      : `Assigned to ${assignee}`;

    complaint.assignedTo = assignee;
    complaint.assignedAt = new Date();
    if (note) complaint.adminRemarks = cleanNote;
    if (complaint.status === 'Submitted' || complaint.status === 'Under Review') {
      complaint.status = 'Assigned';
    }

    complaint.statusHistory.push({
      actionType: 'assigned',
      status: complaint.status,
      priority: complaint.priority,
      assignedTo: assignee,
      changedBy: req.user._id,
      note: cleanNote,
      changedAt: new Date(),
    });

    await complaint.save();
    clearInsightsCache();

    await Notification.create({
      userId: complaint.userId,
      complaintId: complaint.complaintId,
      title: `Complaint ${complaint.complaintId} assigned`,
      message: `Assigned to ${assignee}. Current status: ${complaint.status}.`,
      status: complaint.status,
    });

    return res.status(200).json({
      success: true,
      message: `Complaint ${complaint.complaintId} assigned to ${assignee}.`,
      data: { complaint },
    });
  } catch (error) {
    next(error);
  }
};

const getComplaintPriorityDetails = async (req, res, next) => {
  try {
    const paramId = String(req.params.id).trim();
    const query = mongoose.Types.ObjectId.isValid(paramId)
      ? { $or: [{ _id: paramId }, { complaintId: paramId }] }
      : { complaintId: paramId };

    const complaint = await Complaint.findOne(query)
      .select(
        'complaintId priority recommendedPriority priorityConfidence priorityFactors priorityOverriddenByAdmin prioritySource priorityReason statusHistory'
      )
      .populate('statusHistory.changedBy', 'name role')
      .lean();

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: 'Complaint not found.',
      });
    }

    const priorityHistory = (complaint.statusHistory || []).filter(
      (h) => h.actionType === 'priority_change' || h.actionType === 'submitted'
    );

    return res.status(200).json({
      success: true,
      data: {
        complaintId: complaint.complaintId,
        officialPriority: complaint.priority,
        recommendedPriority: complaint.recommendedPriority || complaint.priority,
        priorityConfidence: complaint.priorityConfidence || 'Medium',
        priorityFactors: complaint.priorityFactors || [],
        priorityOverriddenByAdmin: Boolean(complaint.priorityOverriddenByAdmin),
        prioritySource: complaint.prioritySource || 'system_recommendation',
        priorityReason: complaint.priorityReason || '',
        priorityHistory,
      },
    });
  } catch (error) {
    next(error);
  }
};

const updateComplaintPriority = async (req, res, next) => {
  try {
    const { priority, note } = req.body;

    if (!priority || !PRIORITIES.includes(priority)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid priority. Allowed values: Low, Medium, High, Critical.',
      });
    }

    const paramId = String(req.params.id).trim();
    const query = mongoose.Types.ObjectId.isValid(paramId)
      ? { $or: [{ _id: paramId }, { complaintId: paramId }] }
      : { complaintId: paramId };

    const complaint = await Complaint.findOne(query);
    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: 'Complaint not found.',
      });
    }

    const cleanNote = note
      ? String(note).trim().slice(0, 300)
      : `Priority overridden to ${priority} by administrator`;

    complaint.priority = priority;
    complaint.priorityOverriddenByAdmin = true;
    complaint.prioritySource = 'admin_override';
    complaint.priorityReason = cleanNote;
    complaint.statusHistory.push({
      actionType: 'priority_change',
      status: complaint.status,
      priority,
      assignedTo: complaint.assignedTo || '',
      changedBy: req.user._id,
      note: cleanNote,
      changedAt: new Date(),
    });

    await complaint.save();
    clearInsightsCache();

    return res.status(200).json({
      success: true,
      message: `Complaint ${complaint.complaintId} priority updated to ${priority}.`,
      data: { complaint },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/duplicates
 * Lists flagged or reviewed duplicate complaint suggestions for admin review.
 */
const getDuplicateSuggestions = async (req, res, next) => {
  try {
    const statusParam = String(req.query.reviewStatus || 'flagged');
    const filter =
      statusParam === 'all'
        ? { duplicateReviewStatus: { $ne: 'none' } }
        : { duplicateReviewStatus: statusParam };

    const duplicates = await Complaint.find(filter)
      .populate('userId', 'name email')
      .populate(
        'relatedComplaints.complaint',
        'complaintId title description category location status supportCount createdAt'
      )
      .populate('duplicateOf', 'complaintId title category status location')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return res.status(200).json({
      success: true,
      data: { duplicates },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/admin/duplicates/:id/confirm
 * Confirms a complaint is a duplicate of a primary complaint (prevents circular links).
 */
const confirmDuplicate = async (req, res, next) => {
  try {
    const { primaryId, note } = req.body;
    if (!primaryId) {
      return res.status(400).json({
        success: false,
        message: 'Primary complaint ID is required.',
      });
    }

    const paramId = String(req.params.id).trim();
    const findQuery = (val) =>
      mongoose.Types.ObjectId.isValid(val)
        ? { $or: [{ _id: val }, { complaintId: val }] }
        : { complaintId: val };

    const [complaint, primary] = await Promise.all([
      Complaint.findOne(findQuery(paramId)),
      Complaint.findOne(findQuery(String(primaryId).trim())),
    ]);

    if (!complaint || !primary) {
      return res.status(404).json({
        success: false,
        message: 'Complaint or primary complaint not found.',
      });
    }

    if (complaint._id.equals(primary._id)) {
      return res.status(400).json({
        success: false,
        message: 'A complaint cannot be marked as a duplicate of itself.',
      });
    }

    // Prevent circular duplicate chains
    let cursor = primary;
    let depth = 0;
    while (cursor && cursor.duplicateOf && depth < 10) {
      if (cursor.duplicateOf.equals(complaint._id)) {
        return res.status(400).json({
          success: false,
          message: 'Circular duplicate relationship is not allowed.',
        });
      }
      cursor = await Complaint.findById(cursor.duplicateOf).select('duplicateOf');
      depth++;
    }

    const cleanNote = note
      ? String(note).trim().slice(0, 300)
      : `Confirmed duplicate of ${primary.complaintId}`;

    complaint.duplicateOf = primary._id;
    complaint.duplicateOfId = primary.complaintId;
    complaint.duplicateReviewStatus = 'confirmed_duplicate';
    complaint.statusHistory.push({
      actionType: 'duplicate_review',
      status: complaint.status,
      priority: complaint.priority,
      changedBy: req.user._id,
      note: cleanNote,
      changedAt: new Date(),
    });

    await complaint.save();
    clearInsightsCache();

    await Notification.create({
      userId: complaint.userId,
      complaintId: complaint.complaintId,
      title: `Duplicate review for ${complaint.complaintId}`,
      message: `Linked to primary report ${primary.complaintId}. ${cleanNote}`,
      status: complaint.status,
    });

    return res.status(200).json({
      success: true,
      message: `${complaint.complaintId} confirmed as duplicate of ${primary.complaintId}.`,
      data: { complaint },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/admin/duplicates/:id/reject
 * Rejects a duplicate suggestion so the complaint remains independent.
 */
const rejectDuplicate = async (req, res, next) => {
  try {
    const { note } = req.body || {};
    const paramId = String(req.params.id).trim();
    const query = mongoose.Types.ObjectId.isValid(paramId)
      ? { $or: [{ _id: paramId }, { complaintId: paramId }] }
      : { complaintId: paramId };

    const complaint = await Complaint.findOne(query);
    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: 'Complaint not found.',
      });
    }

    const cleanNote = note
      ? String(note).trim().slice(0, 300)
      : 'Duplicate suggestion rejected by administrator';

    complaint.duplicateOf = null;
    complaint.duplicateOfId = null;
    complaint.duplicateReviewStatus = 'rejected_match';
    complaint.statusHistory.push({
      actionType: 'duplicate_review',
      status: complaint.status,
      priority: complaint.priority,
      changedBy: req.user._id,
      note: cleanNote,
      changedAt: new Date(),
    });

    await complaint.save();
    clearInsightsCache();

    return res.status(200).json({
      success: true,
      message: `Duplicate suggestion rejected for ${complaint.complaintId}.`,
      data: { complaint },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/hotspots
 * Computes clustered civic hotspots, heatmap points, and area distribution.
 */
const getHotspots = async (req, res, next) => {
  try {
    const filter = buildAdminFilter(req.query);
    const complaints = await Complaint.find(filter)
      .select('category status location createdAt')
      .lean();

    const result = detectHotspots(complaints);

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/hotspots/:hotspotId
 * Lazily fetches paginated complaints inside a specific hotspot grid cell.
 */
const getHotspotDetails = async (req, res, next) => {
  try {
    const hotspotId = String(req.params.hotspotId || '').trim();
    const parts = hotspotId.split('_');
    if (parts.length !== 2) {
      return res.status(400).json({
        success: false,
        message: 'Invalid hotspot identifier.',
      });
    }

    const latIdx = Number(parts[0]);
    const lngIdx = Number(parts[1]);
    if (!Number.isInteger(latIdx) || !Number.isInteger(lngIdx)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid hotspot coordinates.',
      });
    }

    const { gridSizeDeg } = getHotspotConfig();
    const minLat = latIdx * gridSizeDeg;
    const maxLat = (latIdx + 1) * gridSizeDeg;
    const minLng = lngIdx * gridSizeDeg;
    const maxLng = (lngIdx + 1) * gridSizeDeg;

    const filter = {
      ...buildAdminFilter(req.query),
      'location.latitude': { $gte: minLat, $lt: maxLat },
      'location.longitude': { $gte: minLng, $lt: maxLng },
    };

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(25, Math.max(1, parseInt(req.query.limit, 10) || 8));
    const skip = (page - 1) * limit;

    const [complaints, total] = await Promise.all([
      Complaint.find(filter)
        .select('complaintId title category status priority location createdAt')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Complaint.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        hotspotId,
        complaints,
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

async function computeOrGetCachedInsights(query) {
  const filter = buildAdminFilter(query);
  const cacheKey = JSON.stringify({
    category: query.category || 'all',
    status: query.status || 'all',
    startDate: query.startDate || '',
    endDate: query.endDate || '',
  });

  const cached = getCachedInsights(cacheKey);
  if (cached) return { ...cached, fromCache: true };

  const complaints = await Complaint.find(filter)
    .select('category status priority location duplicateReviewStatus createdAt updatedAt')
    .lean();

  const insightsData = generateCivicInsights(complaints);
  setCachedInsights(cacheKey, insightsData);
  return { ...insightsData, fromCache: false };
}

/**
 * GET /api/admin/insights/overview
 */
const getInsightsOverview = async (req, res, next) => {
  try {
    const data = await computeOrGetCachedInsights(req.query);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/insights/forecasts
 */
const getInsightsForecasts = async (req, res, next) => {
  try {
    const data = await computeOrGetCachedInsights(req.query);
    return res.status(200).json({
      success: true,
      data: {
        monthlySeries: data.monthlySeries,
        overallForecast: data.overallForecast,
        categoryForecasts: data.categoryForecasts,
        areaTrends: data.areaTrends,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/insights/recommendations
 */
const getInsightsRecommendations = async (req, res, next) => {
  try {
    const data = await computeOrGetCachedInsights(req.query);
    return res.status(200).json({
      success: true,
      data: {
        emergingAlerts: data.emergingAlerts,
        insights: data.insights,
        recommendations: data.recommendations,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAllComplaints,
  getAnalyticsOverview,
  getCategoryAnalytics,
  getStatusAnalytics,
  getMonthlyAnalytics,
  getPriorityAnalytics,
  getLocationAnalytics,
  getMapComplaints,
  updateComplaintStatus,
  assignComplaint,
  getComplaintPriorityDetails,
  updateComplaintPriority,
  getDuplicateSuggestions,
  confirmDuplicate,
  rejectDuplicate,
  getHotspots,
  getHotspotDetails,
  getInsightsOverview,
  getInsightsForecasts,
  getInsightsRecommendations,
};
