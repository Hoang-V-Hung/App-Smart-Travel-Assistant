// server/services/geoapifyService.js
const axios = require('axios');
const Destination = require('../models/Destination');
const { findLocationData, LOCATION_METADATA } = require('../constants/vietnamLocations');

// --- 1. HÀM PHỤ: TẠO DATA GIẢ (FALLBACK KHI API HẾT QUOTA) ---
const createFallbackDestination = (locationKey) => {
  const meta = LOCATION_METADATA[locationKey];
  if (!meta) return null;

  const formatName = locationKey.charAt(0).toUpperCase() + locationKey.slice(1);

  // Map famousPlaces từ Config sang Model
  let mappedFamousSpots = [];
  if (meta.famousPlaces && Array.isArray(meta.famousPlaces)) {
    mappedFamousSpots = meta.famousPlaces.map(spot => {
      // Nếu data cũ là string, convert sang object
      if (typeof spot === 'string') {
        return {
          name: spot,
          description: `Khám phá vẻ đẹp nổi tiếng của ${spot}`,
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
    famousSpots: mappedFamousSpots,
    recommendedDuration: 3,
    climate: 'tropical',
    images: [`https://images.unsplash.com/photo-1504214208698-ea1916a2195a?w=800&auto=format&fit=crop`],
    rating: { average: 4.8, count: 150 },
    budgetRange: { min: 500000, max: 3000000 },
    isActive: true,
    safety: { level: 'safe', notes: ['An ninh tốt'] }
  };
};

// --- 2. HÀM PHỤ: TRANSFORM DATA TỪ API GEOAPIFY ---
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

// --- 3. HÀM PHỤ: CONVERT SPOT CON THÀNH DESTINATION ITEM ---
// Mục đích: Để hiển thị "Hồ Gươm" giống hệt như một "Thành Phố" trên Frontend
const convertSpotToDestination = (spot, parentCity) => {
  return {
    _id: spot._id, // Giữ nguyên ID của spot
    name: spot.name,
    city: parentCity.name, // Hiển thị tên thành phố trực thuộc
    country: 'Việt Nam',
    description: spot.description || parentCity.description,

    // Xử lý ảnh: Frontend cần mảng images
    images: spot.image ? [spot.image] : parentCity.images,

    // Mượn location của cha (vì spot con thường không lưu tọa độ)
    location: parentCity.location,

    category: 'attraction', // Đánh dấu là địa điểm tham quan
    rating: { average: 4.5, count: 50 }, // Rating giả lập
    price: 0,
    isActive: true
  };
};

// --- 4. GỌI API ---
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

// --- 5. SERVICE CHÍNH (LOGIC TÌM KIẾM & CACHE) ---
const searchAndCacheDestinations = async ({ query, category, budget }) => {

  // A. LOGIC LẤY ĐỊA ĐIỂM NỔI BẬT (FEATURED) - KHÔNG CÓ QUERY
  if (!query) {
    const count = await Destination.countDocuments({ isActive: true });

    // Nếu DB đã có dữ liệu -> Lấy ngẫu nhiên từ DB (Nhanh, không tốn API)
    if (count > 0) {
      const featuredCache = await Destination.aggregate([{ $sample: { size: 10 } }]);
      console.log('✅ Serving featured from DB cache.');
      return featuredCache;
    }

    // Nếu DB rỗng -> Tạo data mới từ Geoapify hoặc Fallback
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
    const destinations = results.filter(Boolean);

    // Lưu vào DB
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
        console.log(`💾 Synced ${destinations.length} featured items to DB.`);
      } catch (e) { console.error("DB Save Error:", e.message); }
    }
    return destinations;
  }

  // B. LOGIC TÌM KIẾM (SEARCH) - XỬ LÝ CHA/CON
  else {
    console.log(`🔎 Searching for: "${query}"`);
    const regex = new RegExp(query, 'i'); // Tạo Regex case-insensitive

    // --- BƯỚC 1: Tìm tất cả các Parent có liên quan trong DB ---
    // Tìm Parent nếu: Tên Parent trùng, Tên City trùng, HOẶC có Spot con trùng tên
    let dbQuery = {
      $or: [
        { name: { $regex: query, $options: 'i' } },
        { city: { $regex: query, $options: 'i' } },
        { description: { $regex: query, $options: 'i' } },
        { "famousSpots.name": { $regex: query, $options: 'i' } }
      ],
      isActive: true
    };

    // Dùng .lean() để lấy Plain Javascript Object (dễ xử lý hơn Mongoose Document)
    const parents = await Destination.find(dbQuery).limit(20).lean();

    let finalResults = [];

    // --- BƯỚC 2: Xử lý Hậu kỳ (Post-processing) ---
    if (parents.length > 0) {
      parents.forEach(parent => {

        // CASE 1: Nếu Tên Cha khớp (VD: search "Hà Nội") -> Lấy cả cục Cha
        if (regex.test(parent.name) || regex.test(parent.city)) {
          finalResults.push(parent);
        }

        // CASE 2: Nếu Tên Con khớp (VD: search "Hồ Gươm") -> Tách Con ra riêng
        if (parent.famousSpots && parent.famousSpots.length > 0) {
          parent.famousSpots.forEach(spot => {
            if (regex.test(spot.name)) {
              // Convert spot thành object đầy đủ để Frontend hiển thị được
              const spotObject = convertSpotToDestination(spot, parent);

              // Kiểm tra để tránh duplicate (nếu cần thiết), ở đây mình cho phép hiện cả 2
              // VD: Search "Hồ" -> Ra cả "TP Hồ Chí Minh" và "Hồ Gươm"
              finalResults.push(spotObject);
            }
          });
        }
      });

      console.log(`✅ Returned ${finalResults.length} mixed results (Cities + Spots).`);
      return finalResults;
    }

    // --- BƯỚC 3: Nếu DB không có -> Gọi API Geoapify (Fallback) ---
    console.log('🌐 Not found in DB, calling Geoapify API...');

    const apiKey = process.env.GEOAPIFY_API_KEY;
    const url = `https://api.geoapify.com/v2/places?categories=administrative&text=${encodeURIComponent(query)}&filter=countrycode:vn&limit=5&apiKey=${apiKey}`;

    try {
      const res = await axios.get(url);
      const features = res.data.features || [];
      const destinations = features.map(f => transformGeoapifyFeature(f)).filter(Boolean);

      // Lưu kết quả mới tìm được vào DB
      if (destinations.length > 0) {
        const bulkOps = destinations.map(dest => ({
          updateOne: {
            filter: { name: dest.name },
            update: { $set: dest },
            upsert: true
          }
        }));
        await Destination.bulkWrite(bulkOps);
      }

      return destinations;

    } catch (e) {
      console.error("Geoapify Search Error:", e.message);
      return [];
    }
  }
};

module.exports = { searchAndCacheDestinations };
