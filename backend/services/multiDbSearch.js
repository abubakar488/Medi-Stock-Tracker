/**
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║           UNIFIED MEDICINE SEARCH ENGINE                         ║
 * ║                                                                  ║
 * ║  Supports TWO inventory types per pharmacy:                      ║
 * ║                                                                  ║
 * ║  1. HOSTED  → No API. Medicines stored in OUR central DB         ║
 * ║               in the HostedInventory collection, per pharmacyId. ║
 * ║                                                                  ║
 * ║  2. API     → Pharmacy has their own external API.               ║
 * ║               We fetch + normalize via the adapter layer.        ║
 * ║                                                                  ║
 * ║  Both paths return the same structure so the rest of the         ║
 * ║  app (search endpoint, patient app) needs zero changes.          ║
 * ╚══════════════════════════════════════════════════════════════════╝
 */

const Pharmacy         = require('../models/Pharmacy');
const HostedInventory  = require('../models/HostedInventory');
const { fetchFromPharmacyApi } = require('./apiAdapterService');
const { calculateHaversineDistance } = require('./distanceService');

// ─── Main Search Function ─────────────────────────────────────────────────────
const searchMedicinesAcrossPharmacies = async (medicineName, patientLat, patientLng) => {
  const pharmacies = await Pharmacy.find({ status: 'approved' })
    .select('_id pharmacyName address location averageRating totalRatings contactNumber inventoryType apiUrl apiType')
    .lean();

  if (!pharmacies.length) return [];

  const searchPromises = pharmacies.map(p =>
    queryPharmacy(p, medicineName, patientLat, patientLng)
  );

  const settled = await Promise.allSettled(searchPromises);

  const results = settled
    .filter(r => r.status === 'fulfilled' && r.value !== null)
    .map(r => r.value);

  results.sort((a, b) => {
    if (a.distance === null) return 1;
    if (b.distance === null) return -1;
    return a.distance - b.distance;
  });

  return results;
};

// ─── Route to correct search method based on inventoryType ───────────────────
const queryPharmacy = async (pharmacy, medicineName, patientLat, patientLng) => {
  try {
    let medicines;

    if (pharmacy.inventoryType === 'api' && pharmacy.apiUrl) {
      medicines = await queryViaApi(pharmacy, medicineName);
    } else {
      medicines = await queryHostedInventory(pharmacy, medicineName);
    }

    if (!medicines || !medicines.length) return null;

    let distance = null;
    if (patientLat != null && patientLng != null && pharmacy.location?.coordinates?.length === 2) {
      const [pharmLng, pharmLat] = pharmacy.location.coordinates;
      distance = calculateHaversineDistance(patientLat, patientLng, pharmLat, pharmLng);
    }

    return {
      pharmacyId:    pharmacy._id,
      pharmacyName:  pharmacy.pharmacyName,
      address:       pharmacy.address,
      contactNumber: pharmacy.contactNumber,
      location:      pharmacy.location,
      averageRating: pharmacy.averageRating,
      totalRatings:  pharmacy.totalRatings,
      inventoryType: pharmacy.inventoryType,
      distance,
      medicines:     medicines.map(m => ({
        id:           m._id || m.id || null,
        name:         m.name,
        genericName:  m.genericName  || '',
        price:        m.price,
        quantity:     m.quantity,
        unit:         m.unit         || 'tablets',
        manufacturer: m.manufacturer || '',
        expiryDate:   m.expiryDate   || null,
        description:  m.description  || '',
        imageUrl:     m.imageUrl     || '',
      })),
    };
  } catch (error) {
    console.error(`[Search] Pharmacy "${pharmacy.pharmacyName}" failed: ${error.message}`);
    return null;
  }
};

// ─── HOSTED: query our own HostedInventory collection ────────────────────────
const queryHostedInventory = async (pharmacy, medicineName) => {
  const now = new Date();
  return HostedInventory.find({
    pharmacyId: pharmacy._id,
    $or: [
      { name:        { $regex: medicineName, $options: 'i' } },
      { genericName: { $regex: medicineName, $options: 'i' } },
    ],
    quantity:   { $gt: 0 },
    expiryDate: { $gt: now },
  })
  .select('_id name genericName price quantity unit manufacturer expiryDate description imageUrl')
  .limit(10)
  .lean();
};

// ─── API: fetch from external pharmacy API + normalize ───────────────────────
const queryViaApi = async (pharmacy, medicineName) => {
  return fetchFromPharmacyApi(pharmacy.apiUrl, pharmacy.apiType || 'standard', medicineName);
};

module.exports = { searchMedicinesAcrossPharmacies };
