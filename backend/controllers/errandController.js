const mongoose = require('mongoose');
const IndependentErrand = require('../models/IndependentErrand');
const ErrandMessage = require('../models/ErrandMessage');
const Rider = require('../models/Rider');
const Pharmacy = require('../models/Pharmacy');
const { calculateHaversineDistance } = require('../services/distanceService');
const { deliveryFeeForRiderType } = require('../services/deliveryFeeService');
const { isFirebaseConfigured, sendFcmNotification } = require('../services/firebaseAdmin');

function idsMatch(a, b) {
  return String(a) === String(b);
}

function coordsToLatLng(coordinates) {
  if (!Array.isArray(coordinates) || coordinates.length < 2) return null;
  const lng = Number(coordinates[0]);
  const lat = Number(coordinates[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

function refId(ref) {
  return ref?._id ?? ref;
}

function canAccessErrand(errand, user, role) {
  if (role === 'patient') return idsMatch(refId(errand.patientId), user._id);
  if (role === 'rider') return idsMatch(refId(errand.riderId), user._id);
  return false;
}

async function populateErrand(query) {
  return query
    .populate('patientId', 'name phone')
    .populate('riderId', 'name phone averageRiderRating currentLocation')
    .populate('pharmacyId', 'pharmacyName address contactNumber')
    .populate('orderId');
}

// POST /api/errand/quote — preview delivery fee
exports.quoteErrand = async (req, res, next) => {
  try {
    const { pickupLocation, deliveryLocation } = req.body;
    const pick = coordsToLatLng(pickupLocation?.coordinates);
    const drop = coordsToLatLng(deliveryLocation?.coordinates);
    if (!pick || !drop) {
      return res.status(400).json({ success: false, message: 'Valid pickup and delivery coordinates are required.' });
    }
    const distanceKm = calculateHaversineDistance(pick.lat, pick.lng, drop.lat, drop.lng);
    const deliveryFee = deliveryFeeForRiderType('independent', distanceKm);
    res.json({ success: true, distanceKm, deliveryFee });
  } catch (err) { next(err); }
};

// POST /api/errand — patient books selected independent rider
exports.createErrand = async (req, res, next) => {
  try {
    const {
      riderId,
      jobType,
      title,
      instructions,
      pickupLocation,
      deliveryLocation,
      itemAmount,
      orderId,
      pharmacyId,
    } = req.body;

    if (!riderId || !mongoose.Types.ObjectId.isValid(riderId)) {
      return res.status(400).json({ success: false, message: 'riderId is required.' });
    }
    if (!instructions || !String(instructions).trim()) {
      return res.status(400).json({ success: false, message: 'instructions are required.' });
    }
    if (!pickupLocation?.coordinates || !deliveryLocation?.coordinates) {
      return res.status(400).json({ success: false, message: 'pickupLocation and deliveryLocation are required.' });
    }

    const rider = await Rider.findOne({
      _id: riderId,
      employmentType: 'independent',
      isApproved: true,
      isActive: true,
    });
    if (!rider) {
      return res.status(400).json({ success: false, message: 'Selected rider is not available.' });
    }

    const pick = coordsToLatLng(pickupLocation.coordinates);
    const drop = coordsToLatLng(deliveryLocation.coordinates);
    if (!pick || !drop) {
      return res.status(400).json({ success: false, message: 'Invalid location coordinates.' });
    }

    const distanceKm = calculateHaversineDistance(pick.lat, pick.lng, drop.lat, drop.lng);
    const deliveryFee = deliveryFeeForRiderType('independent', distanceKm);
    const items = Math.max(0, Number(itemAmount) || 0);
    const cashToCollect = Math.ceil(items + deliveryFee);

    const type = jobType === 'medicine_pickup' ? 'medicine_pickup' : 'general_errand';

    const errand = await IndependentErrand.create({
      patientId: req.user._id,
      riderId: rider._id,
      orderId: orderId && mongoose.Types.ObjectId.isValid(orderId) ? orderId : null,
      pharmacyId: pharmacyId && mongoose.Types.ObjectId.isValid(pharmacyId) ? pharmacyId : null,
      jobType: type,
      title: String(title || '').trim() || (type === 'medicine_pickup' ? 'Medicine pickup' : 'Personal errand'),
      instructions: String(instructions).trim(),
      pickupLocation: {
        type: 'Point',
        coordinates: pickupLocation.coordinates,
        address: pickupLocation.address || '',
      },
      deliveryLocation: {
        type: 'Point',
        coordinates: deliveryLocation.coordinates,
        address: deliveryLocation.address || '',
      },
      itemAmount: items,
      deliveryFee,
      cashToCollect,
      paymentMethod: 'cod',
      distanceKm,
      status: 'pending',
      statusHistory: [{ status: 'pending', note: 'Patient requested this job' }],
    });

    if (rider.fcmToken && isFirebaseConfigured()) {
      await sendFcmNotification(
        rider.fcmToken,
        { title: 'New errand request', body: errand.title },
        { errandId: String(errand._id), type: 'independent_errand' }
      );
    }

    const populated = await populateErrand(IndependentErrand.findById(errand._id));
    res.status(201).json({ success: true, errand: populated });
  } catch (err) { next(err); }
};

// GET /api/errand/patient
exports.getPatientErrands = async (req, res, next) => {
  try {
    const errands = await populateErrand(
      IndependentErrand.find({ patientId: req.user._id }).sort({ createdAt: -1 }).limit(50)
    );
    res.json({ success: true, errands });
  } catch (err) { next(err); }
};

// GET /api/errand/rider
exports.getRiderErrands = async (req, res, next) => {
  try {
    const errands = await populateErrand(
      IndependentErrand.find({
        riderId: req.user._id,
        status: { $in: ['pending', 'accepted', 'picking_up', 'on_the_way', 'reached'] },
      }).sort({ createdAt: -1 })
    );
    res.json({ success: true, errands });
  } catch (err) { next(err); }
};

// GET /api/errand/:id
exports.getErrandById = async (req, res, next) => {
  try {
    const errand = await populateErrand(IndependentErrand.findById(req.params.id));
    if (!errand) return res.status(404).json({ success: false, message: 'Errand not found.' });
    if (!canAccessErrand(errand, req.user, req.user.role)) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    let riderLiveLocation = null;
    if (errand.riderId?.currentLocation?.coordinates) {
      const pt = coordsToLatLng(errand.riderId.currentLocation.coordinates);
      if (pt && (pt.lat !== 0 || pt.lng !== 0)) {
        riderLiveLocation = {
          latitude: pt.lat,
          longitude: pt.lng,
          updatedAt: errand.riderId.updatedAt,
        };
      }
    }

    res.json({ success: true, errand, riderLiveLocation });
  } catch (err) { next(err); }
};

// PATCH /api/errand/:id/accept — rider
exports.acceptErrand = async (req, res, next) => {
  try {
    if (req.user.employmentType !== 'independent') {
      return res.status(403).json({ success: false, message: 'Only independent riders can accept errands.' });
    }

    const errand = await IndependentErrand.findOneAndUpdate(
      { _id: req.params.id, riderId: req.user._id, status: 'pending' },
      {
        status: 'accepted',
        $push: { statusHistory: { status: 'accepted', note: 'Rider accepted the job' } },
      },
      { new: true }
    );
    if (!errand) {
      return res.status(400).json({ success: false, message: 'Errand not found or already handled.' });
    }

    const populated = await populateErrand(IndependentErrand.findById(errand._id));
    res.json({ success: true, errand: populated });
  } catch (err) { next(err); }
};

// PATCH /api/errand/:id/status
exports.updateErrandStatus = async (req, res, next) => {
  try {
    const { status, note } = req.body;
    const allowed = ['accepted', 'picking_up', 'on_the_way', 'reached', 'completed', 'cancelled'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status.' });
    }

    const errand = await IndependentErrand.findById(req.params.id);
    if (!errand) return res.status(404).json({ success: false, message: 'Errand not found.' });

    const role = req.user.role;
    if (!canAccessErrand(errand, req.user, role)) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    if (status === 'cancelled' && role !== 'patient') {
      return res.status(403).json({ success: false, message: 'Only the patient can cancel.' });
    }
    if (role === 'rider' && !['picking_up', 'on_the_way', 'reached', 'completed'].includes(status)) {
      return res.status(403).json({ success: false, message: 'Rider cannot set this status.' });
    }

    errand.status = status;
    errand.statusHistory.push({ status, note: note || `Status: ${status}` });
    await errand.save();

    const populated = await populateErrand(IndependentErrand.findById(errand._id));
    res.json({ success: true, errand: populated });
  } catch (err) { next(err); }
};

// GET /api/errand/:id/messages
exports.listMessages = async (req, res, next) => {
  try {
    const errand = await IndependentErrand.findById(req.params.id);
    if (!errand) return res.status(404).json({ success: false, message: 'Errand not found.' });
    if (!canAccessErrand(errand, req.user, req.user.role)) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }
    if (errand.status === 'cancelled') {
      return res.json({ success: true, messages: [], chatAvailable: false });
    }

    const q = { errandId: errand._id };
    if (req.query.since) {
      const d = new Date(req.query.since);
      if (!Number.isNaN(d.getTime())) q.createdAt = { $gt: d };
    }

    const messages = await ErrandMessage.find(q).sort({ createdAt: 1 }).limit(300).lean();
    res.json({
      success: true,
      messages,
      chatAvailable: errand.status !== 'cancelled',
    });
  } catch (err) { next(err); }
};

// POST /api/errand/:id/messages
exports.postMessage = async (req, res, next) => {
  try {
    const text = String(req.body.text || '').trim();
    if (!text) return res.status(400).json({ success: false, message: 'Message text is required.' });

    const errand = await IndependentErrand.findById(req.params.id);
    if (!errand) return res.status(404).json({ success: false, message: 'Errand not found.' });
    if (!canAccessErrand(errand, req.user, req.user.role)) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }
    if (errand.status === 'cancelled') {
      return res.status(400).json({ success: false, message: 'Chat closed for cancelled errand.' });
    }

    const msg = await ErrandMessage.create({
      errandId: errand._id,
      senderRole: req.user.role,
      senderId: req.user._id,
      text,
    });

    const payload = {
      _id: msg._id,
      errandId: msg.errandId,
      senderRole: msg.senderRole,
      senderId: msg.senderId,
      text: msg.text,
      createdAt: msg.createdAt,
    };

    const io = req.app.get('io');
    if (io) {
      io.to(`errand:${errand._id}`).emit('chat:message', payload);
    }

    res.status(201).json({ success: true, message: payload });
  } catch (err) { next(err); }
};
