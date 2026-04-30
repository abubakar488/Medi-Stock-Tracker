const { searchMedicinesAcrossPharmacies } = require('../services/multiDbSearch');

// ─── GET /api/medicine/search?q=panadol&lat=31.52&lng=74.35 ──────────────────
exports.search = async (req, res, next) => {
  try {
    const { q, lat, lng } = req.query;

    if (!q || q.trim().length < 2)
      return res.status(400).json({
        success: false,
        message: 'Please enter at least 2 characters to search.',
      });

    const patientLat = lat ? parseFloat(lat) : null;
    const patientLng = lng ? parseFloat(lng) : null;

    const results = await searchMedicinesAcrossPharmacies(q.trim(), patientLat, patientLng);

    res.json({
      success: true,
      query:   q.trim(),
      count:   results.length,
      results,
    });
  } catch (err) { next(err); }
};
