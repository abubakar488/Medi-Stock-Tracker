/**
 * ╔══════════════════════════════════════════════════════════════╗
 * ║        PHARMACY API ADAPTER SERVICE — Production Ready       ║
 * ║                                                              ║
 * ║  Industry-standard Adapter Pattern implementation.           ║
 * ║  Maps different pharmacy API response formats to our         ║
 * ║  internal standard schema.                                   ║
 * ║                                                              ║
 * ║  Standard Schema:                                            ║
 * ║  { medicine_name, quantity, price, generic_name,            ║
 * ║    manufacturer, unit, expiry_date, description }            ║
 * ╚══════════════════════════════════════════════════════════════╝
 */

const axios = require('axios');

// ─── Adapter Functions ────────────────────────────────────────────────────────

// Format: { medicine_name, quantity, price, expiry_date, generic_name, ... }
function mapStandard(item) {
  return {
    name:         String(item.medicine_name || item.name         || '').trim(),
    genericName:  String(item.generic_name  || item.genericName  || '').trim(),
    manufacturer: String(item.manufacturer  || '').trim(),
    price:        parseFloat(item.price)    || 0,
    quantity:     parseInt(item.quantity    || item.stock || 0)  || 0,
    unit:         String(item.unit          || 'tablets').trim(),
    expiryDate:   item.expiry_date          || item.expiryDate   || null,
    description:  String(item.description   || '').trim(),
    imageUrl:     String(item.image_url     || item.imageUrl     || '').trim(),
  };
}

// Format: { name, qty, cost, exp_date, generic, mfg }
function mapPharmacyA(item) {
  return {
    name:         String(item.name    || '').trim(),
    genericName:  String(item.generic || '').trim(),
    manufacturer: String(item.mfg     || '').trim(),
    price:        parseFloat(item.cost) || 0,
    quantity:     parseInt(item.qty   || 0) || 0,
    unit:         String(item.unit    || 'tablets').trim(),
    expiryDate:   item.exp_date       || null,
    description:  String(item.desc    || '').trim(),
    imageUrl:     String(item.img     || '').trim(),
  };
}

// Format: { medicine, stock, price_per_unit, expires_on, generic_name, company }
function mapPharmacyB(item) {
  return {
    name:         String(item.medicine     || '').trim(),
    genericName:  String(item.generic_name || '').trim(),
    manufacturer: String(item.company      || '').trim(),
    price:        parseFloat(item.price_per_unit) || 0,
    quantity:     parseInt(item.stock      || 0) || 0,
    unit:         String(item.unit         || 'tablets').trim(),
    expiryDate:   item.expires_on          || null,
    description:  String(item.details      || '').trim(),
    imageUrl:     String(item.image        || '').trim(),
  };
}

// Format: Auto-detect — tries all known common field names
function mapCustom(item) {
  return {
    name: String(
      item.medicine_name || item.name || item.medicine ||
      item.drug_name     || item.item || ''
    ).trim(),
    genericName: String(
      item.generic_name || item.generic || item.genericName || item.inn || ''
    ).trim(),
    manufacturer: String(
      item.manufacturer || item.company || item.mfg || item.brand || ''
    ).trim(),
    price: parseFloat(
      item.price || item.cost || item.price_per_unit || item.rate || 0
    ) || 0,
    quantity: parseInt(
      item.quantity || item.stock || item.qty || item.available || 0
    ) || 0,
    unit: String(
      item.unit || item.form || item.dosage_form || 'tablets'
    ).trim(),
    expiryDate:
      item.expiry_date || item.expiryDate || item.expires_on ||
      item.exp_date    || item.expiry     || null,
    description: String(
      item.description || item.details || item.indication || item.desc || ''
    ).trim(),
    imageUrl: String(
      item.image_url || item.imageUrl || item.image || item.img || ''
    ).trim(),
  };
}

// ─── Adapter Registry ─────────────────────────────────────────────────────────
const ADAPTERS = {
  standard:  mapStandard,
  pharmacyA: mapPharmacyA,
  pharmacyB: mapPharmacyB,
  custom:    mapCustom,
};

// ─── Unwrap API Response ──────────────────────────────────────────────────────
// Handles many common response shapes:
// [] | { data: [] } | { medicines: [] } | { results: [] } | { items: [] }
function unwrapResponse(responseData) {
  if (Array.isArray(responseData)) return responseData;
  const keys = ['data', 'medicines', 'results', 'items', 'products', 'inventory', 'drugs'];
  for (const key of keys) {
    if (Array.isArray(responseData[key])) return responseData[key];
  }
  // Last resort: if it's a single object that looks like a medicine, wrap it
  if (responseData && typeof responseData === 'object' && responseData.name) {
    return [responseData];
  }
  return [];
}

// ─── Main Fetch Function ──────────────────────────────────────────────────────
/**
 * Fetch medicines from pharmacy's external API.
 * Appends search term as query param, maps response to our standard format.
 *
 * @param {string} apiUrl     - e.g. "https://abcpharmacy.com/api/medicines"
 * @param {string} apiType    - 'standard' | 'pharmacyA' | 'pharmacyB' | 'custom'
 * @param {string} searchTerm - Medicine name to search (e.g. "panadol")
 * @returns {Array}           - Standardized medicine objects
 */
async function fetchFromPharmacyApi(apiUrl, apiType, searchTerm) {
  const mapFn = ADAPTERS[apiType] || mapCustom;

  // Build search URL — append ?q=term (most REST APIs accept this)
  let fetchUrl = apiUrl;
  try {
    const u = new URL(apiUrl);
    u.searchParams.set('q', searchTerm);
    fetchUrl = u.toString();
  } catch (_) {
    const sep = apiUrl.includes('?') ? '&' : '?';
    fetchUrl = `${apiUrl}${sep}q=${encodeURIComponent(searchTerm)}`;
  }

  let response;
  try {
    response = await axios.get(fetchUrl, {
      timeout: 10000,   // 10 seconds
      headers: {
        'Accept':     'application/json',
        'User-Agent': 'MediStock-Tracker/1.0',
      },
      // Don't throw on 4xx — handle them gracefully below
      validateStatus: status => status < 500,
    });
  } catch (networkErr) {
    // ECONNREFUSED, ETIMEDOUT, ENOTFOUND, etc.
    const msg = networkErr.code === 'ECONNABORTED'
      ? `API timed out after 10 seconds (${apiUrl})`
      : `Cannot reach pharmacy API: ${networkErr.message}`;
    throw new Error(msg);
  }

  if (response.status === 404) {
    throw new Error(`API endpoint not found (404): ${fetchUrl}`);
  }
  if (response.status === 401 || response.status === 403) {
    throw new Error(`API authentication failed (${response.status}). Check API credentials.`);
  }
  if (response.status >= 400) {
    throw new Error(`API returned error ${response.status}.`);
  }

  const rawItems = unwrapResponse(response.data);
  if (!Array.isArray(rawItems) || rawItems.length === 0) return [];

  const now = new Date();
  const lowerTerm = searchTerm.toLowerCase();

  return rawItems
    .map(item => { try { return mapFn(item); } catch { return null; } })
    .filter(Boolean)
    .filter(m =>
      // Client-side filter too (API may not support search params)
      m.name.toLowerCase().includes(lowerTerm) ||
      m.genericName.toLowerCase().includes(lowerTerm)
    )
    .filter(m =>
      m.quantity > 0 &&
      (!m.expiryDate || new Date(m.expiryDate) > now)
    )
    .slice(0, 10);
}

// ─── API Connection Test ──────────────────────────────────────────────────────
/**
 * Tests if a pharmacy API URL is reachable and returns parseable data.
 * Called during pharmacy registration to validate the URL before saving.
 */
async function testPharmacyApiConnection(apiUrl, apiType) {
  try {
    const results = await fetchFromPharmacyApi(apiUrl, apiType || 'standard', 'panadol');
    return {
      success: true,
      message: `API connected successfully! ${results.length > 0 ? `Found ${results.length} medicines.` : 'No medicines found for test query, but API is reachable.'}`,
    };
  } catch (err) {
    return { success: false, message: err.message };
  }
}

module.exports = { fetchFromPharmacyApi, testPharmacyApiConnection, ADAPTERS };
