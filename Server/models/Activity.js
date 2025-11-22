const mongoose = require('mongoose');

const activitySchema = new mongoose.Schema({
  userName: { type: String, required: true },
  userInitials: { type: String, required: true },
  userAvatar: String,
  action: { type: String, required: true },
  timestamp: { type: String, default: new Date().toLocaleString() },
  type: { type: String, enum: ['project', 'task', 'team', 'file'], required: true }
});

module.exports = mongoose.model('Activity', activitySchema);