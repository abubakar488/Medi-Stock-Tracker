const router = require('express').Router();
const ctrl   = require('../controllers/ratingController');
const { protect } = require('../middleware/auth');

router.post('/',              protect(['patient']), ctrl.submitRating);
router.get('/pharmacy/:id',                        ctrl.getPharmacyRatings);

module.exports = router;
