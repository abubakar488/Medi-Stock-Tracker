const router = require('express').Router();
const ctrl   = require('../controllers/orderController');
const { protect } = require('../middleware/auth');

router.post('/',          protect(['patient']),                     ctrl.placeOrder);
router.get('/patient',    protect(['patient']),                     ctrl.getPatientOrders);
router.get('/pharmacy',   protect(['pharmacy']),                    ctrl.getPharmacyOrders);
router.get('/rider',      protect(['rider']),                       ctrl.getRiderOrders);
router.get('/:id',        protect(['patient','pharmacy','rider']), ctrl.getOrderById);
router.put('/:id/status', protect(['patient','pharmacy','rider']), ctrl.updateStatus);

module.exports = router;
