const mongoose = require('mongoose');

const complaintSupportSchema = new mongoose.Schema(
  {
    complaint: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Complaint',
      required: true,
    },
    complaintId: {
      type: String,
      required: true,
      trim: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

// Prevent duplicate support from the same user on the same complaint
complaintSupportSchema.index({ complaint: 1, userId: 1 }, { unique: true });

module.exports = mongoose.model('ComplaintSupport', complaintSupportSchema);
