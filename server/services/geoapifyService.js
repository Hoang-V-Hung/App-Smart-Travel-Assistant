// server/services/geoapifyService.js
const axios = require('axios');
const Destination = require('../models/Destination');
const { findLocationData, LOCATION_METADATA } = require('../constants/vietnamLocations');

// --- TẠO DATA GIẢ (FALLBACK) ---
const createFallbackDestination = (locationKey) => {
  const meta = LOCATION_METADATA[locationKey];
  if (!meta) return null;

  const formatName = locationKey.charAt(0).toUpperCase() + locationKey.slice(1);

  // Map famousPlaces từ Config sang Model
  let mappedFamousSpots = [];
  if (meta.famousPlaces && Array.isArray(meta.famousPlaces)) {
    mappedFamousSpots = meta.famousPlaces.map(spot => {
      // Nếu chỉ là string (data cũ), convert sang object và tạo ảnh giả
      if (typeof spot === 'string') {
        return {
          name: spot,
          description: `Khám phá vẻ đẹp nổi tiếng của ${spot}`,
          image: `https://placehold.co/600x400?text=${encodeURIComponent(spot)}`
        };
      }
      // Nếu đã là object, kiểm tra xem có ảnh chưa, nếu chưa thì thêm ảnh giả
      return {
        ...spot,
        image: spot.image || `https://placehold.co/600x400?text=${encodeURIComponent(spot.name)}`
      };
    });
  }

  return {
    name: `Thành phố ${formatName}`,
    country: 'Việt Nam',
    city: `Thành phố ${formatName}`,
    location: {
      type: 'Point',
      coordinates: [meta.lng || 105.8, meta.lat || 21.0]
    },
    category: 'city',

    specialties: meta.specialties || "Đặc sản đang cập nhật",
    bestTimeToVisit: [meta.bestTime || "Quanh năm"],
    description: meta.description,

    // 🔥 LƯU DANH SÁCH CHI TIẾT CÓ ẢNH 🔥
    famousSpots: mappedFamousSpots,
    // ------------------------

    recommendedDuration: 3,
    climate: 'tropical',
    images: [`https://images.unsplash.com/photo-1504214208698-ea1916a2195a?w=800&auto=format&fit=crop`],
    rating: { average: 4.8, count: 150 },
    budgetRange: { min: 500000, max: 3000000 },
    isActive: true,
    safety: { level: 'safe', notes: ['An ninh tốt'] }
  };
};

// --- TRANSFORM DATA TỪ API ---
const transformGeoapifyFeature = (feature) => {
  const props = feature.properties;
  const locationName = props.city || props.state || props.name || '';
  const metadata = findLocationData(locationName) || findLocationData(props.name);

  if (!metadata) return null;

  let mappedFamousSpots = [];
  if (metadata.famousPlaces && Array.isArray(metadata.famousPlaces)) {
    mappedFamousSpots = metadata.famousPlaces.map(spot => {
      if (typeof spot === 'string') {
        return {
          name: spot,
          description: `Địa điểm tham quan nổi tiếng.`,
          image: `https://placehold.co/600x400?text=${encodeURIComponent(spot)}`
        };
      }
      return {
        ...spot,
        image: spot.image || `https://placehold.co/600x400?text=${encodeURIComponent(spot.name)}`
      };
    });
  }

  return {
    name: props.name || `Thành phố ${metadata.key}`,
    country: 'Việt Nam',
    city: props.city || props.state || `Thành phố ${metadata.key}`,
    location: { type: 'Point', coordinates: [props.lon, props.lat] },
    category: 'city',

    specialties: metadata.specialties || "Đặc sản đang cập nhật",
    bestTimeToVisit: [metadata.bestTime || "Quanh năm"],
    description: metadata.description,
    famousSpots: mappedFamousSpots,

    recommendedDuration: 3,
    climate: 'tropical',
    images: [`https://images.unsplash.com/photo-1504214208698-ea1916a2195a?w=800&auto=format&fit=crop`],
    rating: { average: (Math.random() * 1.0 + 4.0).toFixed(1), count: Math.floor(Math.random() * 200) + 100 },
    budgetRange: { min: 500000, max: 3000000 },
    isActive: true,
    safety: { level: 'safe', notes: [] }
  };
};

// --- GỌI API ---
const fetchGeoapify = async (textQuery) => {
  const apiKey = process.env.GEOAPIFY_API_KEY;
  const encodedText = encodeURIComponent(textQuery);
  const url = `https://api.geoapify.com/v2/places?categories=administrative&text=${encodedText}&filter=countrycode:vn&limit=1&apiKey=${apiKey}`;

  try {
    const response = await axios.get(url);
    return response.data.features || [];
  } catch (e) {
    return [];
  }
};

// --- MAIN SERVICE ---
const searchAndCacheDestinations = async ({ query, category, budget }) => {
  if (!query) {
    const count = await Destination.countDocuments({ isActive: true });
    const sample = await Destination.findOne({ isActive: true });

    // Check xem data cũ đã có famousSpots dạng object chưa và có image chưa
    if (count >= 20 && sample && sample.famousSpots && sample.famousSpots.length > 0 && sample.famousSpots[0].image) {
      const featuredCache = await Destination.aggregate([{ $sample: { size: 20 } }]);
      console.log('✅ Serving featured from DB cache.');
      return featuredCache;
    }
  }

  let destinations = [];

  if (!query) {
    console.log('🌟 Generating Featured List (Full Vietnam Locations)...');
    const allKeys = Object.keys(LOCATION_METADATA);

    const promises = allKeys.map(async (key) => {
      const results = await fetchGeoapify(key);
      let dest = null;
      if (results.length > 0) dest = transformGeoapifyFeature(results[0]);
      if (!dest) dest = createFallbackDestination(key);
      return dest;
    });

    const results = await Promise.all(promises);
    destinations = results.filter(Boolean);

  } else {
    // Search thường
    const apiKey = process.env.GEOAPIFY_API_KEY;
    const url = `https://api.geoapify.com/v2/places?text=${encodeURIComponent(query)}&filter=rect:102.14,8.56,109.46,23.39&limit=20&apiKey=${apiKey}`;
    try {
      const res = await axios.get(url);
      destinations = (res.data.features || []).map(f => {
        const props = f.properties;
        return {
          name: props.name || props.formatted,
          city: props.city || props.state || 'Unknown',
          country: 'Việt Nam',
          location: { type: 'Point', coordinates: [props.lon, props.lat] },
          description: props.formatted || 'Mô tả đang cập nhật',
          specialties: 'Đang cập nhật',
          bestTimeToVisit: ['Quanh năm'],
          famousSpots: [],
          recommendedDuration: 3,
          category: 'city',
          budgetRange: { min: 500000, max: 2000000 },
          images: [`https://images.unsplash.com/photo-1504214208698-ea1916a2195a?w=800&auto=format&fit=crop`],
          isActive: true,
          safety: { level: 'safe', notes: [] }
        };
      });
    } catch (e) { console.error(e); }
  }

  if (destinations.length > 0) {
    try {
      const bulkOps = destinations.map(dest => ({
        updateOne: {
          filter: { name: dest.name },
          update: { $set: dest },
          upsert: true
        }
      }));
      await Destination.bulkWrite(bulkOps);
      console.log(`💾 Synced ${destinations.length} items to DB.`);
    } catch (e) {
      console.error("DB Save Error:", e.message);
    }
  }

  return destinations;
};

module.exports = { searchAndCacheDestinations };
