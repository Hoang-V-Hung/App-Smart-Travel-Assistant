const express = require('express');
const router = express.Router();
const geoapifyService = require('../services/geoapifyService');

router.get('/featured', async (req, res) => {
  try {
    const { cursor, page, limit, refresh } = req.query;
    const featured = await geoapifyService.getFeaturedDestinations({ cursor, page, limit, refresh: refresh === 'true' });

    res.status(200).json(featured);
  } catch (error) {
    console.error('Featured Error:', error);
    res.status(500).json({
      message: 'Loi server',
      destinations: [],
      nextCursor: null,
      hasMore: false,
      source: 'cache'
    });
  }
});

router.get('/search', async (req, res) => {
  try {
    const { q, category, budget } = req.query;
    const destinations = await geoapifyService.searchAndCacheDestinations({
      query: q,
      category,
      budget
    });
    res.status(200).json({ destinations });
  } catch (error) {
    console.error('Search Error:', error);
    res.status(500).json({ message: 'Loi server' });
  }
});

module.exports = router;
