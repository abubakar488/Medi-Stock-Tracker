const User     = require('../models/User');
const Pharmacy = require('../models/Pharmacy');
const Rider    = require('../models/Rider');
const { generateToken } = require('../middleware/auth');
const { sendOtpEmail, verifyOtp, consumeOtp } = require('../services/otpService');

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

// ══════════════════════════════════════════════════════════════════════════════
//  PATIENT AUTH
// ══════════════════════════════════════════════════════════════════════════════

// ─── POST /api/auth/patient/send-register-otp ────────────────────────────────
exports.sendPatientRegisterOtp = async (req, res, next) => {
  try {
    const { name, phone, email, password } = req.body;
    if (!name || !phone || !email || !password)
      return res.status(400).json({ success: false, message: 'Name, phone, email and password are required.' });

    if (await User.findOne({ phone }))
      return res.status(400).json({ success: false, message: 'Phone number already registered.' });
    if (await User.findOne({ email }))
      return res.status(400).json({ success: false, message: 'Email already registered.' });

    pendingPatients.set(email, { name, phone, email, password });
    await sendOtpEmail(email, 'patient_register');
    res.json({ success: true, message: 'OTP sent to your email. Please verify within 3 minutes.' });
  } catch (err) { next(err); }
};

// ─── POST /api/auth/patient/verify-register-otp ──────────────────────────────
exports.verifyPatientRegisterOtp = async (req, res, next) => {
  try {
    const { email, otp } = req.body;
    if (!email || !otp)
      return res.status(400).json({ success: false, message: 'Email and OTP are required.' });

    const result = verifyOtp(email, otp, 'patient_register');
    if (!result.valid)
      return res.status(400).json({ success: false, message: result.reason });

    const pending = pendingPatients.get(email);
    if (!pending)
      return res.status(400).json({ success: false, message: 'Session expired. Please register again.' });
    pendingPatients.delete(email);

    const user  = await User.create({ ...pending, role: 'patient' });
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
    const { email } = req.body;
    if (!email) return res.status(400).json({ success: false, message: 'Email is required.' });
    if (!pendingPatients.has(email))
      return res.status(400).json({ success: false, message: 'No pending registration. Please start registration again.' });

    await sendOtpEmail(email, 'patient_register');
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
    const { email } = req.body;
    if (!email) return res.status(400).json({ success: false, message: 'Email is required.' });

    const user = await User.findOne({ email, role: 'patient' });
    if (!user)
      return res.status(404).json({ success: false, message: 'No patient account found with this email.' });

    await sendOtpEmail(email, 'patient_forgot');
    res.json({ success: true, message: 'Password reset OTP sent to your email.' });
  } catch (err) { next(err); }
};

// ─── POST /api/auth/patient/reset-password ────────────────────────────────────
exports.patientResetPassword = async (req, res, next) => {
  try {
    const { email, otp, newPassword } = req.body;
    if (!email || !otp || !newPassword)
      return res.status(400).json({ success: false, message: 'Email, OTP and new password are required.' });
    if (newPassword.length < 6)
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });

    const result = verifyOtp(email, otp, 'patient_forgot');
    if (!result.valid)
      return res.status(400).json({ success: false, message: result.reason });

    const user = await User.findOne({ email, role: 'patient' }).select('+password');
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
    const { email } = req.body;
    if (!email) return res.status(400).json({ success: false, message: 'Email is required.' });

    const pharmacy = await Pharmacy.findOne({ email });
    if (!pharmacy)
      return res.status(404).json({ success: false, message: 'No pharmacy account found with this email.' });

    await sendOtpEmail(email, 'pharmacy_forgot');
    res.json({ success: true, message: 'Password reset OTP sent to your email.' });
  } catch (err) { next(err); }
};

// ─── POST /api/auth/pharmacy/reset-password ───────────────────────────────────
exports.pharmacyResetPassword = async (req, res, next) => {
  try {
    const { email, otp, newPassword } = req.body;
    if (!email || !otp || !newPassword)
      return res.status(400).json({ success: false, message: 'Email, OTP and new password are required.' });
    if (newPassword.length < 6)
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });

    const result = verifyOtp(email, otp, 'pharmacy_forgot');
    if (!result.valid)
      return res.status(400).json({ success: false, message: result.reason });

    const pharmacy = await Pharmacy.findOne({ email }).select('+password');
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

    const emailNorm = String(email || '').trim().toLowerCase();
    if (!name?.trim() || !emailNorm || !password || !phone || !cnic?.trim()
      || !drivingLicenseNumber?.trim() || !vehicleRegistrationNumber?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'name, email, password, phone, cnic, drivingLicenseNumber and vehicleRegistrationNumber are required.',
      });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm))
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

    if (await Rider.findOne({ phone: phoneNorm }))
      return res.status(400).json({ success: false, message: 'This phone number is already registered.' });
    if (await Rider.findOne({ email: emailNorm }))
      return res.status(400).json({ success: false, message: 'This email is already registered.' });

    for (const [, v] of pendingIndependentRiders) {
      if (v.phone === phoneNorm)
        return res.status(400).json({ success: false, message: 'This phone number is already used in a pending registration.' });
    }

    // Store documents as validated base64; Cloudinary upload runs on OTP verify (avoids long timeout on send OTP).
    pendingIndependentRiders.set(emailNorm, {
      name:                      name.trim(),
      email:                     emailNorm,
      password,
      phone:                     phoneNorm,
      cnic:                      String(cnic).trim(),
      address:                   address ? String(address).trim() : '',
      city:                      city ? String(city).trim() : '',
      drivingLicenseNumber:      String(drivingLicenseNumber).trim(),
      vehicleRegistrationNumber: String(vehicleRegistrationNumber).trim(),
      _licenseB64:               licB64,
      _cnicB64:                    cnicB64,
      _licMime:                    licMime,
      _cnicMime:                   cnicMime,
    });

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

    const emailNorm = String(email || '').trim().toLowerCase();
    if (!name?.trim() || !emailNorm || !password || !phone || !cnic?.trim()
      || !drivingLicenseNumber?.trim() || !vehicleRegistrationNumber?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'name, email, password, phone, cnic, drivingLicenseNumber and vehicleRegistrationNumber are required.',
      });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm))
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
    if (await Rider.findOne({ email: emailNorm }))
      return res.status(400).json({ success: false, message: 'This email is already registered.' });

    for (const [, v] of pendingIndependentRiders) {
      if (v.phone === phoneNorm)
        return res.status(400).json({ success: false, message: 'This phone number is already used in a pending registration.' });
    }

    pendingIndependentRiders.set(emailNorm, {
      name:                      name.trim(),
      email:                     emailNorm,
      password,
      phone:                     phoneNorm,
      cnic:                      String(cnic).trim(),
      address:                   address ? String(address).trim() : '',
      city:                      city ? String(city).trim() : '',
      drivingLicenseNumber:      String(drivingLicenseNumber).trim(),
      vehicleRegistrationNumber: String(vehicleRegistrationNumber).trim(),
      licenseCertificate:        licFile.path,
      cnicDocument:                cnicFile.path,
    });

    await sendOtpEmail(emailNorm, 'rider_independent_register');
    res.json({ success: true, message: 'OTP sent to your email. Please verify within 3 minutes.' });
  } catch (err) { next(err); }
};

// POST /api/auth/rider/independent-verify-register-otp  (JSON)
exports.independentRiderVerifyRegisterOtp = async (req, res, next) => {
  try {
    const { email, otp } = req.body;
    const emailNorm = String(email || '').trim().toLowerCase();
    if (!emailNorm || !otp)
      return res.status(400).json({ success: false, message: 'Email and OTP are required.' });

    const pending = pendingIndependentRiders.get(emailNorm);
    if (!pending)
      return res.status(400).json({ success: false, message: 'Session expired. Please start registration again.' });

    const result = verifyOtp(emailNorm, otp, 'rider_independent_register', { consume: false });
    if (!result.valid)
      return res.status(400).json({ success: false, message: result.reason });

    if (await Rider.findOne({ $or: [{ phone: pending.phone }, { email: pending.email }] }))
      return res.status(400).json({ success: false, message: 'This email or phone was registered while you waited. Please sign in or use different details.' });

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
      employmentType:              'independent',
      pharmacyId:                  null,
      phoneVerified:               false,
      firebaseUid:                 '',
      isApproved:                  false,
      isActive:                    true,
    });

    consumeOtp(emailNorm, 'rider_independent_register');
    pendingIndependentRiders.delete(emailNorm);

    res.status(201).json({
      success: true,
      message: 'Registration submitted. An administrator will review your documents. You can sign in after approval.',
    });
  } catch (err) { next(err); }
};

// POST /api/auth/rider/independent-resend-register-otp  (JSON)
exports.independentRiderResendRegisterOtp = async (req, res, next) => {
  try {
    const emailNorm = String(req.body.email || '').trim().toLowerCase();
    if (!emailNorm)
      return res.status(400).json({ success: false, message: 'Email is required.' });
    if (!pendingIndependentRiders.has(emailNorm))
      return res.status(400).json({ success: false, message: 'No pending registration for this email. Please start again.' });
    await sendOtpEmail(emailNorm, 'rider_independent_register');
    res.json({ success: true, message: 'OTP resent to your email.' });
  } catch (err) { next(err); }
};

// POST /api/auth/rider/forgot-password
exports.riderForgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ success: false, message: 'Email is required.' });
    const emailNorm = String(email).trim().toLowerCase();
    const rider = await Rider.findOne({ email: emailNorm });
    if (!rider) return res.status(404).json({ success: false, message: 'No rider account with this email.' });
    await sendOtpEmail(emailNorm, 'rider_forgot');
    res.json({ success: true, message: 'OTP sent to your email.' });
  } catch (err) { next(err); }
};

// POST /api/auth/rider/reset-password
exports.riderResetPassword = async (req, res, next) => {
  try {
    const { email, otp, newPassword } = req.body;
    if (!email || !otp || !newPassword)
      return res.status(400).json({ success: false, message: 'email, otp and newPassword required.' });
    if (newPassword.length < 6)
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
    const emailNorm = String(email).trim().toLowerCase();
    const result = verifyOtp(emailNorm, otp, 'rider_forgot');
    if (!result.valid)
      return res.status(400).json({ success: false, message: result.reason });
    const rider = await Rider.findOne({ email: emailNorm }).select('+password');
    if (!rider) return res.status(404).json({ success: false, message: 'Rider not found.' });
    rider.password = newPassword;
    await rider.save();
    res.json({ success: true, message: 'Password reset successfully.' });
  } catch (err) { next(err); }
};

// POST /api/auth/patient/google  — Firebase Google (stub — returns 501 if not configured)
exports.patientGoogleLogin = async (req, res, next) => {
  try {
    const { idToken } = req.body;
    if (!idToken) return res.status(400).json({ success: false, message: 'Firebase ID token required.' });
    let firebaseAdmin;
    try { firebaseAdmin = require('../services/firebaseAdmin'); } catch {
      return res.status(501).json({ success: false, message: 'Firebase not configured on server. Add FIREBASE_SERVICE_ACCOUNT to .env' });
    }
    const decoded = await firebaseAdmin.verifyFirebaseToken(idToken);
    const { uid, email, name } = decoded;
    if (!email) return res.status(400).json({ success: false, message: 'Google account has no email.' });

    // User already imported at top of file
    let user = await User.findOne({ $or: [{ googleUid: uid }, { email }] });
    if (!user) {
      user = await User.create({
        name:      name || email.split('@')[0],
        email,
        phone:     uid,
        password:  uid + '_google_' + Date.now(),
        role:      'patient',
        googleUid: uid,
      });
    } else if (!user.googleUid) {
      user.googleUid = uid; await user.save();
    }
    const token = generateToken(user._id, 'patient');
    res.json({ success: true, token, user: { id: user._id, name: user.name, phone: user.phone, email: user.email, role: 'patient' } });
  } catch (err) { next(err); }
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
