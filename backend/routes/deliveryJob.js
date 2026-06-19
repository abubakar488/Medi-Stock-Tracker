const router = require('express').Router();
const ctrl = require('../controllers/deliveryJobController');
const { protect } = require('../middleware/auth');

router.post('/', protect(['patient']), ctrl.createJob);
router.get('/order/:orderId', protect(['patient']), ctrl.getJobByOrder);
router.get('/rider/active', protect(['rider']), ctrl.getRiderActiveJob);
router.patch('/:id/accept', protect(['rider']), ctrl.acceptJob);
router.patch('/:id/decline', protect(['rider']), ctrl.declineJob);
router.get('/:id', protect(['rider', 'patient', 'pharmacy']), ctrl.getJobDetails);

module.exports = router;
