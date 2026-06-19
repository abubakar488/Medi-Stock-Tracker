const Pharmacy        = require('../models/Pharmacy');
const HostedInventory = require('../models/HostedInventory');
const { fetchFromPharmacyApi, testPharmacyApiConnection } = require('../services/apiAdapterService');
const { sendOtpEmail, sendOtpSms, verifyOtp } = require('../services/otpService');

// ─── In-memory pending pharmacy registrations ─────────────────────────────────
// Key: email, Value: { formData, certificateUrl }
const pendingPharmacies = new Map();

// ─── POST /api/pharmacy/verify-api ────────────────────────────────────────────
exports.verifyApiConnection = async (req, res, next) => {
  try {
    const { apiUrl, apiType } = req.body;
    if (!apiUrl || !apiUrl.trim())
      return res.status(400).json({ success: false, message: 'API URL is required.' });

    const trimmed = apiUrl.trim();
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://'))
      return res.status(400).json({ success: false, message: 'Invalid URL. Must start with http:// or https://' });

    const testResult = await testPharmacyApiConnection(trimmed, apiType || 'standard');
    if (!testResult.success)
      return res.status(400).json({ success: false, message: testResult.message });
    res.json({ success: true, message: testResult.message });
  } catch (err) { next(err); }
};

// ─── POST /api/pharmacy/send-register-otp ────────────────────────────────────
// Step 1: Validate form, upload file, send OTP
exports.sendPharmacyRegisterOtp = async (req, res, next) => {
  try {
    const {
      pharmacyName, ownerName, address, email, contactNumber,
      licenseNumber, password, latitude, longitude,
      inventoryType, apiUrl, apiType,
    } = req.body;
    const otpMethod = req.body.otpMethod === 'sms' ? 'sms' : 'email';

    if (!pharmacyName || !ownerName || !address || !contactNumber ||
        !licenseNumber || !password || !latitude || !longitude)
      return res.status(400).json({ success: false, message: 'All fields are required.' });
    if (otpMethod === 'email' && !email)
      return res.status(400).json({ success: false, message: 'Email is required for email OTP.' });

    const invType = inventoryType || 'hosted';
    if (!['api', 'hosted'].includes(invType))
      return res.status(400).json({ success: false, message: 'Invalid inventory type.' });

    if (invType === 'api' && (!apiUrl || !apiUrl.trim()))
      return res.status(400).json({ success: false, message: 'API URL is required when using your own API.' });

    if (email && await Pharmacy.findOne({ email }))
      return res.status(400).json({ success: false, message: 'Email already registered.' });
    if (await Pharmacy.findOne({ licenseNumber }))
      return res.status(400).json({ success: false, message: 'License number already registered.' });

    if (!req.file)
      return res.status(400).json({ success: false, message: 'License certificate image is required.' });

    const certificateUrl = req.file.path;

    if (invType === 'api') {
      const testResult = await testPharmacyApiConnection(apiUrl.trim(), apiType || 'standard');
      if (!testResult.success)
        return res.status(400).json({ success: false, message: `API verification failed: ${testResult.message}` });
    }

    // Store pending registration data
    pendingPharmacies.set(contactNumber, {
      pharmacyName, ownerName, address, email, contactNumber,
      licenseNumber, password, latitude, longitude,
      inventoryType: invType,
      apiUrl: invType === 'api' ? apiUrl.trim() : null,
      apiType: invType === 'api' ? (apiType || 'standard') : 'standard',
      otpMethod,
      certificateUrl,
    });

    if (otpMethod === 'sms') {
      await sendOtpSms(contactNumber, 'pharmacy_register');
      return res.json({ success: true, message: 'OTP sent to your phone number via SMS.' });
    }

    await sendOtpEmail(email, 'pharmacy_register');
    res.json({ success: true, message: 'OTP sent to your email. Please verify within 3 minutes.' });
  } catch (err) { next(err); }
};

// ─── POST /api/pharmacy/verify-register-otp ──────────────────────────────────
// Step 2: Verify OTP → create pharmacy account
exports.verifyPharmacyRegisterOtp = async (req, res, next) => {
  try {
    const { email, contactNumber, phone, otp } = req.body;
    const phoneKey = contactNumber || phone;
    if (!otp) return res.status(400).json({ success: false, message: 'OTP is required.' });

    let pendingKey = phoneKey;
    let pending = phoneKey ? pendingPharmacies.get(phoneKey) : null;
    if (!pending && email) {
      for (const [key, val] of pendingPharmacies.entries()) {
        if ((val?.email || '').toLowerCase() === String(email).toLowerCase()) {
          pendingKey = key;
          pending = val;
          break;
        }
      }
    }
    if (!pending)
      return res.status(400).json({ success: false, message: 'Session expired. Please register again.' });

    const identifier = pending.otpMethod === 'sms' ? pending.contactNumber : pending.email;
    const result = verifyOtp(identifier, otp, 'pharmacy_register');
    if (!result.valid)
      return res.status(400).json({ success: false, message: result.reason });

    pendingPharmacies.delete(pendingKey);

    // Double-check duplicates
    if (await Pharmacy.findOne({ email: pending.email }))
      return res.status(400).json({ success: false, message: 'Email already registered.' });

    const pharmacy = await Pharmacy.create({
      pharmacyName:       pending.pharmacyName,
      ownerName:          pending.ownerName,
      address:            pending.address,
      email:              pending.email,
      contactNumber:      pending.contactNumber,
      licenseNumber:      pending.licenseNumber,
      licenseCertificate: pending.certificateUrl,
      location: {
        type:        'Point',
        coordinates: [parseFloat(pending.longitude), parseFloat(pending.latitude)],
      },
      inventoryType: pending.inventoryType,
      apiUrl:        pending.apiUrl,
      apiType:       pending.apiType,
      password:      pending.password,
      status:        'unverified',
    });

    res.status(201).json({
      success:    true,
      message:    'Pharmacy registered successfully. Awaiting admin approval.',
      pharmacyId: pharmacy._id,
    });
  } catch (err) { next(err); }
};

// ─── POST /api/pharmacy/resend-register-otp ──────────────────────────────────
exports.resendPharmacyRegisterOtp = async (req, res, next) => {
  try {
    const { email, contactNumber, phone } = req.body;
    const phoneKey = contactNumber || phone;

    let pending = phoneKey ? pendingPharmacies.get(phoneKey) : null;
    if (!pending && email) {
      for (const [, val] of pendingPharmacies.entries()) {
        if ((val?.email || '').toLowerCase() === String(email).toLowerCase()) {
          pending = val;
          break;
        }
      }
    }
    if (!pending)
      return res.status(400).json({ success: false, message: 'No pending registration. Please start registration again.' });

    if (pending.otpMethod === 'sms') {
      await sendOtpSms(pending.contactNumber, 'pharmacy_register');
      return res.json({ success: true, message: 'OTP resent to your phone number via SMS.' });
    }

    await sendOtpEmail(pending.email, 'pharmacy_register');
    res.json({ success: true, message: 'OTP resent to your email.' });
  } catch (err) { next(err); }
};

exports.getProfile = async (req, res, next) => {
  try {
    const pharmacy = await Pharmacy.findById(req.user._id)
      .select('-password');
    res.json({ success: true, pharmacy });
  } catch (err) { next(err); }
};

// ─── PUT /api/pharmacy/profile ────────────────────────────────────────────────
exports.updateProfile = async (req, res, next) => {
  try {
    const allowed = ['pharmacyName', 'ownerName', 'address', 'contactNumber'];
    const updates = {};
    allowed.forEach(f => { if (req.body[f] !== undefined) updates[f] = req.body[f]; });

    const pharmacy = await Pharmacy.findByIdAndUpdate(
      req.user._id, updates, { new: true, runValidators: true }
    ).select('-password');

    res.json({ success: true, pharmacy });
  } catch (err) { next(err); }
};

// ═══════════════════════════════════════════════════════════════════════════════
//  HOSTED INVENTORY CRUD — only for pharmacies with inventoryType === 'hosted'
// ═══════════════════════════════════════════════════════════════════════════════

// Helper: ensure pharmacy uses hosted inventory
const requireHosted = async (pharmacyId, res) => {
  const pharmacy = await Pharmacy.findById(pharmacyId).select('inventoryType status');
  if (!pharmacy) { res.status(404).json({ success: false, message: 'Pharmacy not found.' }); return null; }
  if (pharmacy.status !== 'approved') { res.status(403).json({ success: false, message: 'Pharmacy not approved yet.' }); return null; }
  if (pharmacy.inventoryType !== 'hosted') {
    res.status(400).json({ success: false, message: 'This pharmacy uses an external API for inventory. Manage inventory via your own API.' });
    return null;
  }
  return pharmacy;
};

// ─── GET /api/pharmacy/inventory ──────────────────────────────────────────────
exports.getInventory = async (req, res, next) => {
  try {
    const ph = await requireHosted(req.user._id, res);
    if (!ph) return;

    const { page = 1, limit = 20, search } = req.query;
    const filter = { pharmacyId: req.user._id };
    if (search) {
      filter.$or = [
        { name:        { $regex: search, $options: 'i' } },
        { genericName: { $regex: search, $options: 'i' } },
      ];
    }

    const skip  = (parseInt(page) - 1) * parseInt(limit);
    const total = await HostedInventory.countDocuments(filter);
    const items = await HostedInventory.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .lean();

    res.json({
      success: true,
      total,
      page:    parseInt(page),
      pages:   Math.ceil(total / parseInt(limit)),
      items,
    });
  } catch (err) { next(err); }
};

// ─── POST /api/pharmacy/inventory ─────────────────────────────────────────────
exports.addMedicine = async (req, res, next) => {
  try {
    const ph = await requireHosted(req.user._id, res);
    if (!ph) return;

    const { name, genericName, manufacturer, category, price, quantity, unit, expiryDate, batchNumber, description, imageUrl } = req.body;

    if (!name || price == null || quantity == null || !expiryDate)
      return res.status(400).json({ success: false, message: 'name, price, quantity and expiryDate are required.' });

    const medicine = await HostedInventory.create({
      pharmacyId: req.user._id,
      name: name.trim(),
      genericName: genericName || '',
      manufacturer: manufacturer || '',
      category: category || '',
      price:    parseFloat(price),
      quantity: parseInt(quantity),
      unit:     unit || 'tablets',
      expiryDate: new Date(expiryDate),
      batchNumber: batchNumber || '',
      description: description || '',
      imageUrl:    imageUrl || '',
    });

    res.status(201).json({ success: true, medicine });
  } catch (err) { next(err); }
};

// ─── PUT /api/pharmacy/inventory/:id ──────────────────────────────────────────
exports.updateMedicine = async (req, res, next) => {
  try {
    const ph = await requireHosted(req.user._id, res);
    if (!ph) return;

    const medicine = await HostedInventory.findOne({ _id: req.params.id, pharmacyId: req.user._id });
    if (!medicine)
      return res.status(404).json({ success: false, message: 'Medicine not found in your inventory.' });

    const allowed = ['name','genericName','manufacturer','category','price','quantity','unit','expiryDate','batchNumber','description','imageUrl'];
    allowed.forEach(f => {
      if (req.body[f] !== undefined) medicine[f] = req.body[f];
    });
    if (req.body.expiryDate) medicine.expiryDate = new Date(req.body.expiryDate);

    await medicine.save();
    res.json({ success: true, medicine });
  } catch (err) { next(err); }
};

// ─── DELETE /api/pharmacy/inventory/:id ───────────────────────────────────────
exports.deleteMedicine = async (req, res, next) => {
  try {
    const ph = await requireHosted(req.user._id, res);
    if (!ph) return;

    const result = await HostedInventory.findOneAndDelete({ _id: req.params.id, pharmacyId: req.user._id });
    if (!result)
      return res.status(404).json({ success: false, message: 'Medicine not found in your inventory.' });

    res.json({ success: true, message: 'Medicine deleted from inventory.' });
  } catch (err) { next(err); }
};

// ─── POST /api/pharmacy/inventory/import ─────────────────────────────────────
// multipart field "file" — CSV or Excel (.xlsx / .xls). Query: ?mode=strict (no insert if any row invalid)
exports.bulkImportInventory = async (req, res, next) => {
  try {
    const ph = await requireHosted(req.user._id, res);
    if (!ph) return;

    if (!req.file?.buffer)
      return res.status(400).json({
        success: false,
        message: 'No file uploaded. Send one file as multipart field "file" (CSV or Excel).',
      });

    const strict = req.query.mode === 'strict' || req.body?.mode === 'strict';
    const { importInventoryFromFile } = require('../services/inventoryImportService');
    const result = await importInventoryFromFile(req.file.buffer, req.file.originalname, req.user._id, { strict });

    const msg = result.message || '';
    const fatalFile =
      msg.includes('Missing required column') ||
      msg.includes('Too many rows') ||
      msg.includes('No data rows found') ||
      msg.includes('Failed to read file') ||
      msg.includes('Unsupported file');
    const strictBlock = msg.includes('Strict mode');
    const status = result.imported > 0 ? 200 : fatalFile || strictBlock ? 400 : 200;

    res.status(status).json({
      success: result.success,
      message: result.message,
      imported: result.imported,
      rowsAnalysed: result.rowsAnalysed,
      emptyRowsSkipped: result.emptyRowsSkipped,
      rowErrors: result.rowErrors,
    });
  } catch (err) { next(err); }
};
