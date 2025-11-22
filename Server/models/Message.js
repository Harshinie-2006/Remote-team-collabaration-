const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  content: { type: String, required: true },
  chatId: { type: String, required: true },
  threadId: { type: mongoose.Schema.Types.ObjectId, ref: 'Message', required: false },
  recipients: [{
    id: { type: String },
    name: { type: String }
  }],
  user: {
    name: { type: String, required: true },
    initials: { type: String, required: true }
  },
  timestamp: { type: String, default: new Date().toLocaleString() },
  read: { type: Boolean, default: false },
  type: { type: String, enum: ['text', 'project_proposal'], default: 'text' },
  projectData: {
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
    name: String,
    description: String,
    deadline: String,
    teamMembers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'TeamMember' }]
  }
});

module.exports = mongoose.model('Message', messageSchema);