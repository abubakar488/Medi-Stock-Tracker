const Order           = require('../models/Order');
const Pharmacy        = require('../models/Pharmacy');
const HostedInventory = require('../models/HostedInventory');
const Rider           = require('../models/Rider');
const DeliveryJob     = require('../models/DeliveryJob');
const CashLog         = require('../models/CashLog');
const User            = require('../models/User');
const { sendOtpSms, verifyOtp } = require('../services/otpService');
const { sendPushToToken } = require('../services/firebaseAdmin');
const { calculateHaversineDistance } = require('../services/distanceService');
const {
  PHARMACY_RIDER_DELIVERY_FEE,
  deliveryFeeForRiderType,
} = require('../services/deliveryFeeService');

const INDEPENDENT_RIDER_RADIUS_METERS = 10_000;

function coordsToLatLng(coordinates) {
  if (!Array.isArray(coordinates) || coordinates.length < 2) return null;
  const lng = Number(coordinates[0]);
  const lat = Number(coordinates[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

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

async function deductHostedInventory(order) {
  const pharmacy = await Pharmacy.findById(order.pharmacyId).select('inventoryType');

  if (pharmacy?.inventoryType !== 'hosted') {
    console.log(`[Order] API-based pharmacy — stock deduction skipped for order ${order._id}`);
    return;
  }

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
}

async function markDelivered(order) {
  if (order.status === 'delivered') return;

  try {
    await deductHostedInventory(order);
  } catch (e) {
    console.error('[markDelivered] inventory deduction failed:', e.message);
  }

  const existing = await CashLog.findOne({ orderId: order._id });
  if (!existing) {
    await CashLog.create({
      riderId:         order.riderId,
      orderId:         order._id,
      pharmacyId:      order.pharmacyId,
      amountCollected: order.totalAmount,
      amountSubmitted: 0,
      isSettled:       false,
    });
  }

  if (order.riderId && !existing) {
    await Rider.findByIdAndUpdate(order.riderId, { $inc: { totalDeliveries: 1 } });
  }
}

async function notifyPatientOnStatus(order, status) {
  try {
    const patient = await User.findById(order.patientId).select('fcmToken name');
    if (!patient?.fcmToken) return;
    const notifs = {
      accepted:   { title: '✅ Order Accepted', body: 'Your pharmacy has accepted your order.' },
      assigned:   { title: '🛵 Rider Assigned', body: 'A rider has been assigned to your order.' },
      on_the_way: { title: '🚗 Rider On The Way', body: 'Your rider is heading to you!' },
      reached:    { title: '📍 Rider Arrived', body: 'Your rider has reached your location. Check your OTP.' },
      delivered:  { title: '🎉 Order Delivered', body: 'Your order has been delivered successfully.' },
      cancelled:  { title: '⛔ Order Cancelled', body: 'Your order has been cancelled.' },
    };
    const n = notifs[status];
    if (n) await sendPushToToken(patient.fcmToken, n.title, n.body, { orderId: String(order._id) });
  } catch (fcmErr) {
    console.warn('[FCM] Patient notification failed:', fcmErr.message);
  }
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

function isValidRiderCoords(coordinates) {
  const pt = coordsToLatLng(coordinates);
  if (!pt) return false;
  return !(pt.lat === 0 && pt.lng === 0);
}

async function queryIndependentRidersNear(coordinates) {
  const geoQuery = {
    employmentType: 'independent',
    isApproved: true,
    isActive: true,
    currentLocation: {
      $nearSphere: {
        $geometry: { type: 'Point', coordinates },
        $maxDistance: INDEPENDENT_RIDER_RADIUS_METERS,
      },
    },
  };

  let riders = await Rider.find(geoQuery)
    .select('name phone averageRiderRating riderRatingCount currentLocation employmentType')
    .limit(20)
    .lean();

  if (riders.length > 0) return riders;

  const center = coordsToLatLng(coordinates);
  if (!center) return [];

  const candidates = await Rider.find({
    employmentType: 'independent',
    isApproved: true,
    isActive: true,
  })
    .select('name phone averageRiderRating riderRatingCount currentLocation employmentType')
    .limit(100)
    .lean();

  return candidates
    .filter((r) => isValidRiderCoords(r.currentLocation?.coordinates))
    .map((r) => {
      const pt = coordsToLatLng(r.currentLocation.coordinates);
      const distanceKm = calculateHaversineDistance(center.lat, center.lng, pt.lat, pt.lng);
      return { ...r, _distanceKm: distanceKm };
    })
    .filter((r) => r._distanceKm <= INDEPENDENT_RIDER_RADIUS_METERS / 1000)
    .sort((a, b) => a._distanceKm - b._distanceKm)
    .slice(0, 20);
}

// ─── GET /api/order/nearby-independent-riders?pharmacyId=&lat=&lng= ─────────
/** pharmacyId OR (lat + lng) required — finds approved independent riders nearby */
exports.getNearbyIndependentRiders = async (req, res, next) => {
  try {
    const pharmacyId = req.query.pharmacyId;
    const patientLat = Number(req.query.lat);
    const patientLng = Number(req.query.lng);
    const patientPoint = Number.isFinite(patientLat) && Number.isFinite(patientLng)
      ? { lat: patientLat, lng: patientLng }
      : null;

    let searchCenter = null;
    let searchCoords = null;
    let pharmacyPoint = null;
    let pharmacyName = null;
    let orderDistanceKm = null;
    let estimatedDeliveryFee = null;

    if (pharmacyId) {
      const pharmacy = await Pharmacy.findOne({ _id: pharmacyId, status: 'approved' })
        .select('location pharmacyName');
      if (!pharmacy) {
        return res.status(404).json({ success: false, message: 'Pharmacy not found or not approved.' });
      }
      pharmacyName = pharmacy.pharmacyName;
      searchCoords = pharmacy.location?.coordinates;
      pharmacyPoint = coordsToLatLng(searchCoords);
      if (!pharmacyPoint) {
        return res.status(400).json({ success: false, message: 'Pharmacy location is not configured.' });
      }
      searchCenter = pharmacyPoint;

      if (patientPoint) {
        orderDistanceKm = calculateHaversineDistance(
          pharmacyPoint.lat,
          pharmacyPoint.lng,
          patientPoint.lat,
          patientPoint.lng
        );
      estimatedDeliveryFee = deliveryFeeForRiderType('independent', orderDistanceKm);
    }
    } else if (patientPoint) {
      searchCoords = [patientLng, patientLat];
      searchCenter = patientPoint;
    } else {
      return res.status(400).json({
        success: false,
        message: 'Provide pharmacyId or both lat and lng.',
      });
    }

    const riders = await queryIndependentRidersNear(searchCoords);

    const enriched = riders.map((r) => {
      const riderPoint = coordsToLatLng(r.currentLocation?.coordinates);
      const distanceKm = r._distanceKm != null
        ? Math.round(r._distanceKm * 10) / 10
        : (riderPoint && searchCenter
          ? calculateHaversineDistance(
            searchCenter.lat,
            searchCenter.lng,
            riderPoint.lat,
            riderPoint.lng
          )
          : null);
      const rc = r.riderRatingCount || 0;
      const avg = r.averageRiderRating != null ? r.averageRiderRating : 0;
      return {
        _id: r._id,
        name: r.name,
        phone: r.phone,
        employmentType: 'independent',
        averageRiderRating: avg,
        riderRatingCount: rc,
        distanceKm,
      };
    }).sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));

    res.json({
      success: true,
      count: enriched.length,
      radiusKm: INDEPENDENT_RIDER_RADIUS_METERS / 1000,
      searchMode: pharmacyId ? 'pharmacy' : 'patient',
      pharmacyName,
      orderDistanceKm,
      estimatedDeliveryFee,
      riders: enriched,
    });
  } catch (err) { next(err); }
};

// ─── POST /api/order ──────────────────────────────────────────────────────────
exports.placeOrder = async (req, res, next) => {
  try {
    const { pharmacyId, medicines, deliveryLocation, preferredRiderId, riderType: riderTypeRaw } = req.body;
    const riderType = riderTypeRaw === 'independent' ? 'independent' : 'pharmacy';

    if (!pharmacyId || !medicines?.length || !deliveryLocation)
      return res.status(400).json({ success: false, message: 'pharmacyId, medicines and deliveryLocation are required.' });

    const pharmacy = await Pharmacy.findOne({ _id: pharmacyId, status: 'approved' });
    if (!pharmacy)
      return res.status(404).json({ success: false, message: 'Pharmacy not found or not approved.' });

    let preferred = null;
    if (riderType === 'pharmacy' && preferredRiderId) {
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

    let historyNote = 'Order placed by patient.';
    if (riderType === 'independent') {
      historyNote = 'Order placed by patient (independent rider delivery).';
    } else if (preferred) {
      historyNote = 'Order placed by patient (preferred pharmacy rider selected).';
    }

    const order = await Order.create({
      patientId:        req.user._id,
      pharmacyId,
      medicines,
      deliveryLocation,
      totalAmount,
      deliveryFee:      riderType === 'pharmacy' ? PHARMACY_RIDER_DELIVERY_FEE : 0,
      preferredRiderId: preferred,
      riderType,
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

// ─── GET /api/order/rider/history ────────────────────────────────────────────
exports.getRiderOrderHistory = async (req, res, next) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 20, 50);
    const orders = await Order.find({
      riderId: req.user._id,
      status: { $in: ['delivered', 'cancelled'] },
    })
      .populate('patientId',  'name phone')
      .populate('pharmacyId', 'pharmacyName address')
      .sort({ updatedAt: -1 })
      .limit(limit);
    res.json({ success: true, count: orders.length, orders });
  } catch (err) { next(err); }
};

// ─── GET /api/order/:id ───────────────────────────────────────────────────────
exports.getOrderById = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate('patientId',  'name phone')
      .populate('pharmacyId', 'pharmacyName address contactNumber location')
      .populate('riderId',    'name phone averageRiderRating')
      .populate('preferredRiderId', 'name phone averageRiderRating riderRatingCount');

    if (!order)
      return res.status(404).json({ success: false, message: 'Order not found.' });

    await ensureRiderAttached(order);

    let deliveryJob = null;
    if (order.riderType === 'independent') {
      deliveryJob = await DeliveryJob.findOne({
        orderId: order._id,
        status: { $in: ['pending', 'accepted'] },
      })
        .select('status deliveryFee distanceKm expiresAt createdAt')
        .populate('riderId', 'name phone')
        .lean();
    }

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

    res.json({ success: true, order, deliveryJob });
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

      try {
        await notifyPatientOnStatus(order, 'cancelled');
      } catch (fcmErr) {
        console.warn('[FCM] Patient notification failed:', fcmErr.message);
      }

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

    if (status === 'delivered') {
      try {
        await markDelivered(order);
      } catch (e) {
        console.error('[updateStatus] markDelivered failed:', e.message);
      }
    }

    order.status = status;
    if (riderId) order.riderId = riderId;

    if (status === 'assigned' && order.riderType !== 'independent') {
      order.riderType = 'pharmacy';
      order.deliveryFee = PHARMACY_RIDER_DELIVERY_FEE;
    }

    order.statusHistory.push({ status, note: note || `Status updated to ${status}.` });
    await order.save();

    try {
      await notifyPatientOnStatus(order, status);
    } catch (fcmErr) {
      console.warn('[FCM] Patient notification failed:', fcmErr.message);
    }

    const updated = await Order.findById(order._id)
      .populate('patientId',  'name phone')
      .populate('pharmacyId', 'pharmacyName address')
      .populate('riderId',    'name phone');

    res.json({ success: true, order: updated });
  } catch (err) { next(err); }
};

// ─── POST /api/order/:id/send-delivery-otp ───────────────────────────────────
exports.sendDeliveryOtp = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id).populate('patientId', 'phone name');
    if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });
    if (!order.riderId || String(order.riderId) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'This order is not assigned to you.' });
    }

    if (order.status !== 'reached')
      return res.status(400).json({ success: false, message: 'Rider must be at reached status to send delivery OTP.' });

    if (!order.patientId?.phone)
      return res.status(400).json({ success: false, message: 'Patient phone number not found.' });

    await sendOtpSms(order.patientId.phone, 'delivery_otp');
    res.json({ success: true, message: `OTP sent to patient phone ${order.patientId.phone}` });
  } catch (err) { next(err); }
};

// ─── POST /api/order/:id/verify-delivery-otp ─────────────────────────────────
exports.verifyDeliveryOtp = async (req, res, next) => {
  try {
    const { otp } = req.body;
    const order = await Order.findById(req.params.id).populate('patientId', 'phone');
    if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });

    const { patientId, riderId } = orderPartyIds(order);
    const uid = req.user._id.toString();
    if (req.user.role === 'patient' && patientId !== uid) {
      return res.status(403).json({ success: false, message: 'You can only verify OTP for your own order.' });
    }
    if (req.user.role === 'rider' && riderId !== uid) {
      return res.status(403).json({ success: false, message: 'This order is not assigned to you.' });
    }

    if (order.status !== 'reached')
      return res.status(400).json({ success: false, message: 'Order is not in reached status.' });
    if (!otp) return res.status(400).json({ success: false, message: 'OTP is required.' });

    const result = verifyOtp(order.patientId.phone, otp, 'delivery_otp');
    if (!result.valid)
      return res.status(400).json({ success: false, message: result.reason });

    try {
      await markDelivered(order);
    } catch (e) {
      console.error('[verifyDeliveryOtp] markDelivered failed:', e.message);
    }

    order.status = 'delivered';
    order.statusHistory.push({ status: 'delivered', note: 'Delivery verified by OTP', changedAt: new Date() });
    await order.save();

    try {
      await notifyPatientOnStatus(order, 'delivered');
    } catch (fcmErr) {
      console.warn('[FCM] Patient notification failed:', fcmErr.message);
    }

    const populated = await order.populate([
      { path: 'patientId', select: 'name phone email' },
      { path: 'pharmacyId', select: 'pharmacyName address contactNumber' },
      { path: 'riderId', select: 'name phone' },
    ]);

    res.json({ success: true, message: 'OTP verified. Order marked as delivered.', order: populated });
  } catch (err) { next(err); }
};
