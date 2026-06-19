const router = require('express').Router();
const ctrl   = require('../controllers/orderController');
const { protect } = require('../middleware/auth');

router.post('/',          protect(['patient']),                     ctrl.placeOrder);
router.get('/patient',    protect(['patient']),                     ctrl.getPatientOrders);
router.get('/pharmacy',   protect(['pharmacy']),                    ctrl.getPharmacyOrders);
router.get('/rider/history', protect(['rider']),                    ctrl.getRiderOrderHistory);
router.get('/rider',      protect(['rider']),                       ctrl.getRiderOrders);
router.get('/:id',        protect(['patient','pharmacy','rider']), ctrl.getOrderById);
router.put('/:id/status', protect(['patient','pharmacy','rider']), ctrl.updateStatus);
router.post('/:id/send-delivery-otp', protect(['rider']), ctrl.sendDeliveryOtp);
router.post('/:id/verify-delivery-otp', protect(['patient', 'rider']), ctrl.verifyDeliveryOtp);

const msgCtrl = require('../controllers/orderMessageController');
router.get('/:id/messages',  protect(['patient', 'rider']), msgCtrl.listMessages);
router.post('/:id/messages', protect(['patient', 'rider']), msgCtrl.postMessage);

module.exports = router;
