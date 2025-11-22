const mongoose = require('mongoose');

const projectSchema = new mongoose.Schema({
  name: { type: String, required: true },
  description: { type: String, required: true },
  deadline: { type: String, required: true },
  status: { type: String, default: 'in-progress' },
  progress: { type: Number, default: 0 },
  budget: { type: Number, default: 0 },
  teamMembers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'TeamMember' }],
  isAccepted: { type: Boolean, default: false },
  proposedBy: { type: String, default: null },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Project', projectSchema);