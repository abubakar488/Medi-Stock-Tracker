/**
 * MedicineMaster — Global Pakistan Medicines Database
 * ─────────────────────────────────────────────────────
 * This is a READ-ONLY master reference collection.
 * Seeded once from the Pakistan Medicines Dataset CSV.
 * Pharmacy inventory references medicines from here via medicineId.
 * 
 * Text index on name + genericName enables fast autocomplete search.
 */
const mongoose = require('mongoose');

const MedicineMasterSchema = new mongoose.Schema(
  {
    name:                { type: String, required: true, trim: true },
    manufacturer:        { type: String, trim: true, default: '' },
    strength:            { type: String, trim: true, default: '' },
    form:                { type: String, trim: true, default: '' },       // Tablet, Capsule, Gel, etc.
    indication:          { type: String, trim: true, default: '' },       // What it treats
    sideEffects:         { type: String, trim: true, default: '' },
    ageRestriction:      { type: String, trim: true, default: 'All ages' },
    prescriptionRequired:{ type: Boolean, default: false },
    suggestedPrice:      { type: Number, default: null },                 // Reference price (PKR)
    availableIn:         { type: String, default: 'All cities' },
  },
  { timestamps: true }
);

// ── Text index for fast autocomplete search ─────────────────────────────────
// This allows: db.medicinemaster.find({ $text: { $search: "panadol" } })
MedicineMasterSchema.index({ name: 'text', manufacturer: 'text' }, {
  weights: { name: 10, manufacturer: 1 },  // name matches rank higher
  name: 'medicine_text_search',
});

// ── Regular index for regex-based autocomplete (as-you-type) ────────────────
MedicineMasterSchema.index({ name: 1 });

module.exports = mongoose.model('MedicineMaster', MedicineMasterSchema);
