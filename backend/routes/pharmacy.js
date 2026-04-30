

const router = require('express').Router();
const ctrl   = require('../controllers/pharmacyController');
const upload = require('../middleware/upload');
const { protect } = require('../middleware/auth');

// ── Public — Registration OTP flow (replaces old /register) ──────────────────
router.post('/send-register-otp',   upload.single('licenseCertificate'), ctrl.sendPharmacyRegisterOtp);
router.post('/verify-register-otp', ctrl.verifyPharmacyRegisterOtp);
router.post('/resend-register-otp', ctrl.resendPharmacyRegisterOtp);

// ── Public — API verification ─────────────────────────────────────────────────
router.post('/verify-api', ctrl.verifyApiConnection);

// ── Protected — pharmacy only ─────────────────────────────────────────────────
router.get('/profile', protect(['pharmacy']), ctrl.getProfile);
router.put('/profile', protect(['pharmacy']), ctrl.updateProfile);

// ── Hosted Inventory CRUD ─────────────────────────────────────────────────────
router.get   ('/inventory',     protect(['pharmacy']), ctrl.getInventory);
router.post  ('/inventory',     protect(['pharmacy']), ctrl.addMedicine);
const inventoryImportUpload = require('../middleware/inventoryImportUpload');
router.post  ('/inventory/import', protect(['pharmacy']), inventoryImportUpload, ctrl.bulkImportInventory);
router.put   ('/inventory/:id', protect(['pharmacy']), ctrl.updateMedicine);
router.delete('/inventory/:id', protect(['pharmacy']), ctrl.deleteMedicine);

module.exports = router;
