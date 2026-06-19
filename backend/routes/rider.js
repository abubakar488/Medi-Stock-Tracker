const router = require('express').Router();
const ctrl   = require('../controllers/riderController');
const { protect } = require('../middleware/auth');

router.patch('/fcm-token', protect(['rider']), ctrl.updateFcmToken);
router.patch('/location',  protect(['rider']), ctrl.updateLocation);

router.post('/',    protect(['pharmacy']), ctrl.addRider);
router.get('/',     protect(['pharmacy']), ctrl.getPharmacyRiders);
router.put('/:id',  protect(['pharmacy']), ctrl.updateRider);
router.delete('/:id', protect(['pharmacy']), ctrl.deleteRider);

module.exports = router;
