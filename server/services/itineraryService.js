// fileName: services/itineraryService.js
// Chứa business logic xây dựng lịch trình và tính chi phí từ OSM tags

/**
 * Tính chi phí dựa trên OSM tags
 * @param {object} tags - OSM tags object
 * @param {string} type - Loại địa điểm: 'attraction' | 'hotel' | 'restaurant'
 * @returns {number} Chi phí ước tính (VND)
 */
function calculateCostFromTags(tags, type = 'attraction') {
  if (!tags) return 0;

  // 1. Kiểm tra xem có tag miễn phí không
  if (tags.fee === 'no' || tags.access === 'public') return 0;

  // 2. XỬ LÝ KHÁCH SẠN (Dựa vào số sao)
  if (type === 'hotel' || tags.tourism === 'hotel') {
    const stars = parseInt(tags.stars) || 0;
    if (stars >= 5) return 2500000; // 5 sao
    if (stars === 4) return 1500000; // 4 sao
    if (stars === 3) return 800000;  // 3 sao
    if (tags.tourism === 'hostel' || tags.tourism === 'guest_house') return 300000; // Nhà nghỉ/Hostel
    return 600000; // Mặc định khách sạn thường
  }

  // 3. XỬ LÝ NHÀ HÀNG (Dựa vào loại hình)
  if (type === 'restaurant' || tags.amenity === 'restaurant') {
    if (tags.cuisine === 'fine_dining') return 500000;
    if (tags.amenity === 'fast_food' || tags.amenity === 'cafe') return 50000;
    if (tags.amenity === 'food_court') return 40000;
    return 150000; // Nhà hàng trung bình
  }

  // 4. XỬ LÝ ĐỊA ĐIỂM THAM QUAN (Dựa vào loại hình)
  if (type === 'attraction') {
    // Công viên, biển, quảng trường -> Thường miễn phí
    if (tags.leisure === 'park' || tags.natural === 'beach' || tags.place === 'square') {
      return 0;
    }
    // Bảo tàng, khu di tích -> Có vé
    if (tags.tourism === 'museum' || tags.historic === 'memorial') {
      return 40000;
    }
    // Công viên giải trí -> Vé cao
    if (tags.tourism === 'theme_park' || tags.leisure === 'water_park') {
      return 300000;
    }
    // Nếu có tag fee=yes nhưng không rõ giá -> Mức trung bình
    if (tags.fee === 'yes') return 50000;
  }

  // Mặc định nếu không tìm thấy thông tin gì
  return 0;
}

/**
 * Tạo lịch trình thông minh dựa trên dữ liệu địa điểm và tuỳ chọn người dùng
 * @param {object} params
 * @param {string} params.destination
 * @param {string} params.startDate
 * @param {string} params.endDate
 * @param {number} params.durationDays
 * @param {Array}  params.attractions
 * @param {Array}  params.restaurants
 * @param {object} params.hotels
 * @param {Array}  params.weather
 * @param {object} params.userPreferences
 * @returns {Array} Mảng lịch trình theo ngày
 */
function createSmartItinerary({
  destination,
  startDate,
  endDate,
  durationDays,
  attractions,
  restaurants,
  hotels,
  weather,
  userPreferences = {}
}) {
  const itinerary = [];

  // === 1. XỬ LÝ DỮ LIỆU NGƯỜI DÙNG NHẬP ===
  const userAttractions = userPreferences.attractions
    ? userPreferences.attractions.split(',').map(s => s.trim())
    : [];

  const userRestaurants = userPreferences.restaurants
    ? userPreferences.restaurants.split(',').map(s => s.trim())
    : [];

  const userHotelName = userPreferences.hotel ? userPreferences.hotel.trim() : null;

  // === 2. MERGE DỮ LIỆU ===
  let finalAttractions = [...attractions];
  if (userAttractions.length > 0) {
    const userAttrObjects = userAttractions.map(name => ({
      name,
      address: 'Địa điểm theo yêu cầu',
      estimatedDuration: '2-3h',
      estimatedCost: 100000
    }));
    finalAttractions = [...userAttrObjects, ...attractions];
  }

  const currentHotel = userHotelName
    ? { name: userHotelName, address: 'Khách sạn đã chọn' }
    : (hotels?.name ? hotels : { name: 'Khách sạn trung tâm', address: destination });

  for (let day = 0; day < durationDays; day++) {
    const currentDate = new Date(startDate);
    currentDate.setDate(currentDate.getDate() + day);
    const dateStr = currentDate.toISOString().split('T')[0];
    const dayWeather = weather.find(w => w.date === dateStr) || {};

    const dayActivities = [];

    // --- SÁNG ---
    if (day === 0) {
      dayActivities.push({
        time: '14:00',
        type: 'checkin',
        title: `🏨 Check-in: ${currentHotel.name}`,
        description: currentHotel.address,
        duration: '1h',
        cost: currentHotel.estimatedCost || 0
      });
    } else {
      const morningAttrIdx = (day - 1) * 2;
      if (morningAttrIdx < finalAttractions.length) {
        const attr = finalAttractions[morningAttrIdx];
        dayActivities.push({
          time: '08:30',
          type: 'attraction',
          title: `🎯 ${attr.name}`,
          description: attr.address || 'Tham quan',
          duration: attr.estimatedDuration || '3h',
          cost: attr.estimatedCost
        });
      }
    }

    // --- TRƯA ---
    let lunchCost = 150000;
    if (restaurants && restaurants.length > 0) {
      const res = restaurants[day % restaurants.length];
      lunchCost = res.estimatedCost || 150000;
    }

    let lunchName = 'Nhà hàng địa phương';
    let lunchDesc = 'Gợi ý ngon miệng';

    if (userRestaurants.length > 0) {
      lunchName = userRestaurants[day % userRestaurants.length];
      lunchDesc = 'Theo sở thích của bạn';
    } else if (restaurants && restaurants.length > 0) {
      lunchName = restaurants[day % restaurants.length]?.name;
      lunchDesc = restaurants[day % restaurants.length]?.address || 'Ăn trưa';
    }

    dayActivities.push({
      time: '12:00',
      type: 'meal',
      title: `🍽️ Ăn trưa: ${lunchName}`,
      description: lunchDesc,
      duration: '1.5h',
      cost: lunchCost
    });

    // --- CHIỀU ---
    const afternoonAttrIdx = (day === 0) ? 0 : ((day - 1) * 2 + 1);
    if (afternoonAttrIdx < finalAttractions.length && day !== durationDays - 1) {
      const attr = finalAttractions[afternoonAttrIdx];
      dayActivities.push({
        time: '14:30',
        type: 'attraction',
        title: `🎯 ${attr.name}`,
        description: attr.address || 'Khám phá',
        duration: attr.estimatedDuration || '2-3h',
        cost: attr.estimatedCost || 0
      });
    }

    // --- TỐI ---
    if (day !== durationDays - 1) {
      let dinnerName = 'Nhà hàng đặc sản';
      let dinnerDesc = 'Thưởng thức ẩm thực đêm';

      if (userRestaurants.length > 0) {
        dinnerName = userRestaurants[(day + 1) % userRestaurants.length];
        dinnerDesc = 'Theo sở thích của bạn';
      } else if (restaurants && restaurants.length > 0) {
        dinnerName = restaurants[(day + 1) % restaurants.length]?.name;
        dinnerDesc = restaurants[(day + 1) % restaurants.length]?.address || 'Ăn tối';
      }

      dayActivities.push({
        time: '19:00',
        type: 'meal',
        title: `🍽️ Ăn tối: ${dinnerName}`,
        description: dinnerDesc,
        duration: '1.5h',
        cost: 300000
      });
    }

    // Last day: Check-out
    if (day === durationDays - 1) {
      dayActivities.push({
        time: '10:00',
        type: 'checkout',
        title: '🏨 Check-out & Ra sân bay',
        description: 'Trả phòng và kết thúc hành trình',
        duration: '2h',
        cost: 0
      });
    }

    itinerary.push({
      day: day + 1,
      date: dateStr,
      weather: dayWeather,
      activities: dayActivities
    });
  }

  return itinerary;
}

module.exports = { createSmartItinerary, calculateCostFromTags };
