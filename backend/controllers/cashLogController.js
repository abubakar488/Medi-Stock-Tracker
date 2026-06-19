const mongoose = require('mongoose');
const CashLog = require('../models/CashLog');
const Order = require('../models/Order');
const Rider = require('../models/Rider');

function getDayBounds(dateInput) {
  const base = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(base.getTime())) return null;
  const start = new Date(base);
  start.setHours(0, 0, 0, 0);
  const end = new Date(base);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

function parseAmount(val) {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function idsMatch(a, b) {
  return String(a) === String(b);
}

// ─── PATCH /api/cashlog/order/:orderId/collect ───────────────────────────────
exports.markCashCollected = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const { amountCollected } = req.body;

    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      return res.status(400).json({ success: false, message: 'Invalid order id.' });
    }

    const amount = parseAmount(amountCollected);
    if (amount === null) {
      return res.status(400).json({ success: false, message: 'amountCollected must be a number ≥ 0.' });
    }

    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }
    if (order.status !== 'delivered') {
      return res.status(400).json({ success: false, message: 'Cash can only be recorded for delivered orders.' });
    }
    if (!order.riderId || !idsMatch(order.riderId, req.user._id)) {
      return res.status(403).json({ success: false, message: 'You are not assigned to this order.' });
    }

    const existing = await CashLog.findOne({ orderId: order._id });
    if (existing && order.paymentStatus === 'collected') {
      return res.status(400).json({ success: false, message: 'Cash has already been recorded for this order.' });
    }

    let cashLog;
    if (existing) {
      existing.amountCollected = amount;
      await existing.save();
      cashLog = existing;
    } else {
      cashLog = await CashLog.create({
        riderId: req.user._id,
        orderId: order._id,
        pharmacyId: order.pharmacyId,
        amountCollected: amount,
      });
    }

    await Order.findByIdAndUpdate(order._id, {
      paymentStatus: 'collected',
      cashCollectedAmount: amount,
    });

    const deliveryFee = Number(order.deliveryFee) || 0;
    if (deliveryFee > 0 && order.riderType === 'independent') {
      await Rider.findByIdAndUpdate(req.user._id, { $inc: { walletBalance: deliveryFee } });
    }

    res.json({ success: true, cashLog });
  } catch (err) { next(err); }
};

// ─── GET /api/cashlog/pharmacy/summary ───────────────────────────────────────
exports.getPharmacySummary = async (req, res, next) => {
  try {
    const bounds = getDayBounds(req.query.date);
    if (!bounds) {
      return res.status(400).json({ success: false, message: 'Invalid date query parameter.' });
    }

    const pharmacyId = req.user._id;
    const { start, end } = bounds;
    const dayFilter = { pharmacyId, collectedAt: { $gte: start, $lte: end } };

    const [dayAgg, unsettledCount, logs] = await Promise.all([
      CashLog.aggregate([
        { $match: dayFilter },
        {
          $group: {
            _id: null,
            totalCollected: { $sum: '$amountCollected' },
            totalSubmitted: { $sum: '$amountSubmitted' },
          },
        },
      ]),
      CashLog.countDocuments({ pharmacyId, isSettled: false }),
      CashLog.find({ pharmacyId, isSettled: false })
        .populate('riderId', 'name')
        .populate('orderId', '_id')
        .sort({ collectedAt: -1 })
        .lean(),
    ]);

    const totals = dayAgg[0] || { totalCollected: 0, totalSubmitted: 0 };
    const totalCollected = totals.totalCollected || 0;
    const totalSubmitted = totals.totalSubmitted || 0;

    res.json({
      success: true,
      date: start.toISOString().slice(0, 10),
      totalCollected,
      totalSubmitted,
      pendingAmount: totalCollected - totalSubmitted,
      unsettledCount,
      logs: logs.map((log) => ({
        _id: log._id,
        orderId: log.orderId?._id || log.orderId,
        riderName: log.riderId?.name || '',
        amountCollected: log.amountCollected,
        amountSubmitted: log.amountSubmitted,
        collectedAt: log.collectedAt,
      })),
    });
  } catch (err) { next(err); }
};

// ─── PATCH /api/cashlog/:id/settle ───────────────────────────────────────────
exports.settleLog = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { amountSubmitted } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid cash log id.' });
    }

    const amount = parseAmount(amountSubmitted);
    if (amount === null) {
      return res.status(400).json({ success: false, message: 'amountSubmitted must be a number ≥ 0.' });
    }

    const cashLog = await CashLog.findOne({ _id: id, pharmacyId: req.user._id });
    if (!cashLog) {
      return res.status(404).json({ success: false, message: 'Cash log not found.' });
    }
    if (cashLog.isSettled) {
      return res.status(400).json({ success: false, message: 'This cash log is already settled.' });
    }

    cashLog.amountSubmitted = amount;
    cashLog.isSettled = true;
    cashLog.settledAt = new Date();
    await cashLog.save();

    res.json({ success: true, cashLog });
  } catch (err) { next(err); }
};

// ─── GET /api/cashlog/rider/mine ─────────────────────────────────────────────
exports.getRiderLogs = async (req, res, next) => {
  try {
    const since = new Date();
    since.setDate(since.getDate() - 30);

    const logs = await CashLog.find({
      riderId: req.user._id,
      collectedAt: { $gte: since },
    })
      .select('orderId amountCollected amountSubmitted isSettled collectedAt')
      .sort({ collectedAt: -1 })
      .lean();

    res.json({ success: true, count: logs.length, logs });
  } catch (err) { next(err); }
};

// ─── PATCH /api/cashlog/:id/rider-submit ─────────────────────────────────────
exports.riderMarkSubmitted = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id))
      return res.status(400).json({ success: false, message: 'Invalid cash log id.' });

    const cashLog = await CashLog.findOne({ _id: id, riderId: req.user._id });
    if (!cashLog)
      return res.status(404).json({ success: false, message: 'Cash log not found.' });
    if (cashLog.isSettled)
      return res.status(400).json({ success: false, message: 'Already settled by pharmacy.' });
    if (cashLog.riderSubmitted)
      return res.status(400).json({ success: false, message: 'Already marked as submitted.' });

    cashLog.riderSubmitted   = true;
    cashLog.riderSubmittedAt = new Date();
    await cashLog.save();

    res.json({ success: true, cashLog });
  } catch (err) { next(err); }
};

// ─── GET /api/cashlog/pharmacy/riders ────────────────────────────────────────
exports.getPharmacyRidersSummary = async (req, res, next) => {
  try {
    const pharmacyId = req.user._id;
    const Rider = require('../models/Rider');

    // Per-rider aggregation
    const agg = await CashLog.aggregate([
      { $match: { pharmacyId: new mongoose.Types.ObjectId(String(pharmacyId)) } },
      {
        $group: {
          _id:            '$riderId',
          totalCollected: { $sum: '$amountCollected' },
          totalSettled:   { $sum: { $cond: ['$isSettled', '$amountSubmitted', 0] } },
          totalOrders:    { $sum: 1 },
          pendingCount:   { $sum: { $cond: ['$isSettled', 0, 1] } },
        },
      },
    ]);

    // Populate rider info
    const riderIds  = agg.map(a => a._id).filter(Boolean);
    const riderDocs = await Rider.find({ _id: { $in: riderIds } })
      .select('name phone averageRiderRating riderRatingCount')
      .lean();
    const riderMap  = Object.fromEntries(riderDocs.map(r => [String(r._id), r]));

    const riders = agg.map(a => {
      const r = riderMap[String(a._id)] || {};
      return {
        riderId:            String(a._id),
        riderName:          r.name  || 'Unknown',
        riderPhone:         r.phone || '',
        averageRiderRating: r.averageRiderRating || 0,
        riderRatingCount:   r.riderRatingCount   || 0,
        totalCollected:     a.totalCollected || 0,
        totalSettled:       a.totalSettled   || 0,
        pendingAmount:      (a.totalCollected || 0) - (a.totalSettled || 0),
        totalOrders:        a.totalOrders    || 0,
        pendingCount:       a.pendingCount   || 0,
      };
    });

    // Fetch all unsettled logs for this pharmacy
    const unsettledDocs = await CashLog.find({ pharmacyId, isSettled: false })
      .populate('riderId', 'name')
      .populate('orderId', '_id')
      .sort({ collectedAt: -1 })
      .lean();

    const unsettledLogs = unsettledDocs.map(log => ({
      _id:             log._id,
      riderId:         String(log.riderId?._id || log.riderId),
      orderId:         log.orderId?._id || log.orderId,
      riderName:       log.riderId?.name || '',
      amountCollected: log.amountCollected,
      amountSubmitted: log.amountSubmitted,
      riderSubmitted:  log.riderSubmitted || false,
      collectedAt:     log.collectedAt,
    }));

    res.json({ success: true, riders, unsettledLogs });
  } catch (err) { next(err); }
};

// ─── GET /api/cashlog/admin/summary ──────────────────────────────────────────
exports.getAdminSummary = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.pharmacyId) {
      if (!mongoose.Types.ObjectId.isValid(req.query.pharmacyId)) {
        return res.status(400).json({ success: false, message: 'Invalid pharmacyId.' });
      }
      filter.pharmacyId = req.query.pharmacyId;
    }
    if (req.query.riderId) {
      if (!mongoose.Types.ObjectId.isValid(req.query.riderId)) {
        return res.status(400).json({ success: false, message: 'Invalid riderId.' });
      }
      filter.riderId = req.query.riderId;
    }

    if (req.query.startDate || req.query.endDate) {
      filter.collectedAt = {};
      if (req.query.startDate) {
        const start = new Date(req.query.startDate);
        if (Number.isNaN(start.getTime())) {
          return res.status(400).json({ success: false, message: 'Invalid startDate.' });
        }
        start.setHours(0, 0, 0, 0);
        filter.collectedAt.$gte = start;
      }
      if (req.query.endDate) {
        const end = new Date(req.query.endDate);
        if (Number.isNaN(end.getTime())) {
          return res.status(400).json({ success: false, message: 'Invalid endDate.' });
        }
        end.setHours(23, 59, 59, 999);
        filter.collectedAt.$lte = end;
      }
    }

    const [agg] = await CashLog.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          totalCollected: { $sum: '$amountCollected' },
          totalSettled: { $sum: '$amountSubmitted' },
        },
      },
    ]);

    const totalCollected = agg?.totalCollected || 0;
    const totalSettled = agg?.totalSettled || 0;

    res.json({
      success: true,
      totalCollected,
      totalSettled,
      totalPending: totalCollected - totalSettled,
    });
  } catch (err) { next(err); }
};
