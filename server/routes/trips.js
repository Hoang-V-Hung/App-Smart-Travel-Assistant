// fileName: routes/trips.js
const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const tripController = require('../controllers/tripController');

// NOTE: /from-ai phải đứng trước /:id để tránh bị bắt nhầm bởi param route
router.get('/search-flights', auth, tripController.searchFlights);
router.post('/from-ai',       auth, tripController.createTripFromAI);
router.post('/',              auth, tripController.createTrip);
router.get('/',               auth, tripController.listTrips);
router.get('/:id',            auth, tripController.getTripById);
router.put('/:id',            auth, tripController.updateTrip);
router.delete('/:id',         auth, tripController.deleteTrip);

module.exports = router;