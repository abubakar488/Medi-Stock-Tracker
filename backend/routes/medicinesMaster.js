const router = require('express').Router();
const ctrl   = require('../controllers/medicineMasterController');
const { protect } = require('../middleware/auth');

// Autocomplete — pharmacy must be logged in
router.get('/search', protect(['pharmacy']), ctrl.autocomplete);
router.get('/:id',    protect(['pharmacy']), ctrl.getById);

module.exports = router;
