const mongoose = require('mongoose');

const commandSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true
  },
  command: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    required: true
  },
  category: {
    type: String,
    required: true,
    enum: ['Docker', 'Git', 'Linux', 'Other'],
    default: 'Other'
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('Command', commandSchema);
