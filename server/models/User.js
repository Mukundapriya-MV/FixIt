const mongoose = require('mongoose');

// One collection for both roles. "role" decides what the person can do.
const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: { type: String, required: true },
  password: { type: String, required: true }, // stored as a bcrypt hash, never plain text
  role: { type: String, enum: ['resident', 'manager'], default: 'resident' },
  block: { type: String, default: '' },
  flatNumber: { type: String, default: '' },
});

module.exports = mongoose.model('User', userSchema);
