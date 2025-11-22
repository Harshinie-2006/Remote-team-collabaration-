const mongoose = require('mongoose');

const teamInvitationSchema = new mongoose.Schema({
  email: { type: String, required: true },
  inviterName: { type: String, required: true },
  inviterEmail: { type: String, required: true },
  tenantId: { type: String, required: true },
  projectIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Project' }],
  projectSnapshots: [{
    name: String,
    description: String,
    deadline: String,
    status: String,
    progress: Number
  }],
  memberData: {
    name: String,
    role: String,
    department: String,
    location: String,
    skills: String,
    phone: String
  },
  token: { type: String, required: true, unique: true },
  status: { 
    type: String, 
    enum: ['pending', 'accepted', 'rejected', 'expired'], 
    default: 'pending' 
  },
  expiresAt: { type: Date, required: true },
  acceptedAt: Date,
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('TeamInvitation', teamInvitationSchema);