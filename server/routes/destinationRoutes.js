// server/routes/destinationRoutes.js
const express = require('express');
const router = express.Router();
const geoapifyService = require('../services/geoapifyService');

// Lấy địa điểm nổi bật (Featured)
router.get('/featured', async (req, res) => {
  try {
    // Gọi service không tham số để kích hoạt logic Targeted Fetch
    const destinations = await geoapifyService.searchAndCacheDestinations({});
    res.status(200).json({ destinations: destinations });
  } catch (error) {
    console.error('Featured Error:', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

// Tìm kiếm
router.get('/search', async (req, res) => {
  try {
    const { q, category, budget } = req.query;
    const destinations = await geoapifyService.searchAndCacheDestinations({
      query: q, category, budget
    });
    res.status(200).json({ destinations });
  } catch (error) {
    console.error('Search Error:', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

module.exports = router;
