const Rider = require('../models/Rider');
const bcrypt = require('bcryptjs');

// ─── POST /api/rider  (pharmacy adds a rider) ─────────────────────────────────
exports.addRider = async (req, res, next) => {
  try {
    const { name, phone, cnic, password } = req.body;

    if (!name || !phone || !cnic || !password)
      return res.status(400).json({ success: false, message: 'All fields (name, phone, cnic, password) are required.' });

    const exists = await Rider.findOne({ phone });
    if (exists)
      return res.status(400).json({ success: false, message: 'A rider with this phone number already exists.' });

    const rider = await Rider.create({
      name,
      phone,
      cnic,
      password,
      pharmacyId:     req.user._id,
      employmentType: 'pharmacy',
      isApproved:     true,
      phoneVerified:  true,
    });

    res.status(201).json({
      success: true,
      rider: { id: rider._id, name: rider.name, phone: rider.phone, cnic: rider.cnic, isActive: rider.isActive },
    });
  } catch (err) { next(err); }
};

// ─── GET /api/rider ───────────────────────────────────────────────────────────
exports.getPharmacyRiders = async (req, res, next) => {
  try {
    const riders = await Rider.find({ pharmacyId: req.user._id })
      .select('-password')
      .sort({ createdAt: -1 });
    res.json({ success: true, count: riders.length, riders });
  } catch (err) { next(err); }
};

// ─── PUT /api/rider/:id ───────────────────────────────────────────────────────
exports.updateRider = async (req, res, next) => {
  try {
    const { name, phone, cnic, isActive, password } = req.body;

    const rider = await Rider.findOne({ _id: req.params.id, pharmacyId: req.user._id });
    if (!rider)
      return res.status(404).json({ success: false, message: 'Rider not found in your pharmacy.' });

    if (name     !== undefined) rider.name     = name;
    if (phone    !== undefined) rider.phone    = phone;
    if (cnic     !== undefined) rider.cnic     = cnic;
    if (isActive !== undefined) rider.isActive = isActive;
    if (password)               rider.password = password; // pre-save hook hashes it

    await rider.save();
    const updated = await Rider.findById(rider._id).select('-password');
    res.json({ success: true, rider: updated });
  } catch (err) { next(err); }
};

// ─── DELETE /api/rider/:id ────────────────────────────────────────────────────
exports.deleteRider = async (req, res, next) => {
  try {
    const rider = await Rider.findOneAndDelete({ _id: req.params.id, pharmacyId: req.user._id });
    if (!rider)
      return res.status(404).json({ success: false, message: 'Rider not found.' });
    res.json({ success: true, message: 'Rider deleted successfully.' });
  } catch (err) { next(err); }
};
