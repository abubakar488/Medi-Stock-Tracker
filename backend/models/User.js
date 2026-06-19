const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const UserSchema = new mongoose.Schema(
  {
    name:     { type: String, required: [true, 'Name is required'], trim: true },
    phone:    { type: String, required: [true, 'Phone is required'], unique: true, trim: true },
    email:    { type: String, unique: true, sparse: true, lowercase: true, trim: true },
    password: { type: String, required: [true, 'Password is required'], select: false, minlength: 6 },
    role:      { type: String, enum: ['patient', 'admin'], default: 'patient' },
    fcmToken:  { type: String, default: '', trim: true },
    googleUid: { type: String, trim: true, default: '', sparse: true, index: true },
  },
  { timestamps: true }
);

UserSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

UserSchema.methods.comparePassword = function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('User', UserSchema);
