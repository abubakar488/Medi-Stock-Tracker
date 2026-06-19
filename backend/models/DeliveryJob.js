const mongoose = require('mongoose');

const DeliveryJobSchema = new mongoose.Schema(
  {
    patientId:   { type: mongoose.Schema.Types.ObjectId, ref: 'User',     required: true },
    pharmacyId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Pharmacy', required: true },
    orderId:     { type: mongoose.Schema.Types.ObjectId, ref: 'Order',    required: true },
    riderId:     { type: mongoose.Schema.Types.ObjectId, ref: 'Rider',    default: null },

    pickupLocation: {
      type:        { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true },
      address:     { type: String, default: '' },
    },
    deliveryLocation: {
      type:        { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true },
      address:     { type: String, default: '' },
    },

    distanceKm:    { type: Number, default: 0 },
    deliveryFee:   { type: Number, required: true },
    cashToCollect: { type: Number, required: true },

    status: {
      type:    String,
      enum:    ['pending', 'accepted', 'rejected', 'expired', 'completed'],
      default: 'pending',
    },

    notifiedRiders: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Rider' }],
    expiresAt:      { type: Date },
  },
  { timestamps: true }
);

DeliveryJobSchema.index({ status: 1, expiresAt: 1 });
DeliveryJobSchema.index({ patientId: 1, createdAt: -1 });
DeliveryJobSchema.index({ pickupLocation: '2dsphere' });

module.exports = mongoose.model('DeliveryJob', DeliveryJobSchema);
