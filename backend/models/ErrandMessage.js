const mongoose = require('mongoose');

const ErrandMessageSchema = new mongoose.Schema(
  {
    errandId:   { type: mongoose.Schema.Types.ObjectId, ref: 'IndependentErrand', required: true, index: true },
    senderRole: { type: String, enum: ['patient', 'rider'], required: true },
    senderId:   { type: mongoose.Schema.Types.ObjectId, required: true },
    text:       { type: String, required: true, trim: true, maxlength: 2000 },
  },
  { timestamps: true }
);

ErrandMessageSchema.index({ errandId: 1, createdAt: 1 });

module.exports = mongoose.model('ErrandMessage', ErrandMessageSchema);
