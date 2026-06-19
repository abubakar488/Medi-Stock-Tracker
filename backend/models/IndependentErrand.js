const mongoose = require('mongoose');

const LocationSchema = new mongoose.Schema({
  type:        { type: String, enum: ['Point'], default: 'Point' },
  coordinates: { type: [Number], required: true },
  address:     { type: String, default: '' },
}, { _id: false });

const IndependentErrandSchema = new mongoose.Schema(
  {
    patientId:  { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    riderId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Rider', required: true },
    orderId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null },
    pharmacyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Pharmacy', default: null },

    jobType: {
      type: String,
      enum: ['medicine_pickup', 'general_errand'],
      default: 'general_errand',
    },
    title:        { type: String, trim: true, default: '' },
    instructions: { type: String, trim: true, required: true, maxlength: 2000 },

    pickupLocation:   { type: LocationSchema, required: true },
    deliveryLocation: { type: LocationSchema, required: true },

    itemAmount:    { type: Number, default: 0, min: 0 },
    deliveryFee:   { type: Number, required: true, min: 0 },
    cashToCollect: { type: Number, required: true, min: 0 },
    paymentMethod: { type: String, enum: ['cod'], default: 'cod' },
    distanceKm:    { type: Number, default: 0 },

    status: {
      type: String,
      enum: ['pending', 'accepted', 'picking_up', 'on_the_way', 'reached', 'completed', 'cancelled'],
      default: 'pending',
    },
    statusHistory: [{
      status:    { type: String, required: true },
      note:      { type: String, default: '' },
      timestamp: { type: Date, default: Date.now },
    }],
  },
  { timestamps: true }
);

IndependentErrandSchema.index({ patientId: 1, createdAt: -1 });
IndependentErrandSchema.index({ riderId: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('IndependentErrand', IndependentErrandSchema);
