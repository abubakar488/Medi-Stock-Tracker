const router = require('express').Router();
const ctrl   = require('../controllers/adminController');
const { protect } = require('../middleware/auth');

// ── Pharmacy management ───────────────────────────────────────────────────────
router.get('/dashboard',            protect(['admin']), ctrl.getDashboardStats);
router.get('/pharmacies',           protect(['admin']), ctrl.getAllPharmacies);
router.get('/pharmacy/:id',         protect(['admin']), ctrl.getPharmacyById);
router.put('/pharmacy/:id/approve', protect(['admin']), ctrl.approvePharmacy);
router.put('/pharmacy/:id/reject',  protect(['admin']), ctrl.rejectPharmacy);

// ── Order overview ────────────────────────────────────────────────────────────
router.get('/orders', protect(['admin']), ctrl.getAllOrders);

// ── Rider management (uses same adminController) ──────────────────────────────
// Safe fallback if functions don't exist yet
const safeAdmin = (fn) => fn || ((req, res) => res.status(501).json({ success: false, message: 'Feature not yet configured.' }));

router.get('/riders',              protect(['admin']), safeAdmin(ctrl.adminListRiders));
router.put('/riders/:id/approve',  protect(['admin']), safeAdmin(ctrl.adminApproveRider));
router.put('/riders/:id/reject',   protect(['admin']), safeAdmin(ctrl.adminRejectRider));

module.exports = router;
