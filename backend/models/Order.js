const mongoose = require('mongoose');

const MedicineItemSchema = new mongoose.Schema({
  medicineId:   { type: String, required: true },
  medicineName: { type: String, required: true },
  quantity:     { type: Number, required: true, min: 1 },
  price:        { type: Number, required: true },
  totalPrice:   { type: Number, required: true },
}, { _id: false });

const StatusHistorySchema = new mongoose.Schema({
  status:    { type: String, required: true },
  note:      { type: String, default: '' },
  timestamp: { type: Date, default: Date.now },
}, { _id: false });

const OrderSchema = new mongoose.Schema(
  {
    patientId:  { type: mongoose.Schema.Types.ObjectId, ref: 'User',     required: true },
    pharmacyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Pharmacy', required: true },
    riderId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Rider',    default: null },
    /** Patient’s preferred rider (must belong to this pharmacy); pharmacy may honor when assigning. */
    preferredRiderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Rider', default: null },
    riderType: { type: String, enum: ['pharmacy', 'independent'], default: 'pharmacy' },
    medicines:  { type: [MedicineItemSchema], required: true, validate: v => v.length > 0 },
    deliveryLocation: {
      type:        { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true }, // [longitude, latitude]
      address:     { type: String, default: '' },
    },
    totalAmount:   { type: Number, required: true, min: 0 },
    deliveryFee: { type: Number, default: 0 },
    paymentMethod: { type: String, enum: ['cod'], default: 'cod' },
    paymentStatus: { type: String, enum: ['pending', 'collected'], default: 'pending' },
    cashCollectedAmount: { type: Number, default: 0 },
    status: {
      type:    String,
      enum:    ['placed', 'accepted', 'assigned', 'on_the_way', 'reached', 'delivered', 'cancelled'],
      default: 'placed',
    },
    isRated:       { type: Boolean, default: false },
    statusHistory: { type: [StatusHistorySchema], default: [] },
  },
  { timestamps: true }
);

OrderSchema.index({ deliveryLocation: '2dsphere' });
OrderSchema.index({ patientId: 1, createdAt: -1 });
OrderSchema.index({ pharmacyId: 1, status: 1, createdAt: -1 });
OrderSchema.index({ riderId: 1, status: 1 });

module.exports = mongoose.model('Order', OrderSchema);
