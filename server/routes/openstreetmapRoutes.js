// fileName: routes/openstreetmapRoutes.js
// Routes cho OpenStreetMap API - HOÀN TOÀN MIỄN PHÍ, KHÔNG CẦN API KEY
const express = require('express');
const router = express.Router();
const osmController = require('../controllers/osmController');

router.get('/autocomplete',       osmController.getAutocomplete);
router.get('/nearby/:type',       osmController.getNearby);
router.get('/search/:type',       osmController.getByText);
router.get('/details/:placeId',   osmController.getDetails);

module.exports = router;
