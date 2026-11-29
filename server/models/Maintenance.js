const mongoose = require('mongoose');

const maintenanceSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    category: { type: String, required: true },
    description: { type: String, default: '', trim: true },
    date: { type: Date, required: true },
    amount: { type: Number, required: true, min: 0 },
    complaintId: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint' }, // optional link
  },
  { timestamps: true }
);

module.exports = mongoose.model('Maintenance', maintenanceSchema);
