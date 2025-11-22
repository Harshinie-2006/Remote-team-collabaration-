const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  title: { type: String, required: true },
  message: { type: String, required: true },
  type: { type: String, enum: ['info', 'success', 'warning', 'error'], default: 'info' },
  read: { type: Boolean, default: false },
  timestamp: { type: String, default: new Date().toLocaleString() },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'TeamMember' },
  token: String // For invitation acceptance
});

module.exports = mongoose.model('Notification', notificationSchema);