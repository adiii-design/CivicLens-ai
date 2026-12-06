const mongoose = require('mongoose');

const CATEGORIES = [
  'Roads',
  'Garbage',
  'Water Supply',
  'Drainage',
  'Electricity and Streetlights',
  'Public Infrastructure',
  'Other',
];

const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];
const STATUSES = [
  'Submitted',
  'Under Review',
  'Assigned',
  'In Progress',
  'Resolved',
];

const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

const Counter = mongoose.models.Counter || mongoose.model('Counter', counterSchema);

const statusHistorySchema = new mongoose.Schema(
  {
    actionType: {
      type: String,
      enum: ['submitted', 'status_change', 'priority_change', 'assigned', 'duplicate_review'],
      default: 'status_change',
    },
    status: {
      type: String,
      enum: STATUSES,
      required: true,
    },
    priority: {
      type: String,
      enum: PRIORITIES,
      default: null,
    },
    assignedTo: {
      type: String,
      trim: true,
      default: '',
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    changedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const complaintSchema = new mongoose.Schema(
  {
    complaintId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      required: [true, 'Issue title is required'],
      trim: true,
      minlength: [5, 'Title must be at least 5 characters'],
      maxlength: [160, 'Title cannot exceed 160 characters'],
    },
    description: {
      type: String,
      required: [true, 'Issue description is required'],
      trim: true,
      minlength: [15, 'Description must be at least 15 characters'],
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
    },
    category: {
      type: String,
      required: [true, 'Issue category is required'],
      enum: {
        values: CATEGORIES,
        message: 'Invalid issue category',
      },
    },
    imageUrl: {
      type: String,
      trim: true,
      default: null,
    },
    location: {
      latitude: {
        type: Number,
        min: [-90, 'Latitude must be between -90 and 90'],
        max: [90, 'Latitude must be between -90 and 90'],
        default: null,
      },
      longitude: {
        type: Number,
        min: [-180, 'Longitude must be between -180 and 180'],
        max: [180, 'Longitude must be between -180 and 180'],
        default: null,
      },
      address: {
        type: String,
        required: [true, 'Location address is required'],
        trim: true,
        minlength: [3, 'Address must be at least 3 characters'],
        maxlength: [300, 'Address cannot exceed 300 characters'],
      },
    },
    priority: {
      type: String,
      enum: PRIORITIES,
      default: 'Medium',
    },
    recommendedPriority: {
      type: String,
      enum: PRIORITIES,
      default: 'Medium',
    },
    priorityConfidence: {
      type: String,
      enum: ['Low', 'Medium', 'High'],
      default: 'Medium',
    },
    priorityFactors: {
      type: [String],
      default: [],
    },
    priorityOverriddenByAdmin: {
      type: Boolean,
      default: false,
    },
    prioritySource: {
      type: String,
      enum: ['system_recommendation', 'admin_override'],
      default: 'system_recommendation',
    },
    priorityReason: {
      type: String,
      trim: true,
      maxlength: 400,
      default: '',
    },
    status: {
      type: String,
      enum: STATUSES,
      default: 'Submitted',
    },
    assignedTo: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    assignedAt: {
      type: Date,
      default: null,
    },
    adminRemarks: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },
    aiCategory: {
      type: String,
      default: null,
    },
    aiConfidence: {
      type: Number,
      min: [0, 'AI confidence must be between 0 and 1'],
      max: [1, 'AI confidence must be between 0 and 1'],
      default: null,
    },
    aiPredictionStatus: {
      type: String,
      enum: ['not_run', 'completed', 'uncertain', 'unavailable', 'demo_mode'],
      default: 'not_run',
    },
    aiSummary: {
      type: String,
      trim: true,
      maxlength: 400,
      default: '',
    },
    categoryConfirmedByUser: {
      type: Boolean,
      default: true,
    },
    aiModelVersion: {
      type: String,
      trim: true,
      default: null,
    },
    // Phase 2: Smart Duplicate Detection & Community Support
    supportCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    duplicateOf: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Complaint',
      default: null,
    },
    duplicateOfId: {
      type: String,
      trim: true,
      default: null,
    },
    duplicateReviewStatus: {
      type: String,
      enum: ['none', 'flagged', 'confirmed_duplicate', 'rejected_match'],
      default: 'none',
    },
    relatedComplaints: [
      {
        complaint: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Complaint',
        },
        complaintId: String,
        similarityScore: Number,
        matchLevel: String,
        reasons: [String],
      },
    ],
  },
  {
    timestamps: true,
  }
);

complaintSchema.index({ userId: 1, createdAt: -1 });
complaintSchema.index({ status: 1, category: 1, priority: 1 });
complaintSchema.index({ createdAt: -1 });
complaintSchema.index({ 'location.latitude': 1, 'location.longitude': 1 });
complaintSchema.index({ duplicateReviewStatus: 1, createdAt: -1 });

/**
 * Atomically generates a unique, collision-free complaint ID such as CIV-2026-00001.
 * @returns {Promise<string>}
 */
complaintSchema.statics.generateUniqueComplaintId = async function () {
  const year = new Date().getFullYear();
  const counterKey = `complaint_${year}`;
  const counter = await Counter.findByIdAndUpdate(
    counterKey,
    { $inc: { seq: 1 } },
    { upsert: true, new: true }
  );
  const padded = String(counter.seq).padStart(5, '0');
  return `CIV-${year}-${padded}`;
};

const Complaint = mongoose.model('Complaint', complaintSchema);

module.exports = {
  Complaint,
  CATEGORIES,
  PRIORITIES,
  STATUSES,
};
