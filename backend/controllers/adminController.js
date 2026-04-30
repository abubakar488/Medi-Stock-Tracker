const Pharmacy = require('../models/Pharmacy');
const Order    = require('../models/Order');
const Rider    = require('../models/Rider');
const User     = require('../models/User');

// ─── GET /api/admin/dashboard ─────────────────────────────────────────────────
exports.getDashboardStats = async (req, res, next) => {
  try {
    const [
      totalPharmacies,
      approvedPharmacies,
      pendingPharmacies,
      rejectedPharmacies,
      totalOrders,
      deliveredOrders,
      totalPatients,
      totalRiders,
    ] = await Promise.all([
      Pharmacy.countDocuments(),
      Pharmacy.countDocuments({ status: 'approved' }),
      Pharmacy.countDocuments({ status: 'unverified' }),
      Pharmacy.countDocuments({ status: 'rejected' }),
      Order.countDocuments(),
      Order.countDocuments({ status: 'delivered' }),
      User.countDocuments({ role: 'patient' }),
      Rider.countDocuments(),
    ]);

    res.json({
      success: true,
      stats: {
        totalPharmacies,
        approvedPharmacies,
        pendingPharmacies,
        rejectedPharmacies,
        totalOrders,
        deliveredOrders,
        totalPatients,
        totalRiders,
      },
    });
  } catch (err) { next(err); }
};

// ─── GET /api/admin/pharmacies?status=unverified ──────────────────────────────
exports.getAllPharmacies = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;

    const pharmacies = await Pharmacy.find(filter)
      .select('-dbConnectionUrl -password')
      .sort({ createdAt: -1 });

    res.json({ success: true, count: pharmacies.length, pharmacies });
  } catch (err) { next(err); }
};

// ─── GET /api/admin/pharmacy/:id ──────────────────────────────────────────────
exports.getPharmacyById = async (req, res, next) => {
  try {
    const pharmacy = await Pharmacy.findById(req.params.id)
      .select('-dbConnectionUrl -password');
    if (!pharmacy)
      return res.status(404).json({ success: false, message: 'Pharmacy not found.' });
    res.json({ success: true, pharmacy });
  } catch (err) { next(err); }
};

// ─── PUT /api/admin/pharmacy/:id/approve ──────────────────────────────────────
exports.approvePharmacy = async (req, res, next) => {
  try {
    const pharmacy = await Pharmacy.findByIdAndUpdate(
      req.params.id,
      { status: 'approved', rejectionReason: null },
      { new: true }
    ).select('-dbConnectionUrl -password');

    if (!pharmacy)
      return res.status(404).json({ success: false, message: 'Pharmacy not found.' });

    res.json({ success: true, message: 'Pharmacy approved successfully.', pharmacy });
  } catch (err) { next(err); }
};

// ─── PUT /api/admin/pharmacy/:id/reject ───────────────────────────────────────
exports.rejectPharmacy = async (req, res, next) => {
  try {
    const { reason } = req.body;
    const pharmacy = await Pharmacy.findByIdAndUpdate(
      req.params.id,
      { status: 'rejected', rejectionReason: reason || 'Not specified.' },
      { new: true }
    ).select('-dbConnectionUrl -password');

    if (!pharmacy)
      return res.status(404).json({ success: false, message: 'Pharmacy not found.' });

    res.json({ success: true, message: 'Pharmacy rejected.', pharmacy });
  } catch (err) { next(err); }
};

// ─── GET /api/admin/orders ────────────────────────────────────────────────────
exports.getAllOrders = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;

    const orders = await Order.find(filter)
      .populate('patientId',  'name phone')
      .populate('pharmacyId', 'pharmacyName')
      .populate('riderId',    'name phone')
      .sort({ createdAt: -1 })
      .limit(100);

    res.json({ success: true, count: orders.length, orders });
  } catch (err) { next(err); }
};

// ─── GET /api/admin/riders?employmentType=independent&isApproved=false ───────
exports.getRiders = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.employmentType) filter.employmentType = req.query.employmentType;
    if (req.query.isApproved !== undefined && req.query.isApproved !== '') {
      filter.isApproved = req.query.isApproved === 'true';
    }

    const riders = await Rider.find(filter)
      .select('-password')
      .populate('pharmacyId', 'pharmacyName')
      .sort({ createdAt: -1 });

    res.json({ success: true, count: riders.length, riders });
  } catch (err) { next(err); }
};

// ─── PUT /api/admin/rider/:id/approve ─────────────────────────────────────────
exports.approveRider = async (req, res, next) => {
  try {
    const rider = await Rider.findOneAndUpdate(
      { _id: req.params.id, employmentType: 'independent' },
      { isApproved: true, rejectionReason: '' },
      { new: true }
    ).select('-password');

    if (!rider)
      return res.status(404).json({ success: false, message: 'Independent rider not found.' });

    res.json({ success: true, message: 'Rider approved.', rider });
  } catch (err) { next(err); }
};

// ─── PUT /api/admin/rider/:id/reject ──────────────────────────────────────────
exports.rejectRider = async (req, res, next) => {
  try {
    const { reason } = req.body;
    const rider = await Rider.findOneAndUpdate(
      { _id: req.params.id, employmentType: 'independent' },
      {
        isApproved:      false,
        rejectionReason: reason || 'Not specified.',
        isActive:        false,
      },
      { new: true }
    ).select('-password');

    if (!rider)
      return res.status(404).json({ success: false, message: 'Independent rider not found.' });

    res.json({ success: true, message: 'Rider registration rejected.', rider });
  } catch (err) { next(err); }
};
