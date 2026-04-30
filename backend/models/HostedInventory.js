/**
 * HostedInventory
 * ───────────────
 * Used when a pharmacy has NO own API (inventoryType === 'hosted').
 * Each document represents ONE medicine in ONE pharmacy's inventory.
 * The pharmacyId field ensures every pharmacy's stock is isolated.
 */
const mongoose = require('mongoose');

const HostedInventorySchema = new mongoose.Schema(
  {
    pharmacyId:   { type: mongoose.Schema.Types.ObjectId, ref: 'Pharmacy', required: true, index: true },
    name:         { type: String, required: true, trim: true },
    genericName:  { type: String, trim: true, default: '' },
    manufacturer: { type: String, trim: true, default: '' },
    category:     { type: String, trim: true, default: '' },
    price:        { type: Number, required: true, min: 0 },
    quantity:     { type: Number, required: true, default: 0, min: 0 },
    unit:         { type: String, default: 'tablets' },
    expiryDate:   { type: Date, required: true },
    batchNumber:  { type: String, default: '' },
    description:  { type: String, default: '' },
    imageUrl:     { type: String, default: '' },
  },
  { timestamps: true }
);

// Compound index for fast per-pharmacy medicine searches
HostedInventorySchema.index({ pharmacyId: 1, name: 1 });
HostedInventorySchema.index({ pharmacyId: 1, quantity: 1, expiryDate: 1 });

module.exports = mongoose.model('HostedInventory', HostedInventorySchema);
