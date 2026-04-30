const router = require('express').Router();
const ctrl   = require('../controllers/authController');
const riderRegisterUpload = require('../middleware/riderRegisterUpload');

// ── Safe wrapper: prevents crash if controller function missing ───────────────
const safe = (fn) => fn || ((req, res) => res.status(501).json({ success: false, message: 'Feature not yet configured.' }));

// ── Patient Registration (OTP flow) ──────────────────────────────────────────
router.post('/patient/send-register-otp',   ctrl.sendPatientRegisterOtp);
router.post('/patient/verify-register-otp', ctrl.verifyPatientRegisterOtp);
router.post('/patient/resend-register-otp', ctrl.resendPatientRegisterOtp);

// ── Patient Login & Forgot Password ──────────────────────────────────────────
router.post('/patient/login',           ctrl.loginPatient);
router.post('/patient/forgot-password', ctrl.patientForgotPassword);
router.post('/patient/reset-password',  ctrl.patientResetPassword);

// ── Patient Firebase (Google / SMS OTP) ──────────────────────────────────────
router.post('/patient/google',       safe(ctrl.patientGoogleLogin));
router.post('/patient/verify-phone', safe(ctrl.patientVerifyPhone));

// ── Pharmacy Login & Forgot Password ─────────────────────────────────────────
router.post('/pharmacy/login',           ctrl.loginPharmacy);
router.post('/pharmacy/forgot-password', ctrl.pharmacyForgotPassword);
router.post('/pharmacy/reset-password',  ctrl.pharmacyResetPassword);

// ── Admin Login ───────────────────────────────────────────────────────────────
router.post('/admin/login', ctrl.loginAdmin);

// ── Rider Login ───────────────────────────────────────────────────────────────
router.post('/rider/login', ctrl.loginRider);

router.post(
  '/rider/independent-send-register-otp',
  riderRegisterUpload.fields([
    { name: 'licenseCertificate', maxCount: 1 },
    { name: 'cnicDocument', maxCount: 1 },
  ]),
  safe(ctrl.independentRiderSendRegisterOtp)
);
router.post('/rider/independent-send-register-otp-json', safe(ctrl.independentRiderSendRegisterOtpJson));
router.post('/rider/independent-verify-register-otp', safe(ctrl.independentRiderVerifyRegisterOtp));
router.post('/rider/independent-resend-register-otp', safe(ctrl.independentRiderResendRegisterOtp));

// ── Rider Forgot Password ─────────────────────────────────────────────────────
router.post('/rider/forgot-password', safe(ctrl.riderForgotPassword));
router.post('/rider/reset-password',  safe(ctrl.riderResetPassword));

// ── Rider Firebase (Google / SMS OTP) ────────────────────────────────────────
router.post('/rider/google',       safe(ctrl.riderGoogleLogin));
router.post('/rider/verify-phone', safe(ctrl.riderVerifyPhone));

module.exports = router;
