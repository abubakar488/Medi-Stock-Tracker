const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const RiderSchema = new mongoose.Schema(
  {
    name:        { type: String, required: [true, 'Rider name is required'], trim: true },
    phone:       { type: String, required: [true, 'Phone is required'], trim: true, unique: true },
    email:       { type: String, trim: true, default: '' },
    cnic:        { type: String, required: [true, 'CNIC is required'], trim: true },
    password:    { type: String, required: [true, 'Password is required'], select: false, minlength: 6 },

    /** Pharmacy-employed rider has a pharmacy; independent riders register without one. */
    pharmacyId:       { type: mongoose.Schema.Types.ObjectId, ref: 'Pharmacy', default: null },
    employmentType:   { type: String, enum: ['pharmacy', 'independent'], default: 'pharmacy' },

    address:                      { type: String, trim: true, default: '' },
    city:                         { type: String, trim: true, default: '' },
    drivingLicenseNumber:         { type: String, trim: true, default: '' },
    vehicleRegistrationNumber:    { type: String, trim: true, default: '' },
    licenseCertificate:         { type: String, default: '' },
    cnicDocument:                 { type: String, default: '' },

    firebaseUid: { type: String, trim: true, default: '' },
    googleUid:   { type: String, trim: true, default: '' },

    phoneVerified: { type: Boolean, default: false },
    /** Independent riders must be approved by admin before login / protected APIs. */
    isApproved:       { type: Boolean, default: true },
    rejectionReason:  { type: String, trim: true, default: '' },
    isActive:         { type: Boolean, default: true },

    /** Rolling average from patient “rider” stars on delivered orders (updated by rating API). */
    averageRiderRating: { type: Number, default: 0, min: 0, max: 5 },
    riderRatingCount:   { type: Number, default: 0, min: 0 },

    currentLocation: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], default: [0, 0] },
    },
    fcmToken: { type: String, default: '' },
    securityDeposit: { type: Number, default: 0 },
    depositPaid: { type: Boolean, default: false },
    depositReceiptImage: { type: String, default: '' },
    bikeImage:              { type: String, default: '' },
    securityFeeScreenshot:  { type: String, default: '' },
    totalDeliveries: { type: Number, default: 0 },
    walletBalance: { type: Number, default: 0 },
  },
  { timestamps: true }
);

RiderSchema.pre('validate', function riderContext(next) {
  const type = this.employmentType || 'pharmacy';
  if (type === 'pharmacy' && !this.pharmacyId) {
    this.invalidate('pharmacyId', 'Pharmacy is required for pharmacy riders.');
  }
  if (type === 'independent') {
    if (!this.licenseCertificate)
      this.invalidate('licenseCertificate', 'Driving license document is required.');
    if (!this.cnicDocument)
      this.invalidate('cnicDocument', 'CNIC document is required.');
  }
  next();
});

RiderSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

RiderSchema.methods.comparePassword = function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

RiderSchema.index({ currentLocation: '2dsphere' });

module.exports = mongoose.model('Rider', RiderSchema);
