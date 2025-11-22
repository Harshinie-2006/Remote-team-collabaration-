const mongoose = require('mongoose');

const fileSchema = new mongoose.Schema({
  name: { type: String, required: true },
  type: { type: String, required: true },
  size: { type: String, required: true },
  project: { type: String, required: true },
  uploadedBy: {
    name: { type: String, required: true },
    initials: { type: String, required: true }
  },
  uploadDate: { type: String, default: new Date().toLocaleString() },
  url: String
});

module.exports = mongoose.model('File', fileSchema);