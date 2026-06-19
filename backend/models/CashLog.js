const mongoose = require('mongoose');

const CashLogSchema = new mongoose.Schema(
  {
    riderId:         { type: mongoose.Schema.Types.ObjectId, ref: 'Rider',    required: true },
    orderId:         { type: mongoose.Schema.Types.ObjectId, ref: 'Order',    required: true },
    pharmacyId:      { type: mongoose.Schema.Types.ObjectId, ref: 'Pharmacy', required: true },
    amountCollected: { type: Number, required: true, min: 0 },
    amountSubmitted: { type: Number, default: 0 },
    isSettled:        { type: Boolean, default: false },
    collectedAt:      { type: Date, default: Date.now },
    settledAt:        { type: Date, default: null },
    riderSubmitted:   { type: Boolean, default: false },
    riderSubmittedAt: { type: Date, default: null },
    note:             { type: String, default: '' },
  },
  { timestamps: true }
);

CashLogSchema.index({ riderId: 1, isSettled: 1 });
CashLogSchema.index({ pharmacyId: 1, isSettled: 1, collectedAt: -1 });

module.exports = mongoose.model('CashLog', CashLogSchema);
