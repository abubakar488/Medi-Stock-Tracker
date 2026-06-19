const User     = require('../models/User');
const Pharmacy = require('../models/Pharmacy');
const Rider    = require('../models/Rider');
const { generateToken } = require('../middleware/auth');
const { sendOtpEmail, sendOtpSms, verifyOtp, consumeOtp } = require('../services/otpService');

/** Normalize common Pakistan local formats to E.164 (+92…). */
function normalizePhone(input) {
  if (input == null) return '';
  const s = String(input).replace(/\s/g, '');
  if (!s) return '';
  if (s.startsWith('+')) return s;
  if (s.startsWith('0') && s.length >= 10) return `+92${s.slice(1)}`;
  if (s.startsWith('92')) return `+${s}`;
  return s;
}

// ─── In-memory pending registrations (until OTP confirmed) ───────────────────
const pendingPatients = new Map();
const pendingIndependentRiders = new Map();

function pendingLookupByEmail(map, email) {
  for (const [key, value] of map.entries()) {
    if ((value?.email || '').toLowerCase() === String(email || '').toLowerCase()) {
      return { key, value };
    }
  }
  return null;
}

// ══════════════════════════════════════════════════════════════════════════════
//  PATIENT AUTH
// ══════════════════════════════════════════════════════════════════════════════

// ─── POST /api/auth/patient/send-register-otp ────────────────────────────────
exports.sendPatientRegisterOtp = async (req, res, next) => {
  try {
    const { name, phone, email, password } = req.body;
    const otpMethod = req.body.otpMethod === 'sms' ? 'sms' : 'email';
    if (!name || !phone || !password)
      return res.status(400).json({ success: false, message: 'Name, phone and password are required.' });
    if (otpMethod === 'email' && !email)
      return res.status(400).json({ success: false, message: 'Email is required for email OTP.' });

    if (await User.findOne({ phone }))
      return res.status(400).json({ success: false, message: 'Phone number already registered.' });
    if (email && await User.findOne({ email }))
      return res.status(400).json({ success: false, message: 'Email already registered.' });

    pendingPatients.set(phone, { name, phone, email, password, otpMethod });
    if (otpMethod === 'sms') {
      await sendOtpSms(phone, 'patient_register');
      return res.json({ success: true, message: 'OTP sent to your phone number via SMS.' });
    }

    await sendOtpEmail(email, 'patient_register');
    res.json({ success: true, message: 'OTP sent to your email. Please verify within 3 minutes.' });
  } catch (err) { next(err); }
};

// ─── POST /api/auth/patient/verify-register-otp ──────────────────────────────
exports.verifyPatientRegisterOtp = async (req, res, next) => {
  try {
    const { phone, email, otp } = req.body;
    if (!otp) return res.status(400).json({ success: false, message: 'OTP is required.' });

    let pendingKey = phone;
    let pending = phone ? pendingPatients.get(phone) : null;
    if (!pending && email) {
      const found = pendingLookupByEmail(pendingPatients, email);
      if (found) {
        pendingKey = found.key;
        pending = found.value;
      }
    }
    if (!pending)
      return res.status(400).json({ success: false, message: 'Session expired. Please register again.' });

    const identifier = pending.otpMethod === 'sms' ? pending.phone : pending.email;
    const result = verifyOtp(identifier, otp, 'patient_register');
    if (!result.valid)
      return res.status(400).json({ success: false, message: result.reason });

    pendingPatients.delete(pendingKey);

    const { otpMethod: _otpMethod, ...patientPayload } = pending;
    const user  = await User.create({ ...patientPayload, role: 'patient' });
    const token = generateToken(user._id, 'patient');

    res.status(201).json({
      success: true,
      token,
      user: { id: user._id, name: user.name, phone: user.phone, email: user.email, role: 'patient' },
    });
  } catch (err) { next(err); }
};

// ─── POST /api/auth/patient/resend-register-otp ──────────────────────────────
exports.resendPatientRegisterOtp = async (req, res, next) => {
  try {
    const { phone, email } = req.body;
    let pendingKey = phone;
    let pending = phone ? pendingPatients.get(phone) : null;
    if (!pending && email) {
      const found = pendingLookupByEmail(pendingPatients, email);
      if (found) {
        pendingKey = found.key;
        pending = found.value;
      }
    }
    if (!pending)
      return res.status(400).json({ success: false, message: 'No pending registration. Please start registration again.' });

    if (pending.otpMethod === 'sms') {
      await sendOtpSms(pending.phone, 'patient_register');
      return res.json({ success: true, message: 'OTP resent to your phone number via SMS.' });
    }

    await sendOtpEmail(pending.email, 'patient_register');
    pendingPatients.set(pendingKey, pending);
    res.json({ success: true, message: 'OTP resent to your email.' });
  } catch (err) { next(err); }
};

// ─── POST /api/auth/patient/login ─────────────────────────────────────────────
exports.loginPatient = async (req, res, next) => {
  try {
    const { phone, password } = req.body;
    if (!phone || !password)
      return res.status(400).json({ success: false, message: 'Phone and password are required.' });

    const user = await User.findOne({ phone, role: 'patient' }).select('+password');
    if (!user || !(await user.comparePassword(password)))
      return res.status(401).json({ success: false, message: 'Invalid phone number or password.' });

    const token = generateToken(user._id, 'patient');
    res.json({
      success: true,
      token,
      user: { id: user._id, name: user.name, phone: user.phone, email: user.email, role: 'patient' },
    });
  } catch (err) { next(err); }
};

// ─── POST /api/auth/patient/forgot-password ───────────────────────────────────
exports.patientForgotPassword = async (req, res, next) => {
  try {
    const { email, phone } = req.body;
    const otpMethod = req.body.otpMethod === 'sms' ? 'sms' : 'email';
    if (otpMethod === 'sms' && !phone) return res.status(400).json({ success: false, message: 'Phone is required for SMS OTP.' });
    if (otpMethod === 'email' && !email) return res.status(400).json({ success: false, message: 'Email is required for email OTP.' });

    const user = otpMethod === 'sms'
      ? await User.findOne({ phone, role: 'patient' })
      : await User.findOne({ email, role: 'patient' });
    if (!user)
      return res.status(404).json({ success: false, message: 'No patient account found with the provided details.' });

    if (otpMethod === 'sms') {
      await sendOtpSms(user.phone, 'patient_forgot');
      return res.json({ success: true, message: 'Password reset OTP sent to your phone via SMS.' });
    }

    await sendOtpEmail(user.email, 'patient_forgot');
    res.json({ success: true, message: 'Password reset OTP sent to your email.' });
  } catch (err) { next(err); }
};

// ─── POST /api/auth/patient/reset-password ────────────────────────────────────
exports.patientResetPassword = async (req, res, next) => {
  try {
    const { email, phone, otp, newPassword } = req.body;
    const otpMethod = req.body.otpMethod === 'sms' ? 'sms' : 'email';
    if (!otp || !newPassword)
      return res.status(400).json({ success: false, message: 'OTP and new password are required.' });
    if (newPassword.length < 6)
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });

    if (otpMethod === 'sms' && !phone)
      return res.status(400).json({ success: false, message: 'Phone is required for SMS OTP verification.' });
    if (otpMethod === 'email' && !email)
      return res.status(400).json({ success: false, message: 'Email is required for email OTP verification.' });

    const identifier = otpMethod === 'sms' ? phone : String(email).trim().toLowerCase();
    const result = verifyOtp(identifier, otp, 'patient_forgot');
    if (!result.valid)
      return res.status(400).json({ success: false, message: result.reason });

    const user = otpMethod === 'sms'
      ? await User.findOne({ phone, role: 'patient' }).select('+password')
      : await User.findOne({ email: String(email).trim().toLowerCase(), role: 'patient' }).select('+password');
    if (!user) return res.status(404).json({ success: false, message: 'Account not found.' });

    user.password = newPassword;
    await user.save();
    res.json({ success: true, message: 'Password reset successfully. Please login with your new password.' });
  } catch (err) { next(err); }
};

// ══════════════════════════════════════════════════════════════════════════════
//  PHARMACY AUTH
// ══════════════════════════════════════════════════════════════════════════════

// ─── POST /api/auth/pharmacy/login ────────────────────────────────────────────
exports.loginPharmacy = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ success: false, message: 'Email and password are required.' });

    const pharmacy = await Pharmacy.findOne({ email }).select('+password');
    if (!pharmacy || !(await pharmacy.comparePassword(password)))
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });

    if (pharmacy.status === 'unverified')
      return res.status(403).json({ success: false, message: 'Your pharmacy has not been approved by the admin.' });

    if (pharmacy.status === 'rejected')
      return res.status(403).json({ success: false, message: `Your pharmacy was rejected. Reason: ${pharmacy.rejectionReason || 'Not specified.'}` });

    const token = generateToken(pharmacy._id, 'pharmacy');
    res.json({
      success: true,
      token,
      pharmacy: { id: pharmacy._id, pharmacyName: pharmacy.pharmacyName, email: pharmacy.email, status: pharmacy.status },
    });
  } catch (err) { next(err); }
};

// ─── POST /api/auth/pharmacy/forgot-password ──────────────────────────────────
exports.pharmacyForgotPassword = async (req, res, next) => {
  try {
    const { email, phone } = req.body;
    const otpMethod = req.body.otpMethod === 'sms' ? 'sms' : 'email';
    if (otpMethod === 'sms' && !phone) return res.status(400).json({ success: false, message: 'Phone is required for SMS OTP.' });
    if (otpMethod === 'email' && !email) return res.status(400).json({ success: false, message: 'Email is required for email OTP.' });

    const pharmacy = otpMethod === 'sms'
      ? await Pharmacy.findOne({ contactNumber: phone })
      : await Pharmacy.findOne({ email: String(email).trim().toLowerCase() });
    if (!pharmacy)
      return res.status(404).json({ success: false, message: 'No pharmacy account found with the provided details.' });

    if (otpMethod === 'sms') {
      await sendOtpSms(pharmacy.contactNumber, 'pharmacy_forgot');
      return res.json({ success: true, message: 'Password reset OTP sent to your phone via SMS.' });
    }

    await sendOtpEmail(pharmacy.email, 'pharmacy_forgot');
    res.json({ success: true, message: 'Password reset OTP sent to your email.' });
  } catch (err) { next(err); }
};

// ─── POST /api/auth/pharmacy/reset-password ───────────────────────────────────
exports.pharmacyResetPassword = async (req, res, next) => {
  try {
    const { email, phone, otp, newPassword } = req.body;
    const otpMethod = req.body.otpMethod === 'sms' ? 'sms' : 'email';
    if (!otp || !newPassword)
      return res.status(400).json({ success: false, message: 'OTP and new password are required.' });
    if (newPassword.length < 6)
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });

    if (otpMethod === 'sms' && !phone)
      return res.status(400).json({ success: false, message: 'Phone is required for SMS OTP verification.' });
    if (otpMethod === 'email' && !email)
      return res.status(400).json({ success: false, message: 'Email is required for email OTP verification.' });

    const identifier = otpMethod === 'sms' ? phone : String(email).trim().toLowerCase();
    const result = verifyOtp(identifier, otp, 'pharmacy_forgot');
    if (!result.valid)
      return res.status(400).json({ success: false, message: result.reason });

    const pharmacy = otpMethod === 'sms'
      ? await Pharmacy.findOne({ contactNumber: phone }).select('+password')
      : await Pharmacy.findOne({ email: String(email).trim().toLowerCase() }).select('+password');
    if (!pharmacy) return res.status(404).json({ success: false, message: 'Pharmacy account not found.' });

    pharmacy.password = newPassword;
    await pharmacy.save();
    res.json({ success: true, message: 'Password reset successfully. Please login with your new password.' });
  } catch (err) { next(err); }
};

// ══════════════════════════════════════════════════════════════════════════════
//  ADMIN AUTH
// ══════════════════════════════════════════════════════════════════════════════

exports.loginAdmin = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ success: false, message: 'Email and password are required.' });

    const admin = await User.findOne({ email, role: 'admin' }).select('+password');
    if (!admin || !(await admin.comparePassword(password)))
      return res.status(401).json({ success: false, message: 'Invalid credentials.' });

    const token = generateToken(admin._id, 'admin');
    res.json({ success: true, token, user: { id: admin._id, name: admin.name, email: admin.email, role: 'admin' } });
  } catch (err) { next(err); }
};

// ══════════════════════════════════════════════════════════════════════════════
//  RIDER AUTH
// ══════════════════════════════════════════════════════════════════════════════

exports.loginRider = async (req, res, next) => {
  try {
    const { phone, password } = req.body;
    if (!phone || !password)
      return res.status(400).json({ success: false, message: 'Phone and password are required.' });

    const candidates = [...new Set([String(phone).trim(), normalizePhone(phone)].filter(Boolean))];
    const rider = await Rider.findOne({ phone: { $in: candidates } }).select('+password');
    if (!rider || !(await rider.comparePassword(password)))
      return res.status(401).json({ success: false, message: 'Invalid phone or password.' });

    if (!rider.isActive)
      return res.status(403).json({ success: false, message: 'Your rider account has been deactivated.' });

    const employmentType = rider.employmentType || 'pharmacy';
    if (employmentType === 'independent' && rider.isApproved !== true)
      return res.status(403).json({
        success: false,
        message: 'Your independent rider application is pending admin approval. You will be able to sign in once approved.',
      });

    const token = generateToken(rider._id, 'rider');
    res.json({
      success: true,
      token,
      rider: {
        id:               rider._id,
        name:             rider.name,
        phone:            rider.phone,
        pharmacyId:       rider.pharmacyId,
        employmentType,
        isApproved:       rider.isApproved,
        phoneVerified:    rider.phoneVerified,
      },
    });
  } catch (err) { next(err); }
};

// ══════════════════════════════════════════════════════════════════════════════
//  INDEPENDENT RIDER REGISTRATION (email OTP + documents, admin approval)
// ══════════════════════════════════════════════════════════════════════════════

const RIDER_DOC_MAX_BYTES = 5 * 1024 * 1024;
const RIDER_DOC_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'application/pdf']);

function stripDataUrlBase64(input) {
  if (typeof input !== 'string') return '';
  const s = input.replace(/\s/g, '');
  const m = s.match(/^data:[\w/+.-]+;base64,(.+)$/i);
  return m ? m[1] : s;
}

function normalizeRiderDocMime(mime, fileName) {
  let m = String(mime || '').toLowerCase().trim();
  if (!m || m === 'application/octet-stream') {
    const n = String(fileName || '').toLowerCase();
    if (n.endsWith('.pdf')) m = 'application/pdf';
    else if (n.endsWith('.png')) m = 'image/png';
    else if (n.endsWith('.jpg') || n.endsWith('.jpeg')) m = 'image/jpeg';
  }
  if (m === 'image/jpg') m = 'image/jpeg';
  return m;
}

function uploadRiderDocToCloudinary(buf, mime) {
  require('../middleware/riderRegisterUpload');
  const cloudinary = require('cloudinary').v2;
  return new Promise((resolve, reject) => {
    cloudinary.uploader.upload(
      `data:${mime};base64,${buf.toString('base64')}`,
      {
        folder:          'medistock/rider-docs',
        resource_type:   'auto',
        use_filename:    true,
        unique_filename: true,
      },
      (err, result) => (err ? reject(err) : resolve(result))
    );
  });
}

// POST /api/auth/rider/independent-send-register-otp-json  (JSON + base64 docs)
exports.independentRiderSendRegisterOtpJson = async (req, res, next) => {
  try {
    const {
      name, email, password, phone, cnic, address, city,
      drivingLicenseNumber, vehicleRegistrationNumber,
      licenseCertificateBase64, cnicDocumentBase64,
      licenseMimeType, cnicMimeType,
      licenseFileName, cnicFileName,
    } = req.body;
    const otpMethod = req.body.otpMethod === 'sms' ? 'sms' : 'email';

    const emailNorm = String(email || '').trim().toLowerCase();
    if (!name?.trim() || !password || !phone || !cnic?.trim()
      || !drivingLicenseNumber?.trim() || !vehicleRegistrationNumber?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'name, password, phone, cnic, drivingLicenseNumber and vehicleRegistrationNumber are required.',
      });
    }
    if (otpMethod === 'email' && !emailNorm)
      return res.status(400).json({ success: false, message: 'Email is required for email OTP.' });
    if (emailNorm && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm))
      return res.status(400).json({ success: false, message: 'Enter a valid email address.' });
    if (password.length < 6)
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });

    const phoneNorm = normalizePhone(phone);
    if (!phoneNorm || phoneNorm.replace(/\D/g, '').length < 10)
      return res.status(400).json({ success: false, message: 'Enter a valid phone number.' });

    const licB64 = stripDataUrlBase64(licenseCertificateBase64);
    const cnicB64 = stripDataUrlBase64(cnicDocumentBase64);
    if (!licB64 || !cnicB64) {
      return res.status(400).json({
        success: false,
        message: 'licenseCertificateBase64 and cnicDocumentBase64 are required.',
      });
    }

    let licBuf;
    let cnicBuf;
    try {
      licBuf = Buffer.from(licB64, 'base64');
      cnicBuf = Buffer.from(cnicB64, 'base64');
    } catch {
      return res.status(400).json({ success: false, message: 'Invalid document encoding.' });
    }
    if (!licBuf.length || !cnicBuf.length)
      return res.status(400).json({ success: false, message: 'Documents cannot be empty.' });
    if (licBuf.length > RIDER_DOC_MAX_BYTES || cnicBuf.length > RIDER_DOC_MAX_BYTES) {
      return res.status(400).json({ success: false, message: 'Each document must be at most 5 MB.' });
    }

    const licMime = normalizeRiderDocMime(licenseMimeType, licenseFileName);
    const cnicMime = normalizeRiderDocMime(cnicMimeType, cnicFileName);
    if (!RIDER_DOC_MIMES.has(licMime) || !RIDER_DOC_MIMES.has(cnicMime)) {
      return res.status(400).json({
        success: false,
        message: 'Documents must be JPEG, PNG, or PDF.',
      });
    }

    // Bike image
    const bikeB64 = stripDataUrlBase64(req.body.bikeImageBase64);
    const secFeeB64 = stripDataUrlBase64(req.body.securityFeeBase64);
    if (!bikeB64 || !secFeeB64) {
      return res.status(400).json({ success: false, message: 'Bike photo and security fee screenshot are required.' });
    }
    const bikeBuf = Buffer.from(bikeB64, 'base64');
    const secFeeBuf = Buffer.from(secFeeB64, 'base64');
    if (!bikeBuf.length || !secFeeBuf.length) {
      return res.status(400).json({ success: false, message: 'Bike image and security fee screenshot cannot be empty.' });
    }
    if (bikeBuf.length > RIDER_DOC_MAX_BYTES || secFeeBuf.length > RIDER_DOC_MAX_BYTES) {
      return res.status(400).json({ success: false, message: 'Each file must be at most 5 MB.' });
    }
    const bikeMime = normalizeRiderDocMime(req.body.bikeImageMimeType, req.body.bikeImageFileName);
    const secFeeMime = normalizeRiderDocMime(req.body.securityFeeMimeType, req.body.securityFeeFileName);

    if (await Rider.findOne({ phone: phoneNorm }))
      return res.status(400).json({ success: false, message: 'This phone number is already registered.' });
    if (emailNorm && await Rider.findOne({ email: emailNorm }))
      return res.status(400).json({ success: false, message: 'This email is already registered.' });

    for (const [, v] of pendingIndependentRiders) {
      if (v.phone === phoneNorm)
        return res.status(400).json({ success: false, message: 'This phone number is already used in a pending registration.' });
    }

    // Store documents as validated base64; Cloudinary upload runs on OTP verify (avoids long timeout on send OTP).
    pendingIndependentRiders.set(phoneNorm, {
      name:                      name.trim(),
      email:                     emailNorm,
      password,
      phone:                     phoneNorm,
      otpMethod,
      cnic:                      String(cnic).trim(),
      address:                   address ? String(address).trim() : '',
      city:                      city ? String(city).trim() : '',
      drivingLicenseNumber:      String(drivingLicenseNumber).trim(),
      vehicleRegistrationNumber: String(vehicleRegistrationNumber).trim(),
      _licenseB64:               licB64,
      _cnicB64:                    cnicB64,
      _licMime:                    licMime,
      _cnicMime:                   cnicMime,
      _bikeB64: bikeB64,
      _secFeeB64: secFeeB64,
      _bikeMime: bikeMime,
      _secFeeMime: secFeeMime,
    });

    if (otpMethod === 'sms') {
      await sendOtpSms(phoneNorm, 'rider_independent_register');
      return res.json({ success: true, message: 'OTP sent to your phone number via SMS.' });
    }

    await sendOtpEmail(emailNorm, 'rider_independent_register');
    res.json({ success: true, message: 'OTP sent to your email. Please verify within 3 minutes.' });
  } catch (err) { next(err); }
};

// POST /api/auth/rider/independent-send-register-otp  (multipart)
exports.independentRiderSendRegisterOtp = async (req, res, next) => {
  try {
    const {
      name, email, password, phone, cnic, address, city,
      drivingLicenseNumber, vehicleRegistrationNumber,
    } = req.body;
    const otpMethod = req.body.otpMethod === 'sms' ? 'sms' : 'email';

    const emailNorm = String(email || '').trim().toLowerCase();
    if (!name?.trim() || !password || !phone || !cnic?.trim()
      || !drivingLicenseNumber?.trim() || !vehicleRegistrationNumber?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'name, password, phone, cnic, drivingLicenseNumber and vehicleRegistrationNumber are required.',
      });
    }
    if (otpMethod === 'email' && !emailNorm)
      return res.status(400).json({ success: false, message: 'Email is required for email OTP.' });
    if (emailNorm && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm))
      return res.status(400).json({ success: false, message: 'Enter a valid email address.' });
    if (password.length < 6)
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });

    const phoneNorm = normalizePhone(phone);
    if (!phoneNorm || phoneNorm.replace(/\D/g, '').length < 10)
      return res.status(400).json({ success: false, message: 'Enter a valid phone number.' });

    const licFile = req.files?.licenseCertificate?.[0];
    const cnicFile = req.files?.cnicDocument?.[0];
    if (!licFile || !cnicFile)
      return res.status(400).json({ success: false, message: 'licenseCertificate and cnicDocument files are required.' });

    if (await Rider.findOne({ phone: phoneNorm }))
      return res.status(400).json({ success: false, message: 'This phone number is already registered.' });
    if (emailNorm && await Rider.findOne({ email: emailNorm }))
      return res.status(400).json({ success: false, message: 'This email is already registered.' });

    for (const [, v] of pendingIndependentRiders) {
      if (v.phone === phoneNorm)
        return res.status(400).json({ success: false, message: 'This phone number is already used in a pending registration.' });
    }

    pendingIndependentRiders.set(phoneNorm, {
      name:                      name.trim(),
      email:                     emailNorm,
      password,
      phone:                     phoneNorm,
      otpMethod,
      cnic:                      String(cnic).trim(),
      address:                   address ? String(address).trim() : '',
      city:                      city ? String(city).trim() : '',
      drivingLicenseNumber:      String(drivingLicenseNumber).trim(),
      vehicleRegistrationNumber: String(vehicleRegistrationNumber).trim(),
      licenseCertificate:        licFile.path,
      cnicDocument:                cnicFile.path,
    });

    if (otpMethod === 'sms') {
      await sendOtpSms(phoneNorm, 'rider_independent_register');
      return res.json({ success: true, message: 'OTP sent to your phone number via SMS.' });
    }

    await sendOtpEmail(emailNorm, 'rider_independent_register');
    res.json({ success: true, message: 'OTP sent to your email. Please verify within 3 minutes.' });
  } catch (err) { next(err); }
};

// POST /api/auth/rider/independent-verify-register-otp  (JSON)
exports.independentRiderVerifyRegisterOtp = async (req, res, next) => {
  try {
    const { phone, email, otp } = req.body;
    const phoneNorm = normalizePhone(phone);
    const emailNorm = String(email || '').trim().toLowerCase();
    if (!otp) return res.status(400).json({ success: false, message: 'OTP is required.' });

    let pendingKey = phoneNorm;
    let pending = phoneNorm ? pendingIndependentRiders.get(phoneNorm) : null;
    if (!pending && emailNorm) {
      const found = pendingLookupByEmail(pendingIndependentRiders, emailNorm);
      if (found) {
        pendingKey = found.key;
        pending = found.value;
      }
    }
    if (!pending)
      return res.status(400).json({ success: false, message: 'Session expired. Please start registration again.' });

    const identifier = pending.otpMethod === 'sms' ? pending.phone : pending.email;
    const result = verifyOtp(identifier, otp, 'rider_independent_register', { consume: false });
    if (!result.valid)
      return res.status(400).json({ success: false, message: result.reason });

    // Build duplicate-check query — only include email if it is a non-empty string
    // (email defaults to '' in the Rider model; matching '' would falsely collide with
    //  every rider that also has no email, triggering the "registered while you waited" error).
    const duplicateQuery = pending.email
      ? { $or: [{ phone: pending.phone }, { email: pending.email }] }
      : { phone: pending.phone };
    if (await Rider.findOne(duplicateQuery))
      return res.status(400).json({ success: false, message: 'This phone number is already registered. Please sign in or use a different phone number.' });

    let licenseUrl = pending.licenseCertificate;
    let cnicUrl = pending.cnicDocument;
    if (pending._licenseB64 && pending._cnicB64) {
      const licBuf = Buffer.from(pending._licenseB64, 'base64');
      const cnicBuf = Buffer.from(pending._cnicB64, 'base64');
      const [licUpload, cnicUpload] = await Promise.all([
        uploadRiderDocToCloudinary(licBuf, pending._licMime),
        uploadRiderDocToCloudinary(cnicBuf, pending._cnicMime),
      ]);
      licenseUrl = licUpload.secure_url;
      cnicUrl = cnicUpload.secure_url;
    }

    let bikeImageUrl = '';
    let securityFeeUrl = '';
    if (pending._bikeB64 && pending._secFeeB64) {
      const bikeBuf = Buffer.from(pending._bikeB64, 'base64');
      const secFeeBuf = Buffer.from(pending._secFeeB64, 'base64');
      const [bikeUpload, secFeeUpload] = await Promise.all([
        uploadRiderDocToCloudinary(bikeBuf, pending._bikeMime),
        uploadRiderDocToCloudinary(secFeeBuf, pending._secFeeMime),
      ]);
      bikeImageUrl = bikeUpload.secure_url;
      securityFeeUrl = secFeeUpload.secure_url;
    }

    await Rider.create({
      name:                      pending.name,
      email:                     pending.email,
      password:                  pending.password,
      phone:                     pending.phone,
      cnic:                      pending.cnic,
      address:                   pending.address,
      city:                      pending.city,
      drivingLicenseNumber:      pending.drivingLicenseNumber,
      vehicleRegistrationNumber: pending.vehicleRegistrationNumber,
      licenseCertificate:        licenseUrl,
      cnicDocument:                cnicUrl,
      bikeImage: bikeImageUrl,
      securityFeeScreenshot: securityFeeUrl,
      depositPaid: false,
      employmentType:              'independent',
      pharmacyId:                  null,
      phoneVerified:               false,
      firebaseUid:                 '',
      isApproved:                  false,
      isActive:                    true,
    });

    consumeOtp(identifier, 'rider_independent_register');
    pendingIndependentRiders.delete(pendingKey);

    res.status(201).json({
      success: true,
      message: 'Registration submitted. An administrator will review your documents. You can sign in after approval.',
    });
  } catch (err) { next(err); }
};

// POST /api/auth/rider/independent-resend-register-otp  (JSON)
exports.independentRiderResendRegisterOtp = async (req, res, next) => {
  try {
    const phoneNorm = normalizePhone(req.body.phone);
    const emailNorm = String(req.body.email || '').trim().toLowerCase();

    let pending = phoneNorm ? pendingIndependentRiders.get(phoneNorm) : null;
    if (!pending && emailNorm) {
      const found = pendingLookupByEmail(pendingIndependentRiders, emailNorm);
      if (found) pending = found.value;
    }
    if (!pending)
      return res.status(400).json({ success: false, message: 'No pending registration found. Please start again.' });

    if (pending.otpMethod === 'sms') {
      await sendOtpSms(pending.phone, 'rider_independent_register');
      return res.json({ success: true, message: 'OTP resent to your phone number via SMS.' });
    }

    await sendOtpEmail(pending.email, 'rider_independent_register');
    res.json({ success: true, message: 'OTP resent to your email.' });
  } catch (err) { next(err); }
};

// POST /api/auth/rider/forgot-password
exports.riderForgotPassword = async (req, res, next) => {
  try {
    const { email, phone } = req.body;
    const otpMethod = req.body.otpMethod === 'sms' ? 'sms' : 'email';
    if (otpMethod === 'sms' && !phone) return res.status(400).json({ success: false, message: 'Phone is required for SMS OTP.' });
    if (otpMethod === 'email' && !email) return res.status(400).json({ success: false, message: 'Email is required for email OTP.' });
    const rider = otpMethod === 'sms'
      ? await Rider.findOne({ phone: normalizePhone(phone) })
      : await Rider.findOne({ email: String(email).trim().toLowerCase() });
    if (!rider) return res.status(404).json({ success: false, message: 'No rider account with this email.' });
    if (otpMethod === 'sms') {
      await sendOtpSms(rider.phone, 'rider_forgot');
      return res.json({ success: true, message: 'OTP sent to your phone via SMS.' });
    }
    await sendOtpEmail(rider.email, 'rider_forgot');
    res.json({ success: true, message: 'OTP sent to your email.' });
  } catch (err) { next(err); }
};

// POST /api/auth/rider/reset-password
exports.riderResetPassword = async (req, res, next) => {
  try {
    const { email, phone, otp, newPassword } = req.body;
    const otpMethod = req.body.otpMethod === 'sms' ? 'sms' : 'email';
    if (!otp || !newPassword)
      return res.status(400).json({ success: false, message: 'otp and newPassword required.' });
    if (newPassword.length < 6)
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
    if (otpMethod === 'sms' && !phone)
      return res.status(400).json({ success: false, message: 'Phone is required for SMS OTP verification.' });
    if (otpMethod === 'email' && !email)
      return res.status(400).json({ success: false, message: 'Email is required for email OTP verification.' });
    const identifier = otpMethod === 'sms' ? normalizePhone(phone) : String(email).trim().toLowerCase();
    const result = verifyOtp(identifier, otp, 'rider_forgot');
    if (!result.valid)
      return res.status(400).json({ success: false, message: result.reason });
    const rider = otpMethod === 'sms'
      ? await Rider.findOne({ phone: normalizePhone(phone) }).select('+password')
      : await Rider.findOne({ email: String(email).trim().toLowerCase() }).select('+password');
    if (!rider) return res.status(404).json({ success: false, message: 'Rider not found.' });
    rider.password = newPassword;
    await rider.save();
    res.json({ success: true, message: 'Password reset successfully.' });
  } catch (err) { next(err); }
};

// POST /api/auth/patient/google — Google ID token (OAuth) or Firebase ID token
exports.patientGoogleLogin = async (req, res, next) => {
  try {
    const { idToken } = req.body;
    if (!idToken) return res.status(400).json({ success: false, message: 'Google ID token required.' });

    let uid;
    let email;
    let name;

    const googleWebConfigured = !!String(process.env.GOOGLE_OAUTH_WEB_CLIENT_ID || '').trim();

    if (googleWebConfigured) {
      const { verifyGoogleIdToken } = require('../services/googleIdTokenService');
      const payload = await verifyGoogleIdToken(idToken);
      uid = payload.sub;
      email = payload.email;
      name = payload.name || '';
      if (!email) {
        return res.status(400).json({
          success: false,
          message: 'Google account has no email. Use phone registration or enable email on your Google account.',
        });
      }
    } else {
      const firebaseAdmin = require('../services/firebaseAdmin');
      if (!firebaseAdmin.isFirebaseConfigured()) {
        return res.status(501).json({
          success: false,
          message:
            'Google sign-in is not configured. Set GOOGLE_OAUTH_WEB_CLIENT_ID on the server (recommended), or FIREBASE_SERVICE_ACCOUNT_JSON for Firebase tokens.',
        });
      }
      const decoded = await firebaseAdmin.verifyFirebaseToken(idToken);
      uid = decoded.uid;
      email = (decoded.email || '').toLowerCase().trim();
      name = decoded.name || '';
      if (!email) return res.status(400).json({ success: false, message: 'Google account has no email.' });
    }

    const emailNorm = email.toLowerCase().trim();
    let user = await User.findOne({ $or: [{ googleUid: uid }, { email: emailNorm }] });
    if (!user) {
      user = await User.create({
        name:      name || emailNorm.split('@')[0],
        email:     emailNorm,
        phone:     `google_${uid}`,
        password:  `${uid}_google_${Date.now()}`,
        role:      'patient',
        googleUid: uid,
      });
    } else {
      if (user.role !== 'patient') {
        return res.status(403).json({ success: false, message: 'This account cannot sign in as a patient.' });
      }
      if (!user.googleUid) {
        user.googleUid = uid;
        await user.save();
      }
    }

    const token = generateToken(user._id, 'patient');
    res.json({
      success: true,
      token,
      user: { id: user._id, name: user.name, phone: user.phone, email: user.email, role: 'patient' },
    });
  } catch (err) {
    if (err.code === 'GOOGLE_NOT_CONFIGURED') {
      return res.status(501).json({ success: false, message: err.message });
    }
    next(err);
  }
};

// POST /api/auth/patient/verify-phone — Firebase SMS OTP (stub)
exports.patientVerifyPhone = async (req, res, next) => {
  try {
    const { idToken, name } = req.body;
    if (!idToken) return res.status(400).json({ success: false, message: 'Firebase ID token required.' });
    let firebaseAdmin;
    try { firebaseAdmin = require('../services/firebaseAdmin'); } catch {
      return res.status(501).json({ success: false, message: 'Firebase not configured.' });
    }
    const decoded = await firebaseAdmin.verifyFirebaseToken(idToken);
    const phone = decoded.phone_number;
    if (!phone) return res.status(400).json({ success: false, message: 'No phone in token.' });

    // User already imported at top of file
    let user = await User.findOne({ phone });
    if (!user) {
      user = await User.create({
        name:     name || 'Patient',
        phone,
        email:    '',
        password: decoded.uid + '_sms_' + Date.now(),
        role:     'patient',
        googleUid: decoded.uid,
      });
    }
    const token = generateToken(user._id, 'patient');
    res.json({ success: true, isNewUser: true, token, user: { id: user._id, name: user.name, phone, role: 'patient' } });
  } catch (err) { next(err); }
};

// POST /api/auth/rider/google — disabled; independent riders use email OTP registration
exports.riderGoogleLogin = async (req, res, next) => {
  try {
    return res.status(501).json({
      success: false,
      message: 'Google sign-in for riders is not enabled. Use independent registration with phone verification in the rider app.',
    });
  } catch (err) { next(err); }
};

// POST /api/auth/rider/verify-phone — legacy
exports.riderVerifyPhone = async (req, res) => {
  res.status(400).json({
    success: false,
    message: 'Use the in-app independent rider registration flow (email OTP + documents).',
  });
};