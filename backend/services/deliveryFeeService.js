function envNum(key, fallback) {
  const n = Number(process.env[key]);
  return Number.isFinite(n) ? n : fallback;
}

function getSettings() {
  return {
    baseFee: envNum('RIDER_BASE_FEE', 120),
    baseKm: envNum('RIDER_BASE_KM', 5),
    extraPerKm: envNum('RIDER_EXTRA_PER_KM', 25),
  };
}

/** Pharmacy-employed riders: delivery is always free for the patient. */
const PHARMACY_RIDER_DELIVERY_FEE = 0;

function calculateDeliveryFee(distanceKm) {
  const { baseFee, baseKm, extraPerKm } = getSettings();
  const km = Number(distanceKm);
  const distance = Number.isFinite(km) && km >= 0 ? km : 0;

  if (distance <= baseKm) return baseFee;

  const extraKm = distance - baseKm;
  const fee = baseFee + extraKm * extraPerKm;
  return Math.ceil(fee);
}

/** Independent riders: distance-based fee. Pharmacy riders: always 0. */
function deliveryFeeForRiderType(riderType, distanceKm) {
  if (riderType === 'pharmacy' || !riderType) return PHARMACY_RIDER_DELIVERY_FEE;
  if (distanceKm == null || !Number.isFinite(Number(distanceKm))) return 0;
  return calculateDeliveryFee(distanceKm);
}

function getFeeBreakdown(distanceKm) {
  const { baseFee, baseKm, extraPerKm } = getSettings();
  const km = Number(distanceKm);
  const distance = Number.isFinite(km) && km >= 0 ? km : 0;
  const extraKm = Math.max(0, distance - baseKm);
  const extraCharge = extraKm * extraPerKm;

  return {
    distanceKm: distance,
    baseFee,
    baseKm,
    extraKm,
    extraCharge,
    totalFee: calculateDeliveryFee(distance),
  };
}

module.exports = {
  PHARMACY_RIDER_DELIVERY_FEE,
  calculateDeliveryFee,
  deliveryFeeForRiderType,
  getFeeBreakdown,
};
