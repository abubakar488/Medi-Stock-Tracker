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
    const rider = await Rider.findOne({ _id: req.params.id, pharmacyId: req.user._id });
    if (!rider)
      return res.status(404).json({ success: false, message: 'Rider not found.' });

    const Order = require('../models/Order');
    const activeOrders = await Order.countDocuments({
      riderId: rider._id,
      status: { $in: ['assigned', 'on_the_way', 'reached'] },
    });
    if (activeOrders > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete rider. They have ${activeOrders} active order(s) in progress. Reassign or complete those orders first.`,
      });
    }

    await Rider.findByIdAndUpdate(rider._id, { isActive: false });
    res.json({ success: true, message: 'Rider deactivated successfully.' });
  } catch (err) { next(err); }
};

// ─── PATCH /api/rider/fcm-token ─────────────────────────────────────────────
exports.updateFcmToken = async (req, res, next) => {
  try {
    const { fcmToken } = req.body;

    if (!fcmToken || typeof fcmToken !== 'string' || !fcmToken.trim()) {
      return res.status(400).json({ success: false, message: 'fcmToken is required.' });
    }

    await Rider.findByIdAndUpdate(req.user._id, { fcmToken: fcmToken.trim() });

    res.json({ success: true, message: 'FCM token updated.' });
  } catch (err) { next(err); }
};

// ─── PATCH /api/rider/location ────────────────────────────────────────────────
exports.updateLocation = async (req, res, next) => {
  try {
    const { longitude, latitude } = req.body;
    const lng = Number(longitude);
    const lat = Number(latitude);

    if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
      return res.status(400).json({ success: false, message: 'longitude and latitude must be valid numbers.' });
    }

    await Rider.findByIdAndUpdate(req.user._id, {
      currentLocation: {
        type: 'Point',
        coordinates: [lng, lat],
      },
    });

    res.json({ success: true, message: 'Location updated.' });
  } catch (err) { next(err); }
};

// ─── POST /api/rider/deposit-receipt ──────────────────────────────────────────
exports.uploadDepositReceipt = async (req, res, next) => {
  try {
    if (req.user.employmentType !== 'independent') {
      return res.status(403).json({ success: false, message: 'Only independent riders can upload a deposit receipt.' });
    }

    if (!req.file?.path) {
      return res.status(400).json({ success: false, message: 'depositReceipt file is required.' });
    }

    await Rider.findByIdAndUpdate(req.user._id, {
      depositReceiptImage: req.file.path,
      depositPaid: false,
    });

    res.json({
      success: true,
      message: 'Deposit receipt uploaded.',
      depositReceiptImage: req.file.path,
    });
  } catch (err) { next(err); }
};

// ─── GET /api/rider/deposit-status ────────────────────────────────────────────
exports.getMyDepositStatus = async (req, res, next) => {
  try {
    const rider = await Rider.findById(req.user._id).select(
      'depositPaid securityDeposit depositReceiptImage employmentType'
    );

    if (!rider) {
      return res.status(404).json({ success: false, message: 'Rider not found.' });
    }

    const hasReceipt = !!(rider.depositReceiptImage && String(rider.depositReceiptImage).trim());

    res.json({
      success: true,
      depositPaid: rider.depositPaid,
      securityDeposit: rider.securityDeposit,
      hasReceipt,
      depositReceiptImage: rider.depositReceiptImage || '',
    });
  } catch (err) { next(err); }
};
