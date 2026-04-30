const mongoose = require('mongoose');

/** In-order chat between patient and assigned rider (REST + polling; no Firebase client required). */
const OrderMessageSchema = new mongoose.Schema(
  {
    orderId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    senderRole: { type: String, enum: ['patient', 'rider'], required: true },
    senderId:   { type: mongoose.Schema.Types.ObjectId, required: true },
    text:       { type: String, required: true, trim: true, maxlength: 2000 },
  },
  { timestamps: true }
);

OrderMessageSchema.index({ orderId: 1, createdAt: 1 });

module.exports = mongoose.model('OrderMessage', OrderMessageSchema);
