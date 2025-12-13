// fileName: openstreetmapService.js
// Service tích hợp OpenStreetMap API - Đã tối ưu cho Render (tránh lỗi 403/500)
const axios = require('axios');
const { getPlaceImage } = require('./placeImageService');

// Base URLs
const NOMINATIM_BASE_URL = 'https://nominatim.openstreetmap.org';
const OVERPASS_BASE_URL = 'https://overpass-api.de/api/interpreter';

// --- QUAN TRỌNG: CẤU HÌNH HEADERS CHUẨN ĐỂ KHÔNG BỊ CHẶN ---
// Thay đổi link bên dưới thành link deploy thực tế của bạn
const APP_REFERER = 'https://app-smart-travel-assistant.onrender.com'; 
const APP_USER_AGENT = 'SmartTravelAssistant/1.0 (hunghoang.16102005@gmail.com)';

const COMMON_HEADERS = {
  'User-Agent': APP_USER_AGENT,
  'Referer': APP_REFERER, // <--- Cực kỳ quan trọng khi chạy trên Render
  'Accept-Language': 'vi',
};

// Map type từ frontend sang OSM tags
const typeMapping = {
  hotels: {
    amenity: ['hotel', 'hostel', 'guest_house', 'motel'],
    tourism: ['hotel', 'hostel', 'guest_house', 'apartment']
  },
  restaurants: {
    amenity: ['restaurant', 'cafe', 'fast_food', 'food_court', 'bar', 'pub', 'bistro'],
    cuisine: ['vietnamese', 'asian', 'chinese', 'japanese', 'korean', 'thai']
  },
  attractions: {
    tourism: ['attraction', 'museum', 'gallery', 'theme_park', 'zoo', 'aquarium', 'viewpoint'],
    historic: ['monument', 'memorial', 'castle', 'ruins'],
    leisure: ['park', 'playground', 'sports_centre', 'stadium']
  }
};

// Normalize OSM result
const normalizePlace = (place, type = 'hotels', photoUrl = null) => {
  if (!place) return null;
  
  let lat = null;
  let lng = null;
  
  if (place.lat && place.lon) {
    lat = Number(place.lat);
    lng = Number(place.lon);
  } else if (place.geometry && place.geometry.coordinates) {
    lng = Number(place.geometry.coordinates[0]);
    lat = Number(place.geometry.coordinates[1]);
  } else if (place.center) {
    lat = Number(place.center.lat);
    lng = Number(place.center.lon);
  }

  const address = place.address || {};
  const addressParts = [];
  if (address.road) addressParts.push(address.road);
  if (address.house_number) addressParts.push(address.house_number);
  if (address.suburb || address.neighbourhood) addressParts.push(address.suburb || address.neighbourhood);
  if (address.city || address.town || address.village) addressParts.push(address.city || address.town || address.village);
  const vicinity = addressParts.length > 0 
    ? addressParts.join(', ') 
    : (place.display_name || '').split(',').slice(0, 3).join(',');

  const name = place.name || place.tags?.name || place.display_name?.split(',')[0] || 'Không rõ tên';

  return {
    place_id: place.place_id || place.id || `${lat}_${lng}`,
    name: name,
    rating: null,
    user_ratings_total: 0,
    vicinity: vicinity,
    lat: lat,
    lng: lng,
    photo: photoUrl,
    types: place.tags ? Object.keys(place.tags).filter(k => k.startsWith('amenity') || k.startsWith('tourism') || k.startsWith('leisure')) : [],
    tags: place.tags || {},
  };
};

/**
 * Autocomplete - Tìm kiếm địa điểm bằng text
 * SỬ DỤNG PHOTON API
 */
const autocomplete = async (query) => {
  if (!query || query.length < 2) return [];

  // Lưu ý: URL không có dấu gạch chéo cuối cùng
  const url = `https://photon.komoot.io/api`;
  
  const params = {
    q: query,
    limit: 10,
  };

  console.log('🔍 Photon Autocomplete:', { query });

  try {
    // --- SỬA QUAN TRỌNG TẠI ĐÂY ---
    // 1. Chỉ truyền 'params', KHÔNG truyền 'headers'
    // 2. Photon API sẽ lỗi 400 nếu nhận header User-Agent/Referer lạ
    const response = await axios.get(url, { params });
    // ------------------------------
    
    const results = response.data.features || [];
    
    return results.map(item => {
      const props = item.properties;
      const coords = item.geometry.coordinates; 
      
      const addressParts = [
        props.street,
        props.district, 
        props.city, 
        props.state, 
        props.country
      ].filter(Boolean);

      return {
        description: props.name || addressParts[0] || 'Không rõ tên',
        secondary_description: addressParts.join(', '),
        place_id: props.osm_id?.toString(),
        locationId: `${coords[1]},${coords[0]}`,
        resultType: props.osm_type || 'place',
        lat: Number(coords[1]),
        lng: Number(coords[0]),
      };
    });

  } catch (error) {
    console.error('❌ Photon Autocomplete Error:', error.message);
    // Nếu vẫn lỗi, in ra data lỗi để debug
    if (error.response) console.error('Photon Response:', error.response.data);
    return []; 
  }
};

/**
 * Tìm kiếm địa điểm xung quanh bằng Overpass API
 */
const searchNearby = async (lat, lng, type = 'hotels', radius = 2000, limit = 20) => {
  console.log('🔍 OSM Overpass - Searching nearby:', { lat, lng, type, radius });

  const tags = typeMapping[type] || typeMapping.hotels;
  
  let query = `[out:json][timeout:25];
(
`;
  // ... (Logic tạo query giữ nguyên như cũ của bạn) ...
  if (type === 'hotels') {
    tags.amenity?.forEach(amenity => {
      query += `  node["amenity"="${amenity}"](around:${radius},${lat},${lng});\n`;
      query += `  way["amenity"="${amenity}"](around:${radius},${lat},${lng});\n`;
    });
    tags.tourism?.forEach(tourism => {
      query += `  node["tourism"="${tourism}"](around:${radius},${lat},${lng});\n`;
      query += `  way["tourism"="${tourism}"](around:${radius},${lat},${lng});\n`;
    });
  }
  
  if (type === 'restaurants') {
    tags.amenity?.forEach(amenity => {
      query += `  node["amenity"="${amenity}"](around:${radius},${lat},${lng});\n`;
      query += `  way["amenity"="${amenity}"](around:${radius},${lat},${lng});\n`;
    });
  }
  
  if (type === 'attractions') {
    tags.tourism?.forEach(tourism => {
      query += `  node["tourism"="${tourism}"](around:${radius},${lat},${lng});\n`;
      query += `  way["tourism"="${tourism}"](around:${radius},${lat},${lng});\n`;
    });
    tags.historic?.forEach(historic => {
      query += `  node["historic"="${historic}"](around:${radius},${lat},${lng});\n`;
      query += `  way["historic"="${historic}"](around:${radius},${lat},${lng});\n`;
    });
    tags.leisure?.forEach(leisure => {
      query += `  node["leisure"="${leisure}"](around:${radius},${lat},${lng});\n`;
      query += `  way["leisure"="${leisure}"](around:${radius},${lat},${lng});\n`;
    });
  }

  query += `);
out center meta ${limit};
`;

  try {
    const response = await axios.post(OVERPASS_BASE_URL, query, {
      headers: {
        'Content-Type': 'text/plain',
        ...COMMON_HEADERS, // Thêm headers vào đây
      },
    });

    const elements = response.data.elements || [];
    console.log(`✅ Found ${elements.length} places from Overpass`);

    const placesPromises = elements.map(async (element) => {
      const addressFromTags = {
        house_number: element.tags?.['addr:housenumber'],
        road: element.tags?.['addr:street'],
        suburb: element.tags?.['addr:suburb'] || element.tags?.['addr:ward'] || element.tags?.['addr:district'],
        city: element.tags?.['addr:city'] || element.tags?.['addr:province'],
        town: element.tags?.['addr:town'],
        village: element.tags?.['addr:village']
      };

      const place = {
        id: element.id,
        lat: element.lat || element.center?.lat,
        lon: element.lon || element.center?.lon,
        name: element.tags?.name,
        tags: element.tags,
        type: element.type,
        address: addressFromTags,
        display_name: element.tags?.name 
      };
      
      const normalizedPlace = normalizePlace(place, type);
      if (normalizedPlace) {
        try {
          const photoUrl = await getPlaceImage(normalizedPlace, type);
          normalizedPlace.photo = photoUrl;
        } catch (error) {
          console.warn(`⚠️ Error fetching image:`, error.message);
        }
      }
      return normalizedPlace;
    });
    
    const places = (await Promise.all(placesPromises)).filter(Boolean);

    if (places.length < 5) {
      console.log('⚠️ Overpass few results, trying Nominatim...');
      const nominatimResults = await searchNearbyNominatim(lat, lng, type, radius);
      // Merge
      const merged = [...places];
      nominatimResults.forEach(np => {
        if (!merged.find(p => p.place_id === np.place_id)) {
          merged.push(np);
        }
      });
      return merged.slice(0, 20);
    }
    return places.slice(0, 20);
  } catch (error) {
    console.error('❌ OSM Overpass Error:', error.message);
    console.log('⚠️ Falling back to Nominatim...');
    return await searchNearbyNominatim(lat, lng, type, radius);
  }
};

/**
 * Tìm kiếm địa điểm xung quanh bằng Nominatim (fallback method)
 */
const searchNearbyNominatim = async (lat, lng, type = 'hotels', radius = 2000) => {
  const searchTerms = {
    hotels: 'hotel',
    restaurants: 'restaurant',
    attractions: 'attraction'
  };

  const searchTerm = searchTerms[type] || 'hotel';
  const url = `${NOMINATIM_BASE_URL}/search`;
  
  const params = {
    q: searchTerm,
    format: 'json',
    addressdetails: 1,
    limit: 20,
    viewbox: `${lng - 0.01},${lat + 0.01},${lng + 0.01},${lat - 0.01}`,
    bounded: 1,
    'accept-language': 'vi',
  };

  try {
    // SỬ DỤNG COMMON HEADERS (Có Referer & Email)
    const response = await axios.get(url, { params, headers: COMMON_HEADERS });
    const results = response.data || [];
    
    const filtered = results
      .map(item => {
        const itemLat = Number(item.lat);
        const itemLng = Number(item.lon);
        const distance = calculateDistance(lat, lng, itemLat, itemLng);
        return { ...item, distance };
      })
      .filter(item => item.distance <= radius / 1000)
      .sort((a, b) => a.distance - b.distance);

    console.log(`✅ Found ${filtered.length} places from Nominatim`);
    
    const placesPromises = filtered.map(async (item) => {
      const normalizedPlace = normalizePlace(item, type);
      if (normalizedPlace) {
        try {
          const photoUrl = await getPlaceImage(normalizedPlace, type);
          normalizedPlace.photo = photoUrl;
        } catch (error) {
          console.warn(`⚠️ Error fetching image:`, error.message);
        }
      }
      return normalizedPlace;
    });
    
    return (await Promise.all(placesPromises)).filter(Boolean);
  } catch (error) {
    console.error('❌ OSM Nominatim Search Error:', error.message);
    // Trả về mảng rỗng để không làm crash luồng chính
    return [];
  }
};

// ... (Hàm calculateDistance và searchByText giữ nguyên) ...
const calculateDistance = (lat1, lon1, lat2, lon2) => {
    const R = 6371; 
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c; 
};

const searchByText = async (query, type = 'hotels') => {
  const searchTerms = {
    hotels: 'hotel',
    restaurants: 'restaurant',
    attractions: 'attraction'
  };
  const searchTerm = `${searchTerms[type]} ${query}`;
  return await autocomplete(searchTerm);
};

/**
 * Lấy chi tiết địa điểm
 * Lưu ý: Nominatim API yêu cầu ID phải có tiền tố (R = Relation, W = Way, N = Node)
 * Ví dụ: R12345, W67890. Nếu chỉ có số, Nominatim có thể báo lỗi.
 */
const getPlaceDetails = async (placeId) => {
  const url = 'https://nominatim.openstreetmap.org/lookup';
  
  const params = {
    osm_ids: placeId, // ID phải kèm tiền tố nếu dùng Lookup (VD: W123456)
    format: 'json',
    addressdetails: 1,
    'accept-language': 'vi',
  };

  // --- BẮT BUỘC PHẢI CÓ HEADERS CHO NOMINATIM ---
  // Không được xóa đoạn này (khác với Photon)
  const headers = {
    'User-Agent': 'SmartTravelAssistant/1.0 (hunghoang.16102005@gmail.com)',
    'Referer': 'https://app-smart-travel-assistant.onrender.com',
  };
  // ----------------------------------------------

  try {
    const response = await axios.get(url, { params, headers });
    const results = response.data || [];
    
    if (results.length === 0) {
      // Trả về null hoặc object rỗng thay vì throw Error để tránh sập server
      console.log(`⚠️ Không tìm thấy chi tiết cho ID: ${placeId}`);
      return null;
    }

    return normalizePlace(results[0]);
  } catch (error) {
    console.error('❌ OSM Place Details Error:', error.message);
    if (error.response) console.error('Data:', error.response.data);
    throw new Error(`Lỗi chi tiết địa điểm: ${error.message}`);
  }
};


module.exports = {
  autocomplete,
  searchNearby,
  searchByText,
  getPlaceDetails,
  typeMapping,
};
