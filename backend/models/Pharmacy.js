const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const PharmacySchema = new mongoose.Schema(
  {
    pharmacyName:       { type: String, required: [true, 'Pharmacy name is required'], trim: true },
    ownerName:          { type: String, required: [true, 'Owner name is required'], trim: true },
    address:            { type: String, required: [true, 'Address is required'] },
    email:              { type: String, required: [true, 'Email is required'], unique: true, lowercase: true, trim: true },
    contactNumber:      { type: String, required: [true, 'Contact number is required'] },
    licenseNumber:      { type: String, required: [true, 'License number is required'], unique: true },
    licenseCertificate: { type: String, required: [true, 'License certificate is required'] },
    location: {
      type:        { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: [true, 'Location coordinates are required'] },
                   // [longitude, latitude]
    },

    // ── Inventory / API Configuration ──────────────────────────────────────────
    // inventoryType:
    //   'api'     → Pharmacy has their own API. We fetch via apiUrl + apiType adapter.
    //   'hosted'  → No API. Pharmacy manages inventory directly in OUR database.
    inventoryType: {
      type:    String,
      enum:    ['api', 'hosted'],
      default: 'hosted',
    },

    // Only used when inventoryType === 'api'
    apiUrl: {
      type: String,
      default: null,
    },
    // Which adapter/mapping function to use for this pharmacy's API response format
    apiType: {
      type:    String,
      enum:    ['standard', 'pharmacyA', 'pharmacyB', 'custom'],
      default: 'standard',
    },

    password:        { type: String, required: [true, 'Password is required'], select: false, minlength: 6 },
    status:          { type: String, enum: ['unverified', 'approved', 'rejected'], default: 'unverified' },
    rejectionReason: { type: String },
    averageRating:   { type: Number, default: 0, min: 0, max: 5 },
    totalRatings:    { type: Number, default: 0 },
  },
  { timestamps: true }
);

PharmacySchema.index({ location: '2dsphere' });

PharmacySchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

PharmacySchema.methods.comparePassword = function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('Pharmacy', PharmacySchema);
