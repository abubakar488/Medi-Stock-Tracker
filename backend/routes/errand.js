const router = require('express').Router();
const ctrl = require('../controllers/errandController');
const { protect } = require('../middleware/auth');

router.post('/quote', protect(['patient']), ctrl.quoteErrand);
router.post('/', protect(['patient']), ctrl.createErrand);
router.get('/patient', protect(['patient']), ctrl.getPatientErrands);
router.get('/rider', protect(['rider']), ctrl.getRiderErrands);
router.get('/:id/messages', protect(['patient', 'rider']), ctrl.listMessages);
router.post('/:id/messages', protect(['patient', 'rider']), ctrl.postMessage);
router.patch('/:id/accept', protect(['rider']), ctrl.acceptErrand);
router.patch('/:id/status', protect(['patient', 'rider']), ctrl.updateErrandStatus);
router.get('/:id', protect(['patient', 'rider']), ctrl.getErrandById);

module.exports = router;
