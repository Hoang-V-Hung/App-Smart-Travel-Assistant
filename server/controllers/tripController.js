// fileName: controllers/tripController.js
// Xử lý request/response cho tất cả trip management endpoints

const Trip = require('../models/Trip');
const flightService = require('../services/flightapi');

// =========================================================================
// GET /api/trips/search-flights
// =========================================================================
const searchFlights = async (req, res) => {
  try {
    const { origin, destination, date, returnDate } = req.query;

    if (!origin || !destination || !date) {
      return res.status(400).json({ message: 'Thiếu thông tin: origin, destination, date' });
    }

    let flights = [];

    if (returnDate) {
      const rawFlights = await flightService.searchRoundTripFlights(origin, destination, date, returnDate);
      flights = rawFlights.map(f => ({
        airline: f.departureFlight.airline,
        departureTime: f.departureFlight.departureTime,
        returnTime: f.returnFlight.departureTime,
        price: f.price,
        type: 'roundtrip'
      }));
    } else {
      const rawFlights = await flightService.searchFlights(origin, destination, date);
      flights = rawFlights.map(f => ({
        airline: f.airline,
        departureTime: f.departureTime,
        returnTime: null,
        price: f.price,
        type: 'oneway'
      }));
    }

    res.json({ flights });
  } catch (error) {
    console.error('Search Flight Error:', error);
    res.status(500).json({ message: 'Lỗi khi tìm chuyến bay', error: error.message });
  }
};

// =========================================================================
// POST /api/trips/
// =========================================================================
const createTrip = async (req, res) => {
  try {
    const {
      title, description, tripDetails,
      startDate, endDate,
      destinations = [], budget = {}, travelers = [], tags = [],
      isPublic = false,
      origin, transportMode, flightDetails
    } = req.body;

    if (!title || !startDate || !endDate) {
      return res.status(400).json({ message: 'Thiếu thông tin bắt buộc: title, startDate, endDate' });
    }

    const trip = new Trip({
      title, description, tripDetails,
      userId: req.userId,
      startDate, endDate,
      destinations, budget, travelers, tags, isPublic,
      origin, transportMode, flightDetails
    });

    const saved = await trip.save();
    res.status(201).json({ message: 'Tạo kế hoạch thành công', trip: saved });
  } catch (error) {
    console.error('Create Trip Error:', error);
    res.status(500).json({ message: 'Lỗi server khi tạo kế hoạch', error: error.message });
  }
};

// =========================================================================
// GET /api/trips/
// =========================================================================
const listTrips = async (req, res) => {
  try {
    const trips = await Trip.find({ userId: req.userId }).sort({ createdAt: -1 });
    res.json({ trips });
  } catch (error) {
    console.error('List Trips Error:', error);
    res.status(500).json({ message: 'Lỗi server khi lấy danh sách', error: error.message });
  }
};

// =========================================================================
// GET /api/trips/:id
// =========================================================================
const getTripById = async (req, res) => {
  try {
    const trip = await Trip.findOne({ _id: req.params.id, userId: req.userId });
    if (!trip) {
      return res.status(404).json({ message: 'Không tìm thấy kế hoạch' });
    }
    res.json({ trip });
  } catch (error) {
    console.error('Get Trip Error:', error);
    res.status(500).json({ message: 'Lỗi server khi lấy kế hoạch', error: error.message });
  }
};

// =========================================================================
// PUT /api/trips/:id
// =========================================================================
const updateTrip = async (req, res) => {
  try {
    const updates = req.body || {};
    const updated = await Trip.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      { $set: updates },
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ message: 'Không tìm thấy kế hoạch để cập nhật' });
    }
    res.json({ message: 'Cập nhật thành công', trip: updated });
  } catch (error) {
    console.error('Update Trip Error:', error);
    res.status(500).json({ message: 'Lỗi server khi cập nhật kế hoạch', error: error.message });
  }
};

// =========================================================================
// DELETE /api/trips/:id
// =========================================================================
const deleteTrip = async (req, res) => {
  try {
    const deleted = await Trip.findOneAndDelete({ _id: req.params.id, userId: req.userId });
    if (!deleted) {
      return res.status(404).json({ message: 'Không tìm thấy kế hoạch để xóa' });
    }
    res.json({ message: 'Xóa kế hoạch thành công' });
  } catch (error) {
    console.error('Delete Trip Error:', error);
    res.status(500).json({ message: 'Lỗi server khi xóa kế hoạch', error: error.message });
  }
};

// =========================================================================
// POST /api/trips/from-ai
// =========================================================================
const createTripFromAI = async (req, res) => {
  try {
    const { itineraryData } = req.body;
    if (!itineraryData) {
      return res.status(400).json({ message: 'Thiếu dữ liệu itinerary' });
    }

    const {
      title, description,
      startDate, endDate,
      budget, costEstimate,
      destinations, itinerary,
      travelers = []
    } = itineraryData;

    if (!title || !startDate || !endDate) {
      return res.status(400).json({ message: 'Thiếu thông tin bắt buộc: title, startDate, endDate' });
    }

    // Xử lý Destinations
    const processedDestinations = [];
    if (destinations && destinations.length > 0) {
      processedDestinations.push(...destinations);
    } else if (itinerary && itinerary.length > 0) {
      processedDestinations.push({
        name: itinerary[0]?.activities[0]?.location || 'Điểm đến',
        arrivalDate: startDate,
        departureDate: endDate,
        activities: []
      });
    }

    // Xử lý Budget
    const totalBudget = typeof budget === 'number' ? budget : (budget?.total || 0);
    const budgetBreakdown = {
      flights: costEstimate?.flights || 0,
      accommodation: costEstimate?.hotels || 0,
      food: costEstimate?.food || 0,
      activities: costEstimate?.activities || 0,
      transport: costEstimate?.transport || 0,
      others: costEstimate?.others || 0
    };

    const trip = new Trip({
      userId: req.userId,
      title: title || 'Chuyến đi được tạo bởi AI',
      description: description || 'Lịch trình được tạo tự động bởi AI Assistant',
      startDate, endDate,
      destinations: processedDestinations,
      itinerary: itinerary || [],
      budget: {
        total: totalBudget,
        spent: 0,
        currency: 'VND',
        breakdown: budgetBreakdown
      },
      travelers: travelers.filter(t => t.name && t.name.trim() !== ''),
      status: 'planning',
      tags: ['ai-generated'],
      isPublic: false
    });

    const savedTrip = await trip.save();
    res.status(201).json({
      success: true,
      message: 'Đã lưu lịch trình vào Dashboard!',
      trip: savedTrip
    });
  } catch (error) {
    console.error('Create Trip from AI Error:', error);
    res.status(500).json({ message: 'Lỗi khi lưu chuyến đi từ AI', error: error.message });
  }
};

module.exports = { searchFlights, createTrip, listTrips, getTripById, updateTrip, deleteTrip, createTripFromAI };
