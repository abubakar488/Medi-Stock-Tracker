const router = require('express').Router();
const ctrl = require('../controllers/cashLogController');
const { protect } = require('../middleware/auth');

router.patch('/order/:orderId/collect', protect(['rider']),    ctrl.markCashCollected);
router.get('/pharmacy/riders',          protect(['pharmacy']), ctrl.getPharmacyRidersSummary);
router.get('/pharmacy/summary',         protect(['pharmacy']), ctrl.getPharmacySummary);
router.patch('/:id/rider-submit',       protect(['rider']),    ctrl.riderMarkSubmitted);
router.patch('/:id/settle',             protect(['pharmacy']), ctrl.settleLog);
router.get('/rider/mine',               protect(['rider']),    ctrl.getRiderLogs);
router.get('/admin/summary',            protect(['admin']),    ctrl.getAdminSummary);

module.exports = router;
