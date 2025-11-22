const mongoose = require('mongoose');

const designHistorySchema = new mongoose.Schema({
  action: { type: String, required: true },
  user: { type: String, required: true },
  timestamp: { type: Date, default: Date.now },
  projectId: { type: String },
  details: { type: Object }
});

module.exports = mongoose.model('DesignHistory', designHistorySchema);