// fileName: routes/ai.js
const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const aiController = require('../controllers/aiController');

router.post('/plan-trip',      auth, aiController.planTrip);
router.post('/recommendations',auth, aiController.getRecommendations);
router.post('/generate-content', auth, aiController.generateContent);
router.post('/chat',           auth, aiController.chat);
router.post('/smart-plan',     auth, aiController.smartPlan);
router.post('/conversation',   auth, aiController.conversation);

module.exports = router;