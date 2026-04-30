/**
 * MedicineMaster Controller
 * ──────────────────────────
 * Provides autocomplete/search for the global Pakistan medicines database.
 * Used by pharmacy dashboard when adding medicines to hosted inventory.
 */
const MedicineMaster = require('../models/MedicineMaster');

// ─── GET /api/medicines-master/search?q=pan ──────────────────────────────────
// Returns top 10 matches for autocomplete (as-you-type, min 2 chars)
exports.autocomplete = async (req, res, next) => {
  try {
    const { q } = req.query;

    if (!q || q.trim().length < 2) {
      return res.json({ success: true, results: [] });
    }

    const term = q.trim();

    // Regex search on name field — fast with index, supports partial match
    // e.g. "pan" matches "Panadol", "Panadol Extra", "Panadol Extend"
    const results = await MedicineMaster.find({
      name: { $regex: term, $options: 'i' },
    })
    .select('_id name manufacturer strength form indication prescriptionRequired suggestedPrice')
    .limit(10)
    .lean();

    res.json({ success: true, results });
  } catch (err) { next(err); }
};

// ─── GET /api/medicines-master/:id ───────────────────────────────────────────
// Get full details for a selected medicine (to pre-fill the add form)
exports.getById = async (req, res, next) => {
  try {
    const medicine = await MedicineMaster.findById(req.params.id).lean();
    if (!medicine)
      return res.status(404).json({ success: false, message: 'Medicine not found.' });

    res.json({ success: true, medicine });
  } catch (err) { next(err); }
};
