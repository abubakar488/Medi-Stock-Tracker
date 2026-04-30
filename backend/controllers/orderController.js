const Order           = require('../models/Order');
const Pharmacy        = require('../models/Pharmacy');
const HostedInventory = require('../models/HostedInventory');
const Rider           = require('../models/Rider');

// Valid status transitions (forward fulfilment — pharmacy / rider)
const TRANSITIONS = {
  placed:     ['accepted'],
  accepted:   ['assigned'],
  assigned:   ['on_the_way'],
  on_the_way: ['reached'],
  reached:    ['delivered'],
};

/** Patient may cancel before rider is involved */
const PATIENT_CANCEL_STATUSES = ['placed', 'accepted'];

/** Pharmacy may cancel before delivery is in progress */
const PHARMACY_CANCEL_STATUSES = ['placed', 'accepted', 'assigned'];

function orderPartyIds(order) {
  const patientId = order.patientId?._id?.toString?.() || order.patientId?.toString?.() || String(order.patientId);
  const pharmacyId = order.pharmacyId?._id?.toString?.() || order.pharmacyId?.toString?.() || String(order.pharmacyId);
  const riderId = order.riderId?._id?.toString?.() || order.riderId?.toString?.() || (order.riderId ? String(order.riderId) : null);
  return { patientId, pharmacyId, riderId };
}

/**
 * If populate('riderId') finds no Rider document, Mongoose clears riderId to null and the raw
 * assignment id is lost in the JSON. Re-load riderId from the order document so independent
 * riders (and any assigned rider) still appear for rating and chat.
 */
async function ensureRiderAttached(orderDoc) {
  if (!orderDoc) return orderDoc;
  if (orderDoc.riderId != null) return orderDoc;
  const raw = await Order.findById(orderDoc._id).select('riderId').lean();
  if (!raw?.riderId) return orderDoc;
  const rider = await Rider.findById(raw.riderId).select('name phone');
  orderDoc.riderId = rider || { _id: raw.riderId };
  return orderDoc;
}

// ─── GET /api/order/suggested-riders?pharmacyId= ─────────────────────────────
exports.getSuggestedRiders = async (req, res, next) => {
  try {
    const pharmacyId = req.query.pharmacyId;
    if (!pharmacyId) return res.status(400).json({ success: false, message: 'pharmacyId query parameter is required.' });

    const pharmacy = await Pharmacy.findOne({ _id: pharmacyId, status: 'approved' }).select('_id');
    if (!pharmacy) return res.status(404).json({ success: false, message: 'Pharmacy not found or not approved.' });

    const riders = await Rider.find({
      pharmacyId,
      employmentType: 'pharmacy',
      isActive:       true,
      isApproved:     true,
    })
      .select('name phone averageRiderRating riderRatingCount')
      .sort({ averageRiderRating: -1, riderRatingCount: -1, name: 1 })
      .lean();

    res.json({ success: true, count: riders.length, riders });
  } catch (err) { next(err); }
};

// ─── POST /api/order ──────────────────────────────────────────────────────────
exports.placeOrder = async (req, res, next) => {
  try {
    const { pharmacyId, medicines, deliveryLocation, preferredRiderId } = req.body;

    if (!pharmacyId || !medicines?.length || !deliveryLocation)
      return res.status(400).json({ success: false, message: 'pharmacyId, medicines and deliveryLocation are required.' });

    const pharmacy = await Pharmacy.findOne({ _id: pharmacyId, status: 'approved' });
    if (!pharmacy)
      return res.status(404).json({ success: false, message: 'Pharmacy not found or not approved.' });

    let preferred = null;
    if (preferredRiderId) {
      const r = await Rider.findOne({
        _id:             preferredRiderId,
        pharmacyId,
        employmentType:  'pharmacy',
        isActive:        true,
        isApproved:      true,
      }).select('_id');
      if (!r) {
        return res.status(400).json({
          success: false,
          message: 'Preferred rider is not available for this pharmacy. Pick another rider or clear your selection.',
        });
      }
      preferred = r._id;
    }

    const totalAmount = medicines.reduce((sum, m) => sum + (m.totalPrice || 0), 0);

    const historyNote = preferred
      ? 'Order placed by patient (preferred rider selected).'
      : 'Order placed by patient.';

    const order = await Order.create({
      patientId:        req.user._id,
      pharmacyId,
      medicines,
      deliveryLocation,
      totalAmount,
      preferredRiderId: preferred,
      status:           'placed',
      statusHistory:    [{ status: 'placed', note: historyNote }],
    });

    const populated = await Order.findById(order._id)
      .populate('pharmacyId', 'pharmacyName address contactNumber')
      .populate('preferredRiderId', 'name phone averageRiderRating riderRatingCount');

    res.status(201).json({ success: true, order: populated });
  } catch (err) { next(err); }
};

// ─── GET /api/order/patient ───────────────────────────────────────────────────
exports.getPatientOrders = async (req, res, next) => {
  try {
    const orders = await Order.find({ patientId: req.user._id })
      .populate('pharmacyId', 'pharmacyName address contactNumber')
      .populate('riderId',    'name phone')
      .populate('preferredRiderId', 'name phone averageRiderRating riderRatingCount')
      .sort({ createdAt: -1 });
    for (const o of orders) {
      await ensureRiderAttached(o);
    }
    res.json({ success: true, count: orders.length, orders });
  } catch (err) { next(err); }
};

// ─── GET /api/order/pharmacy?status=placed ────────────────────────────────────
exports.getPharmacyOrders = async (req, res, next) => {
  try {
    const filter = { pharmacyId: req.user._id };
    if (req.query.status) filter.status = req.query.status;

    const orders = await Order.find(filter)
      .populate('patientId', 'name phone')
      .populate('riderId',   'name phone')
      .populate('preferredRiderId', 'name phone averageRiderRating riderRatingCount')
      .sort({ createdAt: -1 });
    res.json({ success: true, count: orders.length, orders });
  } catch (err) { next(err); }
};

// ─── GET /api/order/rider ─────────────────────────────────────────────────────
exports.getRiderOrders = async (req, res, next) => {
  try {
    const orders = await Order.find({
      riderId: req.user._id,
      status:  { $in: ['assigned', 'on_the_way'] },
    })
      .populate('patientId',  'name phone')
      .populate('pharmacyId', 'pharmacyName address')
      .sort({ createdAt: -1 });
    res.json({ success: true, count: orders.length, orders });
  } catch (err) { next(err); }
};

// ─── GET /api/order/:id ───────────────────────────────────────────────────────
exports.getOrderById = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate('patientId',  'name phone')
      .populate('pharmacyId', 'pharmacyName address contactNumber location')
      .populate('riderId',    'name phone')
      .populate('preferredRiderId', 'name phone averageRiderRating riderRatingCount');

    if (!order)
      return res.status(404).json({ success: false, message: 'Order not found.' });

    await ensureRiderAttached(order);

    const role = req.user.role;
    const { patientId, pharmacyId, riderId } = orderPartyIds(order);
    const uid = req.user._id.toString();

    if (role !== 'admin') {
      if (role === 'patient' && patientId !== uid) {
        return res.status(403).json({ success: false, message: 'You can only view your own orders.' });
      }
      if (role === 'pharmacy' && pharmacyId !== uid) {
        return res.status(403).json({ success: false, message: 'You can only view orders for your pharmacy.' });
      }
      if (role === 'rider' && (!riderId || riderId !== uid)) {
        return res.status(403).json({ success: false, message: 'You can only view orders assigned to you.' });
      }
    }

    res.json({ success: true, order });
  } catch (err) { next(err); }
};

// ─── PUT /api/order/:id/status ────────────────────────────────────────────────
exports.updateStatus = async (req, res, next) => {
  try {
    const { status, riderId, note } = req.body;
    const order = await Order.findById(req.params.id);

    if (!order)
      return res.status(404).json({ success: false, message: 'Order not found.' });

    const role = req.user.role;

    // ── Cancellation (patient or pharmacy only) ─────────────────────────────
    if (status === 'cancelled') {
      if (order.status === 'cancelled') {
        return res.status(400).json({ success: false, message: 'This order is already cancelled.' });
      }
      if (['delivered', 'cancelled'].includes(order.status)) {
        return res.status(400).json({ success: false, message: 'This order cannot be cancelled.' });
      }

      const { patientId, pharmacyId } = orderPartyIds(order);
      const uid = req.user._id.toString();

      if (role === 'patient') {
        if (patientId !== uid) {
          return res.status(403).json({ success: false, message: 'You can only cancel your own orders.' });
        }
        if (!PATIENT_CANCEL_STATUSES.includes(order.status)) {
          return res.status(400).json({
            success: false,
            message: 'You can only cancel an order before it is assigned to a rider.',
          });
        }
      } else if (role === 'pharmacy') {
        if (pharmacyId !== uid) {
          return res.status(403).json({ success: false, message: 'You can only cancel orders for your pharmacy.' });
        }
        if (!PHARMACY_CANCEL_STATUSES.includes(order.status)) {
          return res.status(400).json({
            success: false,
            message: 'This order can no longer be cancelled from the pharmacy (delivery already in progress).',
          });
        }
      } else {
        return res.status(403).json({ success: false, message: 'Only the patient or pharmacy can cancel an order.' });
      }

      const who = role === 'patient' ? 'Patient' : 'Pharmacy';
      order.status = 'cancelled';
      order.statusHistory.push({
        status: 'cancelled',
        note:   note?.trim() || `${who} cancelled the order.`,
      });
      await order.save();

      const updated = await Order.findById(order._id)
        .populate('patientId',  'name phone')
        .populate('pharmacyId', 'pharmacyName address')
        .populate('riderId',    'name phone');
      return res.json({ success: true, order: updated });
    }

    // ── Forward status changes (pharmacy + rider only) ─────────────────────────
    if (!['pharmacy', 'rider'].includes(role)) {
      return res.status(403).json({ success: false, message: 'You cannot update order status.' });
    }

    if (role === 'pharmacy') {
      const { pharmacyId } = orderPartyIds(order);
      if (pharmacyId !== req.user._id.toString()) {
        return res.status(403).json({ success: false, message: 'This order does not belong to your pharmacy.' });
      }
    }
    if (role === 'rider') {
      const { riderId: assignedRider } = orderPartyIds(order);
      if (!assignedRider || assignedRider !== req.user._id.toString()) {
        return res.status(403).json({ success: false, message: 'This order is not assigned to you.' });
      }
    }

    if (order.status === 'cancelled') {
      return res.status(400).json({ success: false, message: 'This order was cancelled.' });
    }

    const allowed = TRANSITIONS[order.status] || [];
    if (!allowed.includes(status))
      return res.status(400).json({
        success: false,
        message: `Cannot change status from "${order.status}" to "${status}".`,
      });

    order.status = status;
    if (riderId) order.riderId = riderId;
    order.statusHistory.push({ status, note: note || `Status updated to ${status}.` });
    await order.save();

    // ── When order is DELIVERED — deduct stock ONLY from HOSTED inventory ──────
    // API-based pharmacies manage their own stock; we do NOT touch their system.
    if (status === 'delivered') {
      try {
        const pharmacy = await Pharmacy.findById(order.pharmacyId).select('inventoryType');

        if (pharmacy?.inventoryType === 'hosted') {
          // Deduct from our HostedInventory collection
          for (const item of order.medicines) {
            await HostedInventory.findOneAndUpdate(
              {
                pharmacyId: order.pharmacyId,
                name: { $regex: new RegExp(`^${item.medicineName}$`, 'i') },
                quantity: { $gte: item.quantity },
              },
              { $inc: { quantity: -item.quantity } }
            );
          }
          console.log(`[Order] Hosted inventory deducted for order ${order._id}`);
        } else {
          // API-based: pharmacy manages their own stock via their own system
          console.log(`[Order] API-based pharmacy — stock deduction skipped for order ${order._id}`);
        }
      } catch (deductErr) {
        console.error(`[Order] Warning: Stock deduction failed for order ${order._id}:`, deductErr.message);
        // Don't fail the request — order status is already saved
      }
    }

    const updated = await Order.findById(order._id)
      .populate('patientId',  'name phone')
      .populate('pharmacyId', 'pharmacyName address')
      .populate('riderId',    'name phone');

    res.json({ success: true, order: updated });
  } catch (err) { next(err); }
};
