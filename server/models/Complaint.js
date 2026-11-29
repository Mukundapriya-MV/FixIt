const mongoose = require('mongoose');

const complaintSchema = new mongoose.Schema(
  {
    complaintId: { type: String, unique: true }, // readable id like FIX-0001
    residentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true },
    category: { type: String, required: true },
    description: { type: String, required: true, trim: true },
    problemImage: { type: String, default: '' }, // file name saved in server/uploads
    status: {
      type: String,
      enum: ['Pending', 'Under Review', 'Work Arranged', 'Work In Progress', 'Completed', 'Reopened'],
      default: 'Pending',
    },
    repairNotes: { type: String, default: '' },
    completionImage: { type: String, default: '' },
    maintenanceAmount: { type: Number }, // optional, total of linked maintenance records
    residentVerification: {
      status: { type: String, enum: ['Not Verified', 'Resolved', 'Not Resolved'], default: 'Not Verified' },
      comment: { type: String, default: '' },
      verifiedAt: { type: Date },
    },
  },
  { timestamps: true } // adds createdAt and updatedAt automatically
);

module.exports = mongoose.model('Complaint', complaintSchema);
