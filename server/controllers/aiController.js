// fileName: controllers/aiController.js
// Xử lý request/response cho tất cả AI-related endpoints

const geminiService = require('../services/gemini');
const flightService = require('../services/flightapi');
const responseFormatter = require('../services/responseFormatter');
const conversationManager = require('../services/conversationManager');
const weatherService = require('../services/weatherService');
const geocodeService = require('../services/geocodeService');
const openstreetmapService = require('../services/openstreetmapService');
const { createSmartItinerary, calculateCostFromTags } = require('../services/itineraryService');

// =========================================================================
// POST /api/ai/plan-trip
// =========================================================================
const planTrip = async (req, res) => {
  try {
    const { destination, duration, budget, interests, travelStyle, groupSize, startDate, specialRequirements } = req.body;
    const plan = await geminiService.generateTripPlan({
      destination, duration, budget, interests, travelStyle, groupSize, startDate, specialRequirements
    });
    res.json({
      success: true,
      message: 'Tạo lịch trình thành công',
      plan: plan.plan,
      usage: plan.usage,
      metadata: { destination, duration, budget, generatedAt: new Date().toISOString() }
    });
  } catch (error) {
    console.error('Error generating trip plan:', error);
    res.status(500).json({ success: false, message: 'Lỗi khi tạo lịch trình', error: error.message });
  }
};

// =========================================================================
// POST /api/ai/recommendations
// =========================================================================
const getRecommendations = async (req, res) => {
  try {
    const { preferences, budget, duration, season, previousDestinations, travelStyle } = req.body;
    const recommendations = await geminiService.recommendDestinations({
      preferences, budget, duration, season, previousDestinations, travelStyle
    });
    res.json({
      success: true,
      message: 'Gợi ý điểm đến thành công',
      recommendations: recommendations.recommendations,
      usage: recommendations.usage,
      metadata: { preferences, budget, duration, season, generatedAt: new Date().toISOString() }
    });
  } catch (error) {
    console.error('Error generating recommendations:', error);
    res.status(500).json({ success: false, message: 'Lỗi khi tạo gợi ý', error: error.message });
  }
};

// =========================================================================
// POST /api/ai/generate-content
// =========================================================================
const generateContent = async (req, res) => {
  try {
    const { type, topic, destination, length, style, language } = req.body;
    const content = await geminiService.generateContent({ type, topic, destination, length, style, language });
    res.json({
      success: true,
      message: 'Sinh nội dung thành công',
      content: content.content,
      usage: content.usage,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error generating content:', error);
    res.status(500).json({ success: false, message: 'Lỗi khi sinh nội dung', error: error.message });
  }
};

// =========================================================================
// POST /api/ai/chat
// =========================================================================
const chat = async (req, res) => {
  try {
    const { message, conversationHistory = [] } = req.body;
    const intent = await geminiService.extractFlightInfo(message);
    let response;

    if (intent.isFlightQuery && intent.origin && intent.destination && intent.date) {
      const hasValidReturnDate =
        intent.returnDate &&
        intent.returnDate !== 'null' &&
        intent.returnDate !== 'undefined' &&
        /^\d{4}-\d{2}-\d{2}$/.test(intent.returnDate);

      if (hasValidReturnDate) {
        const roundTripData = await flightService.searchRoundTripFlights(
          intent.origin, intent.destination, intent.date, intent.returnDate
        );
        response = await geminiService.chatWithRoundTripContext(message, conversationHistory, roundTripData);
      } else {
        const flightData = await flightService.searchFlights(intent.origin, intent.destination, intent.date);
        response = await geminiService.chatWithFlightContext(message, conversationHistory, flightData);
      }
    } else {
      response = await geminiService.chat(message, conversationHistory);
    }

    res.json({
      success: true,
      message: 'Phản hồi AI thành công',
      response: response.response,
      usage: response.usage,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error in AI chat:', error);
    res.status(500).json({ success: false, message: 'Lỗi khi xử lý tin nhắn', error: error.message });
  }
};

// =========================================================================
// POST /api/ai/smart-plan
// =========================================================================
const smartPlan = async (req, res) => {
  try {
    const { message, destination, startDate, duration, budget, interests, travelStyle, userPreferences } = req.body;

    // Trường hợp 1: Chỉ có message, chưa có destination cụ thể
    if (message && !destination) {
      const intent = await geminiService.analyzeSmartIntent(message);
      if (intent.needsMoreInfo) {
        return res.json({
          success: true,
          needsMoreInfo: true,
          followUpQuestion: intent.followUpQuestion,
          currentIntent: intent
        });
      }
      const itineraryData = await geminiService.createSmartItinerary({
        destination: intent.destination,
        startDate: intent.startDate,
        duration: intent.duration || 3,
        budget: intent.budget || 5000000,
        interests: intent.interests || [],
        travelStyle
      });
      const structuredResponse = responseFormatter.formatItinerary(itineraryData);
      return res.json({ success: true, ...structuredResponse });
    }

    // Trường hợp 2: Đã có đủ thông tin cơ bản
    if (destination && startDate && duration) {
      const weather = await weatherService.getForecast(destination);
      const hotels = await openstreetmapService.searchNearby(0, 0, 'hotels', 1000, 1);
      const restaurants = await openstreetmapService.searchNearby(0, 0, 'restaurants', 1000, 5);
      const attractions = await openstreetmapService.searchNearby(0, 0, 'attractions', 1000, 5);

      const itinerary = createSmartItinerary({
        destination,
        startDate,
        durationDays: parseInt(duration),
        attractions,
        restaurants,
        hotels: hotels[0],
        weather,
        userPreferences: userPreferences || {}
      });

      return res.json({
        success: true,
        type: 'itinerary_plan',
        summary: `Lịch trình ${duration} ngày tại ${destination}`,
        data: itinerary
      });
    }

    return res.status(400).json({ success: false, message: 'Thiếu thông tin' });
  } catch (error) {
    console.error('Smart Plan Error:', error);
    res.status(500).json({ success: false, message: 'Lỗi khi tạo lịch trình', error: error.message });
  }
};

// =========================================================================
// POST /api/ai/conversation
// =========================================================================
const conversation = async (req, res) => {
  res.type('application/json');
  try {
    const { action, value } = req.body;
    const userId = req.userId;

    switch (action) {
      case 'start': {
        conversationManager.resetConversation(userId);
        const startResponse = conversationManager.generateResponse(userId);
        return res.json(startResponse);
      }

      case 'input': {
        const response = conversationManager.generateResponse(userId, value);

        // FETCH: DESTINATION SELECTION
        if (
          response.type === 'conversation' &&
          response.loading === true &&
          conversationManager.getConversation(userId).step === 'destination_selection'
        ) {
          const conv = conversationManager.getConversation(userId);
          const data = conv.data;
          try {
            const coords = await geocodeService.getCoordinates(data.destination);
            const allWeather = await weatherService.getForecast(data.destination);
            const weather = allWeather.slice(0, 3);
            const attractions = await openstreetmapService.searchNearby(coords.lat, coords.lng, 'attractions', 5000, 10);

            const attractionsWithInfo = attractions.map(attr => ({
              ...attr,
              estimatedDuration: '2-3h',
              estimatedCost: calculateCostFromTags(attr.tags, 'attraction'),
              rating: parseFloat(attr.tags?.rating) || 4.5
            }));

            const hotels = await openstreetmapService.searchNearby(coords.lat, coords.lng, 'hotels', 3000, 3);
            const hotelsWithPrice = hotels.map(hotel => ({
              ...hotel,
              estimatedCost: calculateCostFromTags(hotel.tags, 'hotel')
            }));

            conv.data.weather = weather;
            conv.data.attractionsAvailable = attractionsWithInfo;
            conv.data.hotelsSample = hotelsWithPrice;
            conv.data.coordinates = coords;
            conversationManager.updateConversation(userId, conv);

            return res.json({
              type: 'destination_selection',
              destination: data.destination,
              weather,
              attractions: attractionsWithInfo,
              hotelsSample: hotels,
              selectedAttractions: data.selectedAttractions || [],
              message: `🏖️ **${data.destination.toUpperCase()} - CHỌN ĐIỂM THAM QUAN**`
            });
          } catch (apiError) {
            console.error('API Error', apiError);
            conv.step = 'summary';
            conversationManager.updateConversation(userId, conv);
            return res.json(conversationManager.generateResponse(userId));
          }
        }

        // FETCH: GENERATING SUGGESTIONS
        if (
          response.type === 'conversation' &&
          response.loading === true &&
          conversationManager.getConversation(userId).step === 'generating_suggestions'
        ) {
          const conv = conversationManager.getConversation(userId);
          const data = conv.data;
          try {
            const coords = data.coordinates || await geocodeService.getCoordinates(data.destination);
            const selectedAttractionsData = (data.attractionsAvailable || []).filter(
              attr => (data.selectedAttractions || []).includes(attr.name)
            );
            const restaurants = await openstreetmapService.searchNearby(coords.lat, coords.lng, 'restaurants', 3000, 5);
            const restaurantsWithPrice = restaurants.map(res => ({
              ...res,
              estimatedCost: calculateCostFromTags(res.tags, 'restaurant')
            }));
            const hotels = data.hotelsSample || [];

            const itinerary = createSmartItinerary({
              destination: data.destination,
              startDate: data.startDate,
              endDate: data.endDate,
              durationDays: data.durationDays,
              attractions: selectedAttractionsData.length > 0 ? selectedAttractionsData : (data.attractionsAvailable || []),
              restaurants,
              hotels: hotels[0],
              weather: data.weather || [],
              userPreferences: conv.data.userPreferences || {}
            });

            // === TÍNH CHI PHÍ DỰA TRÊN ORIGIN ===
            const transportMode = data.transportMode || 'personal';
            const origin = data.origin || '';
            const destination = data.destination || '';

            const isSameCity =
              origin.toLowerCase().includes(destination.toLowerCase()) ||
              destination.toLowerCase().includes(origin.toLowerCase());

            let mainTransportRate = 0;
            if (!isSameCity) {
              switch (transportMode) {
                case 'flight':
                  if (
                    (origin.includes('Hà Nội') && destination.includes('Hồ Chí Minh')) ||
                    (origin.includes('Hồ Chí Minh') && destination.includes('Hà Nội'))
                  ) {
                    mainTransportRate = 3000000;
                  } else {
                    mainTransportRate = 2000000;
                  }
                  break;
                case 'personal':
                default:
                  mainTransportRate = 500000;
              }
            }

            // --- TÍNH TOÁN COST ESTIMATE ---
            let estFood = 0;
            let estActivities = 0;
            const estAccommodation = hotels.length > 0 ? 500000 * data.durationDays : 0;

            itinerary.forEach(day => {
              day.activities.forEach(act => {
                if (act.type === 'meal') estFood += act.cost || 0;
                if (act.type === 'attraction') estActivities += act.cost || 0;
              });
            });

            switch (transportMode) {
              case 'flight':
                mainTransportRate = 2500000;
                break;
              case 'personal':
              default:
                mainTransportRate = 500000;
            }

            const totalMainTransport = mainTransportRate * (data.numPeople || 1);
            const localTransport = 150000 * data.durationDays;

            let finalFlightCost = 0;
            let finalTransportCost = 0;
            if (transportMode === 'flight') {
              finalFlightCost = totalMainTransport;
              finalTransportCost = localTransport;
            } else {
              finalFlightCost = 0;
              finalTransportCost = totalMainTransport + localTransport;
            }

            const costEstimate = {
              flights: finalFlightCost,
              hotels: estAccommodation,
              food: estFood,
              activities: estActivities,
              transport: finalTransportCost,
              others: 500000,
              total: finalFlightCost + estAccommodation + estFood + estActivities + finalTransportCost + 500000
            };

            conv.data.selectedAttractionsData = selectedAttractionsData;
            conv.data.hotels = hotels;
            conv.data.restaurants = restaurantsWithPrice;
            conv.data.itinerary = itinerary;
            conv.data.costEstimate = costEstimate;
            conv.data.origin = origin;
            conv.step = 'summary';
            conversationManager.updateConversation(userId, conv);

            return res.json(conversationManager.generateResponse(userId));
          } catch (apiError) {
            console.error('API Error', apiError);
            conv.step = 'summary';
            conversationManager.updateConversation(userId, conv);
            return res.json(conversationManager.generateResponse(userId));
          }
        }

        return res.json(response);
      }

      case 'confirm': {
        let conv = conversationManager.getConversation(userId);

        // Nhận dữ liệu chỉnh sửa từ frontend nếu có
        try {
          if (value && typeof value === 'string' && (value.trim().startsWith('{') || value.trim().startsWith('['))) {
            console.log('📝 [CONFIRM] Nhận dữ liệu đầy đủ từ Frontend...');
            const incomingData = JSON.parse(value);

            if (incomingData.itinerary && Array.isArray(incomingData.itinerary)) {
              conv.data.itinerary = incomingData.itinerary;
            }
            if (incomingData.costEstimate) {
              conv.data.costEstimate = incomingData.costEstimate;
            }
            if (incomingData.destinations && Array.isArray(incomingData.destinations)) {
              conv.data.destinations = incomingData.destinations;
            }
            if (incomingData.startDate) conv.data.startDate = incomingData.startDate;
            if (incomingData.endDate) conv.data.endDate = incomingData.endDate;
            if (incomingData.durationDays) conv.data.durationDays = incomingData.durationDays;
            if (incomingData.numPeople) conv.data.numPeople = incomingData.numPeople;
            if (incomingData.budget) conv.data.budget = incomingData.budget;

            conversationManager.updateConversation(userId, conv);
          }
        } catch (e) {
          console.log('ℹ️ Confirm text only, using session data.');
        }

        const tripData = conv.data;
        const numDuration = tripData.durationDays || 3;

        // Xử lý ngày tháng an toàn
        let safeStartDate = tripData.startDate ? new Date(tripData.startDate) : new Date();
        if (isNaN(safeStartDate.getTime())) safeStartDate = new Date();
        const endDate = new Date(safeStartDate);
        endDate.setDate(endDate.getDate() + numDuration);

        const attractions = tripData.selectedAttractionsData || tripData.attractionsAvailable || [];
        const restaurants = tripData.restaurants || [];
        const hotels = tripData.hotels || tripData.hotelsSample || [];
        const weather = tripData.weather || [];

        // Xử lý Travelers
        let travelersArray = tripData.travelers;
        if (!travelersArray || travelersArray.length === 0) {
          const count = tripData.numPeople || 1;
          travelersArray = Array.from({ length: count }, (_, i) => ({
            name: `Du khách ${i + 1}`,
            email: '',
            phone: ''
          }));
        }

        // Helper format danh sách fallback
        const formatListFallback = (list) => list.map(item => {
          const name = item.name || item;
          const addr = item.location || item.vicinity || '';
          return addr ? `${name}, ${addr}` : name;
        });

        const finalDestinations = tripData.destinations || [{
          name: tripData.destination,
          arrivalDate: safeStartDate.toISOString().split('T')[0],
          departureDate: endDate.toISOString().split('T')[0],
          weather,
          hotels: formatListFallback(hotels),
          restaurants: formatListFallback(restaurants),
          attractions: formatListFallback(attractions),
          hotel: hotels.length > 0 ? hotels[0].name : ''
        }];

        const finalCostEstimate = tripData.costEstimate || { total: 0 };

        const formattedData = {
          title: `Du lịch ${tripData.destination} ${numDuration} ngày`,
          description: `Chuyến đi tự túc ${numDuration} ngày tại ${tripData.destination}`,
          startDate: safeStartDate.toISOString().split('T')[0],
          endDate: endDate.toISOString().split('T')[0],
          budget: tripData.budget || 5000000,
          costEstimate: finalCostEstimate,
          destinations: finalDestinations,
          travelers: travelersArray,
          itinerary: tripData.itinerary,
          metadata: { generatedBy: 'AI', generatedAt: new Date().toISOString() }
        };

        conversationManager.resetConversation(userId);
        return res.json({
          type: 'trip_created',
          message: '🎉 Đã tạo chuyến đi thành công!',
          tripData: formattedData,
          actions: [
            { id: 'view', label: '📅 Xem chi tiết', value: 'view' },
            { id: 'dashboard', label: '📊 Về Dashboard', value: 'dashboard' }
          ]
        });
      }

      case 'reset': {
        conversationManager.resetConversation(userId);
        return res.json({ message: 'Đã reset cuộc hội thoại' });
      }

      default:
        return res.status(400).json({ success: false, message: 'Invalid action' });
    }
  } catch (error) {
    console.error('Conversation Error:', error);
    res.status(500).json({ success: false, message: 'Lỗi khi xử lý cuộc hội thoại', error: error.message });
  }
};

module.exports = { planTrip, getRecommendations, generateContent, chat, smartPlan, conversation };
