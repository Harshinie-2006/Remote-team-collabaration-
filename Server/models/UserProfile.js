const mongoose = require('mongoose');

const userProfileSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true },
  phone: { type: String, required: true },
  role: { type: String, required: true },
  bio: { type: String, required: true },
  avatar: String,
  initials: { type: String, required: true }
});

module.exports = mongoose.model('UserProfile', userProfileSchema);