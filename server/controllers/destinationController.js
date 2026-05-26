// fileName: controllers/destinationController.js
// Xử lý request/response cho destination endpoints

const geoapifyService = require('../services/geoapifyService');

// =========================================================================
// GET /api/destinations/featured
// =========================================================================
const getFeatured = async (req, res) => {
  try {
    const { cursor, page, limit, refresh } = req.query;
    const featured = await geoapifyService.getFeaturedDestinations({
      cursor, page, limit, refresh: refresh === 'true'
    });
    res.status(200).json(featured);
  } catch (error) {
    console.error('Featured Error:', error);
    res.status(500).json({
      message: 'Lỗi server',
      destinations: [],
      nextCursor: null,
      hasMore: false,
      source: 'cache'
    });
  }
};

// =========================================================================
// GET /api/destinations/search
// =========================================================================
const searchDestinations = async (req, res) => {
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
};

module.exports = { getFeatured, searchDestinations };
