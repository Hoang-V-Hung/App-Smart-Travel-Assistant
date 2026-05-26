// fileName: routes/destinationRoutes.js
const express = require('express');
const router = express.Router();
const destinationController = require('../controllers/destinationController');

router.get('/featured', destinationController.getFeatured);
router.get('/search',   destinationController.searchDestinations);

module.exports = router;
