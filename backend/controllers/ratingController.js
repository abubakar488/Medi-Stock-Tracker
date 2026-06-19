const mongoose = require('mongoose');
const Rating   = require('../models/Rating');
const Order    = require('../models/Order');
const Pharmacy = require('../models/Pharmacy');
const Rider    = require('../models/Rider');

// ─── POST /api/rating ─────────────────────────────────────────────────────────
exports.submitRating = async (req, res, next) => {
  try {
    const { orderId, rating, review, riderRating } = req.body;

    if (!orderId || rating === undefined || rating === null)
      return res.status(400).json({ success: false, message: 'orderId and rating are required.' });

    const oid = typeof orderId === 'string' ? orderId : orderId?.toString?.();
    if (!oid || !mongoose.Types.ObjectId.isValid(oid))
      return res.status(400).json({ success: false, message: 'Invalid order id.' });

    const stars = Number(rating);
    if (!Number.isFinite(stars) || stars < 1 || stars > 5)
      return res.status(400).json({ success: false, message: 'Rating must be between 1 and 5.' });

    if (riderRating != null) {
      const rr = Number(riderRating);
      if (!Number.isFinite(rr) || rr < 1 || rr > 5) {
        return res.status(400).json({ success: false, message: 'Rider rating must be between 1 and 5.' });
      }
    }

    // Verify order belongs to patient and is delivered
    const order = await Order.findOne({
      _id:       oid,
      patientId: req.user._id,
      status:    'delivered',
    });
    if (!order)
      return res.status(404).json({ success: false, message: 'Delivered order not found.' });

    // Idempotent: duplicate submits / races hit unique index on orderId — treat as success
    const existingRating = await Rating.findOne({ orderId: oid });
    if (existingRating) {
      if (String(existingRating.patientId) !== String(req.user._id)) {
        return res.status(403).json({ success: false, message: 'You cannot modify this rating.' });
      }
      await Order.findByIdAndUpdate(oid, { isRated: true });
      return res.status(200).json({ success: true, rating: existingRating, alreadySubmitted: true });
    }

    if (order.isRated)
      return res.status(400).json({ success: false, message: 'This order has already been rated.' });

    const hasRider = !!order.riderId;
    if (riderRating != null && !hasRider) {
      return res.status(400).json({ success: false, message: 'This order had no rider; rider rating is not applicable.' });
    }

    const riderStars = hasRider && riderRating != null ? Math.round(Number(riderRating)) : null;

    const ratingPayload = {
      orderId:    oid,
      patientId:  req.user._id,
      pharmacyId: order.pharmacyId,
      rating:     stars,
      review:     review || '',
    };
    if (riderStars != null) {
      ratingPayload.riderId = order.riderId;
      ratingPayload.riderRating = riderStars;
    }

    let ratingDoc;
    try {
      ratingDoc = await Rating.create(ratingPayload);
    } catch (e) {
      if (e.code === 11000 && e.keyPattern && e.keyPattern.orderId) {
        const dup = await Rating.findOne({ orderId: oid });
        if (dup && String(dup.patientId) === String(req.user._id)) {
          await Order.findByIdAndUpdate(oid, { isRated: true });
          return res.status(200).json({ success: true, rating: dup, alreadySubmitted: true });
        }
      }
      throw e;
    }

    // Recalculate pharmacy average rating
    const allRatings = await Rating.find({ pharmacyId: order.pharmacyId });
    const avg = allRatings.reduce((sum, r) => sum + r.rating, 0) / allRatings.length;

    await Pharmacy.findByIdAndUpdate(order.pharmacyId, {
      averageRating: Math.round(avg * 10) / 10,
      totalRatings:  allRatings.length,
    });

    if (riderStars != null) {
      const rider = await Rider.findById(order.riderId).select('averageRiderRating riderRatingCount');
      if (rider) {
        const oldC   = rider.riderRatingCount   || 0;
        const oldAvg = rider.averageRiderRating || 0;
        const newC   = oldC + 1;
        const newAvg = oldC === 0 ? riderStars : (oldAvg * oldC + riderStars) / newC;
        await Rider.findByIdAndUpdate(order.riderId, {
          averageRiderRating: Math.round(newAvg * 10) / 10,
          riderRatingCount:   newC,
        });
      }
    }

    // Mark order as rated
    await Order.findByIdAndUpdate(oid, { isRated: true });

    res.status(201).json({ success: true, rating: ratingDoc });
  } catch (err) { next(err); }
};

// ─── GET /api/rating/pharmacy/:id ─────────────────────────────────────────────
exports.getPharmacyRatings = async (req, res, next) => {
  try {
    const ratings = await Rating.find({ pharmacyId: req.params.id })
      .populate('patientId', 'name')
      .sort({ createdAt: -1 })
      .limit(50);

    const pharmacy = await Pharmacy.findById(req.params.id)
      .select('pharmacyName averageRating totalRatings');

    res.json({ success: true, pharmacy, ratings });
  } catch (err) { next(err); }
};
