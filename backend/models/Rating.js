const mongoose = require('mongoose');

const RatingSchema = new mongoose.Schema(
  {
    orderId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Order',    required: true, unique: true },
    patientId:  { type: mongoose.Schema.Types.ObjectId, ref: 'User',     required: true },
    pharmacyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Pharmacy', required: true },
    rating:     { type: Number, required: true, min: 1, max: 5 },
    review:     { type: String, maxlength: 500, default: '' },
    riderId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Rider', default: null },
    riderRating:{ type: Number, default: undefined },
  },
  { timestamps: true }
);

RatingSchema.index({ pharmacyId: 1, createdAt: -1 });

module.exports = mongoose.model('Rating', RatingSchema);
