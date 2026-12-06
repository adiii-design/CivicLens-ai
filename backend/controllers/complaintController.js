const mongoose = require('mongoose');
const { Complaint, CATEGORIES, PRIORITIES } = require('../models/Complaint');
const ComplaintSupport = require('../models/ComplaintSupport');
const {
  validateUploadedImageBytes,
  removeFileSafe,
} = require('../middleware/uploadMiddleware');
const { predictCivicIssue, analyzeComplaintText } = require('../services/aiService');
const { suggestPriority } = require('../services/priorityService');
const { findSimilarComplaints } = require('../services/similarityService');
const { clearInsightsCache } = require('../services/insightsService');

const ALLOWED_AI_STATUSES = [
  'not_run',
  'completed',
  'uncertain',
  'unavailable',
  'demo_mode',
];

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * POST /api/complaints/analyze
 */
const analyzeComplaintImage = async (req, res, next) => {
  const uploadedFilePath = req.file ? req.file.path : null;

  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Please attach an image to analyse.',
      });
    }

    if (!validateUploadedImageBytes(uploadedFilePath)) {
      removeFileSafe(uploadedFilePath);
      return res.status(400).json({
        success: false,
        message: 'Invalid image file content. Upload a genuine JPG, PNG, or WEBP image.',
      });
    }

    const aiResult = await predictCivicIssue(
      uploadedFilePath,
      req.file.originalname,
      req.file.mimetype
    );

    removeFileSafe(uploadedFilePath);

    return res.status(200).json({
      success: true,
      data: aiResult,
    });
  } catch (error) {
    removeFileSafe(uploadedFilePath);
    next(error);
  }
};

/**
 * POST /api/complaints/analyze-text
 */
const analyzeTextWithAI = async (req, res, next) => {
  try {
    const { title, description } = req.body;
    if (!description || String(description).trim().length < 10) {
      return res.status(400).json({
        success: false,
        message: 'Please enter at least 10 characters in the description to analyse.',
      });
    }

    const result = await analyzeComplaintText(title, description);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/complaints/check-similar
 */
const checkSimilarAndPriority = async (req, res, next) => {
  try {
    const { title, category, address, latitude, longitude, description } = req.body;

    if (!category || !CATEGORIES.includes(category)) {
      return res.status(400).json({
        success: false,
        message: 'Valid issue category is required.',
      });
    }

    const parsedLat =
      latitude !== undefined && latitude !== '' && !Number.isNaN(Number(latitude))
        ? Number(latitude)
        : null;
    const parsedLng =
      longitude !== undefined && longitude !== '' && !Number.isNaN(Number(longitude))
        ? Number(longitude)
        : null;

    const similarComplaints = await findSimilarComplaints({
      title: title || '',
      category,
      address: address || '',
      latitude: parsedLat,
      longitude: parsedLng,
      description: description || '',
    });

    const prioritySuggestion = suggestPriority({
      category,
      aiCategory: req.body.aiCategory || null,
      description: description || '',
      address: address || '',
      similarCount: similarComplaints.length,
    });

    return res.status(200).json({
      success: true,
      data: {
        similarComplaints,
        prioritySuggestion,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/complaints
 * Authenticated citizen submits a new civic complaint (image is optional).
 */
const createComplaint = async (req, res, next) => {
  const uploadedFilePath = req.file ? req.file.path : null;

  try {
    const {
      title,
      description,
      category,
      address,
      latitude,
      longitude,
      priority,
      aiCategory,
      aiConfidence,
      aiPredictionStatus,
      aiSummary,
      categoryConfirmedByUser,
      aiModelVersion,
    } = req.body;

    if (req.file && !validateUploadedImageBytes(uploadedFilePath)) {
      removeFileSafe(uploadedFilePath);
      return res.status(400).json({
        success: false,
        message: 'Invalid image file content. Upload a genuine JPG, PNG, or WEBP image.',
      });
    }

    if (!title || !description || !category || !address) {
      removeFileSafe(uploadedFilePath);
      return res.status(400).json({
        success: false,
        message: 'Title, description, category, and location address are required.',
      });
    }

    if (!CATEGORIES.includes(category)) {
      removeFileSafe(uploadedFilePath);
      return res.status(400).json({
        success: false,
        message: 'Invalid issue category selected.',
      });
    }

    let parsedLat = null;
    let parsedLng = null;
    if (latitude !== undefined && latitude !== '') {
      parsedLat = Number(latitude);
      if (Number.isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
        removeFileSafe(uploadedFilePath);
        return res.status(400).json({
          success: false,
          message: 'Latitude must be a valid number between -90 and 90.',
        });
      }
    }
    if (longitude !== undefined && longitude !== '') {
      parsedLng = Number(longitude);
      if (Number.isNaN(parsedLng) || parsedLng < -180 || parsedLng > 180) {
        removeFileSafe(uploadedFilePath);
        return res.status(400).json({
          success: false,
          message: 'Longitude must be a valid number between -180 and 180.',
        });
      }
    }

    const similarComplaints = await findSimilarComplaints({
      title: String(title).trim(),
      category,
      address: String(address).trim(),
      latitude: parsedLat,
      longitude: parsedLng,
      description: String(description).trim(),
    });

    const priorityEval = suggestPriority({
      category,
      aiCategory: aiCategory || null,
      description: String(description).trim(),
      address: String(address).trim(),
      similarCount: similarComplaints.length,
    });

    // Citizens cannot set official priority directly; official priority starts at system recommendation
    const initialPriority = priorityEval.suggestedPriority;

    const safeAiCategory =
      aiCategory && CATEGORIES.includes(aiCategory) ? aiCategory : null;
    let safeAiConfidence = null;
    if (aiConfidence !== undefined && aiConfidence !== '' && aiConfidence !== null) {
      const numConf = Number(aiConfidence);
      if (!Number.isNaN(numConf) && numConf >= 0 && numConf <= 1) {
        safeAiConfidence = numConf;
      }
    }
    const safeAiStatus = ALLOWED_AI_STATUSES.includes(aiPredictionStatus)
      ? aiPredictionStatus
      : 'not_run';
    const safeConfirmed =
      categoryConfirmedByUser === 'false' || categoryConfirmedByUser === false
        ? false
        : true;

    let finalSummary = aiSummary ? String(aiSummary).trim().slice(0, 400) : '';
    if (!finalSummary) {
      const textAi = await analyzeComplaintText(title, description);
      if (textAi.available && textAi.analysis && textAi.analysis.summary) {
        finalSummary = String(textAi.analysis.summary).slice(0, 400);
      }
    }

    const complaintId = await Complaint.generateUniqueComplaintId();
    const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;

    const complaint = await Complaint.create({
      complaintId,
      userId: req.user._id,
      title: String(title).trim(),
      description: String(description).trim(),
      category,
      imageUrl,
      location: {
        latitude: parsedLat,
        longitude: parsedLng,
        address: String(address).trim(),
      },
      priority: initialPriority,
      recommendedPriority: priorityEval.suggestedPriority,
      priorityConfidence: priorityEval.confidenceLevel,
      priorityFactors: priorityEval.factors,
      priorityOverriddenByAdmin: false,
      prioritySource: 'system_recommendation',
      priorityReason: priorityEval.reasonSummary,
      status: 'Submitted',
      statusHistory: [
        {
          actionType: 'submitted',
          status: 'Submitted',
          priority: initialPriority,
          changedBy: req.user._id,
          note: 'Complaint submitted by citizen',
        },
      ],
      aiCategory: safeAiCategory,
      aiConfidence: safeAiConfidence,
      aiPredictionStatus: safeAiStatus,
      aiSummary: finalSummary,
      categoryConfirmedByUser: safeConfirmed,
      aiModelVersion: aiModelVersion ? String(aiModelVersion).trim().slice(0, 80) : null,
      duplicateReviewStatus: similarComplaints.length > 0 ? 'flagged' : 'none',
      relatedComplaints: similarComplaints.slice(0, 3).map((m) => ({
        complaint: m._id,
        complaintId: m.complaintId,
        similarityScore: m.similarityScore,
        matchLevel: m.matchLevel,
        reasons: m.reasons || [],
      })),
    });

    clearInsightsCache();

    return res.status(201).json({
      success: true,
      message: 'Complaint submitted successfully',
      data: {
        id: complaint._id,
        complaintId: complaint.complaintId,
        title: complaint.title,
        category: complaint.category,
        priority: complaint.priority,
        priorityReason: complaint.priorityReason,
        status: complaint.status,
        imageUrl: complaint.imageUrl,
        location: complaint.location,
        aiCategory: complaint.aiCategory,
        aiConfidence: complaint.aiConfidence,
        aiPredictionStatus: complaint.aiPredictionStatus,
        aiSummary: complaint.aiSummary,
        categoryConfirmedByUser: complaint.categoryConfirmedByUser,
        createdAt: complaint.createdAt,
      },
    });
  } catch (error) {
    removeFileSafe(uploadedFilePath);
    next(error);
  }
};

/**
 * GET /api/complaints/my
 */
const getMyComplaints = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const skip = (page - 1) * limit;

    const filter = { userId: req.user._id };

    if (req.query.category && req.query.category !== 'all') {
      filter.category = String(req.query.category);
    }

    if (req.query.status && req.query.status !== 'all') {
      filter.status = String(req.query.status);
    }

    if (req.query.search && String(req.query.search).trim()) {
      const regex = new RegExp(escapeRegex(String(req.query.search).trim()), 'i');
      filter.$or = [
        { complaintId: regex },
        { title: regex },
        { 'location.address': regex },
      ];
    }

    const [complaints, totalFiltered, statusCounts] = await Promise.all([
      Complaint.find(filter)
        .select('complaintId title category location priority status assignedTo imageUrl aiCategory aiConfidence aiSummary createdAt updatedAt')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Complaint.countDocuments(filter),
      Complaint.aggregate([
        { $match: { userId: new mongoose.Types.ObjectId(req.user._id) } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
    ]);

    const stats = { total: 0, pending: 0, inProgress: 0, resolved: 0 };
    statusCounts.forEach((item) => {
      stats.total += item.count;
      if (
        item._id === 'Submitted' ||
        item._id === 'Under Review' ||
        item._id === 'Assigned'
      ) {
        stats.pending += item.count;
      } else if (item._id === 'In Progress') {
        stats.inProgress += item.count;
      } else if (item._id === 'Resolved') {
        stats.resolved += item.count;
      }
    });

    return res.status(200).json({
      success: true,
      data: {
        complaints,
        stats,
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

/**
 * GET /api/complaints/:id
 */
const getComplaintById = async (req, res, next) => {
  try {
    const paramId = String(req.params.id).trim();
    const idRegex = new RegExp(`^${escapeRegex(paramId)}$`, 'i');
    const query = mongoose.Types.ObjectId.isValid(paramId)
      ? { $or: [{ _id: paramId }, { complaintId: idRegex }] }
      : { complaintId: idRegex };

    const complaint = await Complaint.findOne(query)
      .populate('userId', 'name email phone')
      .populate('statusHistory.changedBy', 'name role')
      .lean();

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: 'Complaint not found.',
      });
    }

    const ownerId =
      complaint.userId && complaint.userId._id
        ? String(complaint.userId._id)
        : String(complaint.userId);

    if (ownerId !== String(req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to view this complaint.',
      });
    }

    // Do not expose internal admin remarks to citizen accounts
    if (req.user.role !== 'admin') {
      delete complaint.adminRemarks;
    }

    return res.status(200).json({
      success: true,
      data: { complaint },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/complaints/:id/support
 * Allows an authenticated citizen to support an existing complaint once.
 */
const supportComplaint = async (req, res, next) => {
  try {
    const paramId = String(req.params.id).trim();
    const idRegex = new RegExp(`^${escapeRegex(paramId)}$`, 'i');
    const query = mongoose.Types.ObjectId.isValid(paramId)
      ? { $or: [{ _id: paramId }, { complaintId: idRegex }] }
      : { complaintId: idRegex };

    const complaint = await Complaint.findOne(query);
    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: 'Complaint not found.',
      });
    }

    try {
      await ComplaintSupport.create({
        complaint: complaint._id,
        complaintId: complaint.complaintId,
        userId: req.user._id,
      });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({
          success: false,
          message: 'You have already supported this complaint.',
        });
      }
      throw err;
    }

    const updated = await Complaint.findByIdAndUpdate(
      complaint._id,
      { $inc: { supportCount: 1 } },
      { new: true }
    ).select('complaintId supportCount status');

    return res.status(200).json({
      success: true,
      message: `Thank you for supporting ${updated.complaintId}.`,
      data: {
        complaintId: updated.complaintId,
        supportCount: updated.supportCount,
        status: updated.status,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  analyzeComplaintImage,
  analyzeTextWithAI,
  checkSimilarAndPriority,
  createComplaint,
  getMyComplaints,
  getComplaintById,
  supportComplaint,
};
