const router = require('express').Router();
const ctrl   = require('../controllers/medicineController');

// Public — no auth required for medicine search
router.get('/search', ctrl.search);

module.exports = router;
