const mongoose = require('mongoose');
const DeliveryJob = require('../models/DeliveryJob');
const Order = require('../models/Order');
const Pharmacy = require('../models/Pharmacy');
const Rider = require('../models/Rider');
const { calculateHaversineDistance } = require('../services/distanceService');
const { calculateDeliveryFee } = require('../services/deliveryFeeService');
const { isFirebaseConfigured, sendFcmNotification } = require('../services/firebaseAdmin');

const NEAR_RADIUS_METERS = 10_000;
const JOB_EXPIRY_MS = 5 * 60 * 1000;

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

async function findNearbyIndependentRiders(pharmacyCoordinates) {
  return Rider.find({
    employmentType: 'independent',
    isApproved: true,
    isActive: true,
    currentLocation: {
      $nearSphere: {
        $geometry: { type: 'Point', coordinates: pharmacyCoordinates },
        $maxDistance: NEAR_RADIUS_METERS,
      },
    },
  })
    .limit(5)
    .select('fcmToken')
    .lean();
}

async function notifyRiders(job, riders, distanceKm) {
  if (!isFirebaseConfigured()) return riders.map((r) => r._id);

  const notified = [];
  const body = `Rs.${job.deliveryFee} • ${distanceKm}km • Pick up from pharmacy`;

  for (const rider of riders) {
    notified.push(rider._id);
    if (!rider.fcmToken) continue;
    await sendFcmNotification(
      rider.fcmToken,
      { title: 'New Delivery Job', body },
      { jobId: job._id.toString(), type: 'delivery_job' }
    );
  }
  return notified;
}

function canAccessJob(job, user, role) {
  if (role === 'patient') return idsMatch(job.patientId, user._id);
  if (role === 'pharmacy') return idsMatch(job.pharmacyId, user._id);
  if (role === 'rider') {
    if (job.riderId && idsMatch(job.riderId, user._id)) return true;
    if (job.status === 'pending') return true;
  }
  return false;
}

// ─── POST /api/delivery-job ───────────────────────────────────────────────────
exports.createJob = async (req, res, next) => {
  try {
    const { orderId } = req.body;

    if (!orderId || !mongoose.Types.ObjectId.isValid(orderId)) {
      return res.status(400).json({ success: false, message: 'Valid orderId is required.' });
    }

    const order = await Order.findById(orderId).populate('pharmacyId', 'location address pharmacyName');
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }
    if (!idsMatch(order.patientId, req.user._id)) {
      return res.status(403).json({ success: false, message: 'This order does not belong to you.' });
    }
    if (order.status !== 'accepted') {
      return res.status(400).json({ success: false, message: 'Delivery job can only be created for accepted orders.' });
    }

    const existingJob = await DeliveryJob.findOne({
      orderId: order._id,
      status: { $in: ['pending', 'accepted'] },
    });
    if (existingJob) {
      return res.status(400).json({ success: false, message: 'A delivery job already exists for this order.' });
    }

    const pharmacyId = order.pharmacyId?._id || order.pharmacyId;
    let pharmacy = order.pharmacyId?.location ? order.pharmacyId : null;
    if (!pharmacy?.location?.coordinates) {
      pharmacy = await Pharmacy.findById(pharmacyId).select('location address pharmacyName');
    }
    const pharmacyCoords = pharmacy?.location?.coordinates;
    const patientCoords = order.deliveryLocation?.coordinates;

    const pharmacyPoint = coordsToLatLng(pharmacyCoords);
    const patientPoint = coordsToLatLng(patientCoords);
    if (!pharmacyPoint) {
      return res.status(400).json({ success: false, message: 'Pharmacy location is not configured.' });
    }
    if (!patientPoint) {
      return res.status(400).json({ success: false, message: 'Order delivery location is missing.' });
    }

    const distanceKm = calculateHaversineDistance(
      pharmacyPoint.lat,
      pharmacyPoint.lng,
      patientPoint.lat,
      patientPoint.lng
    );
    const deliveryFee = calculateDeliveryFee(distanceKm);
    const expiresAt = new Date(Date.now() + JOB_EXPIRY_MS);

    const job = await DeliveryJob.create({
      patientId: req.user._id,
      pharmacyId,
      orderId: order._id,
      pickupLocation: {
        type: 'Point',
        coordinates: pharmacyCoords,
        address: pharmacy.address || pharmacy.pharmacyName || '',
      },
      deliveryLocation: {
        type: 'Point',
        coordinates: patientCoords,
        address: order.deliveryLocation.address || '',
      },
      distanceKm,
      deliveryFee,
      cashToCollect: order.totalAmount,
      status: 'pending',
      expiresAt,
    });

    const nearbyRiders = await findNearbyIndependentRiders(pharmacyCoords);
    const notifiedRiders = await notifyRiders(job, nearbyRiders, distanceKm);

    job.notifiedRiders = notifiedRiders;
    await job.save();

    res.status(201).json({
      success: true,
      job: {
        _id: job._id,
        deliveryFee: job.deliveryFee,
        distanceKm: job.distanceKm,
        status: job.status,
      },
    });
  } catch (err) { next(err); }
};

// ─── PATCH /api/delivery-job/:id/accept ───────────────────────────────────────
exports.acceptJob = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid job id.' });
    }

    if (req.user.employmentType !== 'independent') {
      return res.status(403).json({ success: false, message: 'Only independent riders can accept delivery jobs.' });
    }

    const now = new Date();
    const job = await DeliveryJob.findOneAndUpdate(
      {
        _id: id,
        status: 'pending',
        expiresAt: { $gt: now },
      },
      { status: 'accepted', riderId: req.user._id },
      { new: true }
    );

    if (!job) {
      return res.status(400).json({
        success: false,
        message: 'Job not found, already taken, or expired.',
      });
    }

    const order = await Order.findById(job.orderId);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Linked order not found.' });
    }

    order.riderId = req.user._id;
    order.riderType = 'independent';
    order.deliveryFee = job.deliveryFee;
    order.status = 'assigned';
    order.statusHistory.push({
      status: 'assigned',
      note: 'Independent rider accepted job',
    });
    await order.save();

    res.json({ success: true, job, order });
  } catch (err) { next(err); }
};

// ─── PATCH /api/delivery-job/:id/decline ──────────────────────────────────────
exports.declineJob = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid job id.' });
    }

    const job = await DeliveryJob.findById(id);
    if (!job) {
      return res.status(404).json({ success: false, message: 'Job not found.' });
    }
    if (job.status !== 'pending') {
      return res.status(400).json({ success: false, message: 'Only pending jobs can be declined.' });
    }

    res.json({ success: true });
  } catch (err) { next(err); }
};

// ─── GET /api/delivery-job/order/:orderId ─────────────────────────────────────
exports.getJobByOrder = async (req, res, next) => {
  try {
    const { orderId } = req.params;

    if (!orderId || !mongoose.Types.ObjectId.isValid(orderId)) {
      return res.status(400).json({ success: false, message: 'Valid orderId is required.' });
    }

    const order = await Order.findById(orderId).select('patientId riderType');
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }
    if (!idsMatch(order.patientId, req.user._id)) {
      return res.status(403).json({ success: false, message: 'This order does not belong to you.' });
    }

    const job = await DeliveryJob.findOne({
      orderId: order._id,
      status: { $in: ['pending', 'accepted'] },
    })
      .populate('riderId', 'name phone averageRiderRating')
      .lean();

    res.json({ success: true, job: job || null });
  } catch (err) { next(err); }
};

// ─── GET /api/delivery-job/:id ────────────────────────────────────────────────
exports.getJobDetails = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid job id.' });
    }

    const job = await DeliveryJob.findById(id)
      .populate('orderId')
      .populate('pharmacyId', 'pharmacyName address contactNumber location')
      .populate('patientId', 'name phone')
      .populate('riderId', 'name phone');

    if (!job) {
      return res.status(404).json({ success: false, message: 'Job not found.' });
    }
    if (!canAccessJob(job, req.user, req.user.role)) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    res.json({ success: true, job });
  } catch (err) { next(err); }
};

// ─── GET /api/delivery-job/rider/active ───────────────────────────────────────
exports.getRiderActiveJob = async (req, res, next) => {
  try {
    const job = await DeliveryJob.findOne({
      riderId: req.user._id,
      status: 'accepted',
    })
      .populate('orderId')
      .populate('pharmacyId', 'pharmacyName address contactNumber location')
      .populate('patientId', 'name phone')
      .sort({ updatedAt: -1 });

    res.json({ success: true, job: job || null });
  } catch (err) { next(err); }
};
