const express = require('express');
const router  = express.Router();

const authController     = require('../controllers/authController');
const pharmacyController = require('../controllers/pharmacyController');
const medicineController = require('../controllers/medicineController');
const orderController        = require('../controllers/orderController');
const orderMessageController = require('../controllers/orderMessageController');
const ratingController   = require('../controllers/ratingController');
const adminController    = require('../controllers/adminController');
const cashLogController = require('../controllers/cashLogController');
const deliveryJobController = require('../controllers/deliveryJobController');
const riderController = require('../controllers/riderController');
const { protect }        = require('../middleware/auth');
const upload             = require('../middleware/upload');
const riderRegisterUpload = require('../middleware/riderRegisterUpload');

// ─── Auth Routes ──────────────────────────────────────────────────────────────
// Patient registration (OTP flow)
router.post('/auth/patient/send-register-otp',   authController.sendPatientRegisterOtp);
router.post('/auth/patient/verify-register-otp', authController.verifyPatientRegisterOtp);
router.post('/auth/patient/resend-register-otp', authController.resendPatientRegisterOtp);
// Patient login & forgot password
router.post('/auth/patient/login',           authController.loginPatient);
router.post('/auth/patient/forgot-password', authController.patientForgotPassword);
router.post('/auth/patient/reset-password',  authController.patientResetPassword);
router.post('/auth/patient/google',          authController.patientGoogleLogin);
router.post('/auth/patient/verify-phone',    authController.patientVerifyPhone);
router.patch('/auth/fcm-token', protect(['patient']), async (req, res, next) => {
  try {
    const User = require('../models/User');
    const { fcmToken } = req.body;
    if (!fcmToken) return res.status(400).json({ success: false, message: 'fcmToken required.' });
    await User.findByIdAndUpdate(req.user._id, { fcmToken });
    res.json({ success: true });
  } catch (err) { next(err); }
});
// Pharmacy login & forgot password
router.post('/auth/pharmacy/login',           authController.loginPharmacy);
router.post('/auth/pharmacy/forgot-password', authController.pharmacyForgotPassword);
router.post('/auth/pharmacy/reset-password',  authController.pharmacyResetPassword);
// Admin & Rider
router.post('/auth/admin/login', authController.loginAdmin);
router.post('/auth/rider/login', authController.loginRider);
router.post(
  '/auth/rider/independent-send-register-otp',
  riderRegisterUpload.fields([
    { name: 'licenseCertificate', maxCount: 1 },
    { name: 'cnicDocument', maxCount: 1 },
  ]),
  authController.independentRiderSendRegisterOtp
);
// Same flow as multipart, but JSON + base64 — works reliably from Expo / React Native (multipart often fails before TCP).
router.post(
  '/auth/rider/independent-send-register-otp-json',
  authController.independentRiderSendRegisterOtpJson
);
router.post('/auth/rider/independent-verify-register-otp', authController.independentRiderVerifyRegisterOtp);
router.post('/auth/rider/independent-resend-register-otp', authController.independentRiderResendRegisterOtp);

// ─── Pharmacy Routes ──────────────────────────────────────────────────────────
// Registration OTP flow
router.post('/pharmacy/send-register-otp',   upload.single('licenseCertificate'), pharmacyController.sendPharmacyRegisterOtp);
router.post('/pharmacy/verify-register-otp', pharmacyController.verifyPharmacyRegisterOtp);
router.post('/pharmacy/resend-register-otp', pharmacyController.resendPharmacyRegisterOtp);
// Other pharmacy routes
router.post('/pharmacy/verify-api',  pharmacyController.verifyApiConnection);
router.get( '/pharmacy/profile',     protect(['pharmacy']), pharmacyController.getProfile);
router.put( '/pharmacy/profile',     protect(['pharmacy']), pharmacyController.updateProfile);

// Hosted Inventory CRUD
router.get(   '/pharmacy/inventory',     protect(['pharmacy']), pharmacyController.getInventory);
router.post(  '/pharmacy/inventory',     protect(['pharmacy']), pharmacyController.addMedicine);
const inventoryImportUpload = require('../middleware/inventoryImportUpload');
router.post(  '/pharmacy/inventory/import', protect(['pharmacy']), inventoryImportUpload, pharmacyController.bulkImportInventory);
router.put(   '/pharmacy/inventory/:id', protect(['pharmacy']), pharmacyController.updateMedicine);
router.delete('/pharmacy/inventory/:id', protect(['pharmacy']), pharmacyController.deleteMedicine);

// ─── Rider CRUD (pharmacy manages delivery riders) ───────────────────────────
router.use('/rider', require('./rider'));

// ─── Medicine Search Route (Patient) ─────────────────────────────────────────
router.get('/medicine/search', medicineController.search);

// ─── Order Routes ─────────────────────────────────────────────────────────────
router.post('/order',               protect(['patient']),          orderController.placeOrder);
router.get( '/order/patient',       protect(['patient']),          orderController.getPatientOrders);
router.get( '/order/pharmacy',      protect(['pharmacy']),         orderController.getPharmacyOrders);
router.get( '/order/rider/history', protect(['rider']),            orderController.getRiderOrderHistory);
router.get( '/order/rider',         protect(['rider']),            orderController.getRiderOrders);
router.get( '/order/suggested-riders', protect(['patient']),      orderController.getSuggestedRiders);
router.get( '/order/nearby-independent-riders', protect(['patient']), orderController.getNearbyIndependentRiders);
router.get( '/order/:id/messages',  protect(['patient','rider']),  orderMessageController.listMessages);
router.post('/order/:id/messages',  protect(['patient','rider']),  orderMessageController.postMessage);
router.get( '/order/:id',           protect(['patient','pharmacy','rider','admin']), orderController.getOrderById);
router.put( '/order/:id/status',    protect(['patient','pharmacy','rider']), orderController.updateStatus);
router.post('/order/:id/send-delivery-otp',  protect(['rider']),            orderController.sendDeliveryOtp);
router.post('/order/:id/verify-delivery-otp', protect(['patient', 'rider']), orderController.verifyDeliveryOtp);

// ─── Cash log Routes ──────────────────────────────────────────────────────────
router.use('/cashlog', require('./cashlog'));

// ─── Delivery job Routes ──────────────────────────────────────────────────────
router.use('/delivery-job', require('./deliveryJob'));

// ─── Independent errand (patient ↔ rider, COD, chat, live location) ─────────
router.use('/errand', require('./errand'));

// ─── Rating Routes ────────────────────────────────────────────────────────────
router.post('/rating',              protect(['patient']), ratingController.submitRating);
router.get( '/rating/pharmacy/:id', ratingController.getPharmacyRatings);

// ─── Admin Routes ─────────────────────────────────────────────────────────────
router.get('/admin/dashboard',            protect(['admin']), adminController.getDashboardStats);
router.get('/admin/pharmacies',           protect(['admin']), adminController.getAllPharmacies);
router.get('/admin/pharmacy/:id',         protect(['admin']), adminController.getPharmacyById);
router.put('/admin/pharmacy/:id/approve', protect(['admin']), adminController.approvePharmacy);
router.put('/admin/pharmacy/:id/reject',  protect(['admin']), adminController.rejectPharmacy);
router.get('/admin/orders',               protect(['admin']), adminController.getAllOrders);
router.get('/admin/riders',               protect(['admin']), adminController.getRiders);
router.put('/admin/rider/:id/approve',    protect(['admin']), adminController.approveRider);
router.put('/admin/rider/:id/reject',     protect(['admin']), adminController.rejectRider);
router.patch('/admin/rider/:id/confirm-deposit', protect(['admin']), adminController.confirmRiderDeposit);

// ─── Rider Location & FCM Token ───────────────────────────────────────────────
router.patch('/rider/fcm-token', protect(['rider']), riderController.updateFcmToken);
router.patch('/rider/location',  protect(['rider']), riderController.updateLocation);

router.post(
  '/rider/deposit-receipt',
  protect(['rider']),
  riderRegisterUpload.single('depositReceipt'),
  riderController.uploadDepositReceipt
);
router.get('/rider/deposit-status', protect(['rider']), riderController.getMyDepositStatus);

router.get('/admin/rider/:id/deposit-image', protect(['admin']), adminController.getRiderDepositImage);

// ─── Cash Log Routes ──────────────────────────────────────────────────────────
router.patch('/cashlog/order/:orderId/collect', protect(['rider']),    cashLogController.markCashCollected);
router.get(  '/cashlog/pharmacy/summary',       protect(['pharmacy']), cashLogController.getPharmacySummary);
router.patch('/cashlog/:id/settle',             protect(['pharmacy']), cashLogController.settleLog);
router.get(  '/cashlog/rider/mine',             protect(['rider']),    cashLogController.getRiderLogs);
router.get(  '/cashlog/admin/summary',          protect(['admin']),    cashLogController.getAdminSummary);

// ─── Independent Rider Delivery Job Routes ────────────────────────────────────
router.post( '/delivery-job',              protect(['patient']), deliveryJobController.createJob);
router.patch('/delivery-job/:id/accept',   protect(['rider']),   deliveryJobController.acceptJob);
router.patch('/delivery-job/:id/decline',  protect(['rider']),   deliveryJobController.declineJob);
router.get(  '/delivery-job/rider/active', protect(['rider']),   deliveryJobController.getRiderActiveJob);
router.get(  '/delivery-job/:id',          protect(['rider', 'patient', 'pharmacy']), deliveryJobController.getJobDetails);

module.exports = router;
