const axios = require('axios');
const mongoose = require('mongoose');
const Destination = require('../models/Destination');
const geminiService = require('./gemini');

const SEED_CITIES = [
  'Ha Noi', 'Da Nang', 'Ho Chi Minh', 'Da Lat', 'Phu Quoc', 'Sapa', 'Nha Trang', 'Hoi An', 'Hue', 'Ninh Binh',
  'Vung Tau', 'Ha Long', 'Moc Chau', 'Ha Giang', 'Can Tho', 'Tay Ninh', 'Con Dao', 'Phu Yen', 'Quang Binh', 'Mui Ne',
  'Ca Mau', 'Buon Ma Thuot', 'Chau Doc', 'Dao Ly Son', 'Binh Ba', 'Tam Dao', 'Mai Chau', 'Cat Ba', 'Ba Be', 'Ban Gioc',
  'Dong Van', 'Phong Nha', 'Lang Co', 'Quy Nhon', 'Tuy Hoa', 'Cam Ranh', 'Phan Rang', 'Bao Loc', 'Mang Den', 'Pleiku',
  'Kon Tum', 'Dak Nong', 'Tram Chim', 'Sa Dec', 'Vinh Long', 'Tra Vinh', 'Soc Trang', 'Bac Lieu', 'Rach Gia', 'Ha Tien'
];

const FEATURED_PAGE_SIZE = 10;
const FEATURED_SORT = { updatedAt: -1, _id: 1 };

let isSeeding = false;
let geminiCooldownUntil = 0;

const normalizeDestinationName = (value) => {
  if (typeof Destination.normalizeName === 'function') {
    return Destination.normalizeName(value);
  }

  if (!value) return '';

  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(thanh pho|tp|city)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
};

const buildCursorToken = (doc) => Buffer.from(JSON.stringify({
  updatedAt: new Date(doc.updatedAt).toISOString(),
  id: String(doc._id)
})).toString('base64');

const parseCursorToken = (cursor) => {
  if (!cursor) return null;

  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64').toString('utf8'));
    if (!parsed.updatedAt || !parsed.id) {
      return null;
    }

    const updatedAt = new Date(parsed.updatedAt);
    if (Number.isNaN(updatedAt.getTime())) {
      return null;
    }

    return {
      updatedAt,
      id: new mongoose.Types.ObjectId(parsed.id)
    };
  } catch (error) {
    console.warn('Invalid featured cursor received:', error.message);
    return null;
  }
};

const buildFeaturedQuery = (cursorData) => {
  const query = { isActive: true };

  if (!cursorData) {
    return query;
  }

  return {
    ...query,
    $or: [
      { updatedAt: { $lt: cursorData.updatedAt } },
      { updatedAt: cursorData.updatedAt, _id: { $gt: cursorData.id } }
    ]
  };
};

const logFeaturedBatch = ({ page, cursor, count, resultCount, hasMore, durationMs, seededInBackground }) => {
  console.log('[featured] served batch', {
    activeCount: count,
    page,
    cursor: cursor || null,
    resultCount,
    hasMore,
    durationMs,
    seededInBackground
  });
};

const fetchImages = async (query, count = 1) => {
  try {
    const accessKey = process.env.PEXELS_API_KEY;
    if (!accessKey) throw new Error('Missing Pexels Key');

    const searchQuery = query.includes('Vietnam') ? query : `${query} Vietnam`;
    const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(searchQuery)}&per_page=${count}&orientation=landscape`;

    const res = await axios.get(url, {
      headers: { Authorization: accessKey.trim() },
      timeout: 10000
    });

    if (res.data && res.data.photos && res.data.photos.length > 0) {
      return res.data.photos.map((img) => img.src.large || img.src.original);
    }
  } catch (error) {
    console.error(`Image fetch failed for ${query}:`, error.message);
  }

  return [`https://placehold.co/800x600/png?text=${encodeURIComponent(query)}`];
};

const createDestinationDynamic = async (locationName) => {
  console.log(`Creating dynamic destination for: ${locationName}`);

  const geoKey = process.env.GEOAPIFY_API_KEY;
  let lat = 21.0;
  let lon = 105.8;
  let city = locationName;
  let country = 'Viet Nam';

  try {
    const geoUrl = `https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(locationName)}&limit=1&format=json&apiKey=${geoKey}`;
    const geoRes = await axios.get(geoUrl, { timeout: 8000 });
    if (geoRes.data && geoRes.data.results && geoRes.data.results.length > 0) {
      const place = geoRes.data.results[0];
      lat = place.lat;
      lon = place.lon;
      city = place.city || place.state || locationName;
      country = place.country || 'Viet Nam';
    }
  } catch (error) {
    console.error(`Geoapify lookup failed for ${locationName}:`, error.message);
  }

  let metadata;

  // Static fallback data cho các thành phố phổ biến (không cần gọi Gemini)
  const staticData = {
    'ha noi': {
      description: 'Thủ đô nghìn năm văn hiến của Việt Nam, nơi lưu giữ hồn thiêng sông núi.',
      specialties: 'Phở bò Hà Nội, Bún chả, Cốm làng Vòng, Cà phê trứng',
      bestTimeToVisit: ['Mùa thu (tháng 9-11)', 'Mùa xuân (tháng 3-4)'],
      budgetRange: { min: 1500000, max: 5000000 },
      famousSpots: [
        { name: 'Hồ Hoàn Kiếm', description: 'Viên ngọc xanh giữa lòng thủ đô' },
        { name: 'Lăng Chủ tịch Hồ Chí Minh', description: 'Nơi an nghỉ của Bác Hồ' },
        { name: 'Phố cổ Hà Nội', description: 'Khu phố 36 phường cổ' },
        { name: 'Văn Miếu - Quốc Tử Giám', description: 'Trường đại học đầu tiên của Việt Nam' },
        { name: 'Chùa One', description: 'Chùa cổ nổi tiếng Hà Nội' }
      ]
    },
    'da nang': {
      description: 'Thành phố biển xinh đẹp miền Trung Việt Nam.',
      specialties: 'Mì Quảng, Bún chả cá, Bánh tráng cuốn',
      bestTimeToVisit: ['Tháng 3-5', 'Tháng 9-12'],
      budgetRange: { min: 1000000, max: 4000000 },
      famousSpots: [
        { name: 'Bà Nà Hills', description: 'Khu du lịch phong cách Châu Âu' },
        { name: 'Cầu Rồng', description: 'Biểu tượng của Đà Nẵng' },
        { name: 'Biển Mỹ Kê', description: 'Bãi biển đẹp' },
        { name: 'Ngũ Hành Sơn', description: 'Núi ngũ hành' },
        { name: 'Bảo tàng Đà Nẵng', description: 'Bảo tàng thành phố' }
      ]
    },
    'ho chi minh': {
      description: 'Thành phố sôi động nhất Việt Nam.',
      specialties: 'Bánh mì, Hủ tiếu, Cà phê Sài Gòn',
      bestTimeToVisit: ['Quanh năm'],
      budgetRange: { min: 1500000, max: 6000000 },
      famousSpots: [
        { name: 'Dinh Độc Lập', description: 'Biểu tượng lịch sử' },
        { name: 'Chợ Bến Thành', description: 'Chợ nổi tiếng' },
        { name: 'Phố đi bộ Nguyễn Huệ', description: 'Phố sôi động' },
        { name: 'Nhà thờ Đức Bà', description: 'Nhà thờ cổ' },
        { name: 'Bảo tàng Chứng Tích', description: 'Bảo tàng lịch sử' }
      ]
    },
    'da lat': {
      description: 'Thành phố sương mù miền Tây Nguyên.',
      specialties: 'Bánh mì xíu mại, Cà phê Đà Lạt, Nước ép dâu tây',
      bestTimeToVisit: ['Tháng 10-12', 'Tháng 1-3'],
      budgetRange: { min: 1000000, max: 3000000 },
      famousSpots: [
        { name: 'Hồ Xuân Hương', description: 'Hồ lung linh' },
        { name: 'Quảng trường Lâm Viên', description: 'Quảng trường trung tâm' },
        { name: 'Chùa Ve Chai', description: 'Chùa cổ' },
        { name: 'Thác Pongour', description: 'Thác nước đẹp' },
        { name: 'Hồ Tuyền Lâm', description: 'Hồ gần Đà Lạt' }
      ]
    },
    'nha trang': {
      description: 'Thủ phủ du lịch biển của Việt Nam.',
      specialties: 'Hải sản, Bánh canh chả cá, Yến sào',
      bestTimeToVisit: ['Tháng 5-10'],
      budgetRange: { min: 1500000, max: 5000000 },
      famousSpots: [
        { name: 'VinWonders', description: 'Công viên giải trí' },
        { name: 'Tháp Bà Ponagar', description: 'Tháp Chăm cổ' },
        { name: 'Bãi dương', description: 'Bãi biển đẹp' },
        { name: 'Hòn Đảo', description: 'Đảo gần bờ' },
        { name: 'Suối Hoa Lan', description: 'Suối thiên nhiên' }
      ]
    },
    'hoi an': {
      description: 'Phố cổ UNESCO với kiến trúc phương Đông.',
      specialties: 'Cao lầu, Bánh bao bánh vac, Mì Quảng',
      bestTimeToVisit: ['Tháng 2-4', 'Tháng 9-11'],
      budgetRange: { min: 1000000, max: 3000000 },
      famousSpots: [
        { name: 'Chùa Cầu', description: 'Cầu Nhật Bản' },
        { name: 'Phố đèn lồng', description: 'Phố cổ về đêm' },
        { name: 'Chùa Quảng Đức', description: 'Chùa cổ' },
        { name: 'Bảo tàng văn hóa', description: 'Bảo tàng lịch sử' },
        { name: 'Cảng cổ Hội An', description: 'Cảng giao thương xưa' }
      ]
    },
    'hue': {
      description: 'Cố đô với lịch sử và văn hóa phong phú.',
      specialties: 'Bún bò Huế, Cơm hến, Bánh khoái',
      bestTimeToVisit: ['Tháng 3-5', 'Tháng 10-12'],
      budgetRange: { min: 1000000, max: 3500000 },
      famousSpots: [
        { name: 'Đại Nội', description: 'Cấm thành triều Nguyễn' },
        { name: 'Lăng Khải Định', description: 'Lăng hoàng triều' },
        { name: 'Chùa Thiên Mụ', description: 'Chùa cổ nổi tiếng' },
        { name: 'Sông Hương', description: 'Sông thơ mộng' },
        { name: 'Chợ Đông Ba', description: 'Chợ truyền thống' }
      ]
    },
    'sapa': {
      description: 'Thị trấn núi với cảnh đẹp Tây Bắc.',
      specialties: 'Thịt khẩu cấp, Rượu táo mèo, Thảo mộc',
      bestTimeToVisit: ['Tháng 9-11', 'Tháng 3-5'],
      budgetRange: { min: 800000, max: 2500000 },
      famousSpots: [
        { name: 'Đỉnh Fansipan', description: 'Núi cao nhất Việt Nam' },
        { name: 'Bản Cát Cát', description: 'Bản làng dân tộc' },
        { name: 'Nhà thờ Đá', description: 'Nhà thờ Pháp thời thuộc địa' },
        { name: 'Núi Hàm Rồng', description: 'Núi gần Sapa' },
        { name: 'Thác Bạc', description: 'Thác nước' }
      ]
    },
    'ninh binh': {
      description: 'Vùng đất di sản với động Tràng An.',
      specialties: 'Dê nướng, Gạch nung, Rượu Ninh Bình',
      bestTimeToVisit: ['Tháng 3-5', 'Tháng 10-12'],
      budgetRange: { min: 800000, max: 2000000 },
      famousSpots: [
        { name: 'Tràng An', description: 'Di sản thiên nhiên' },
        { name: 'Tam Cốc', description: 'Tam Cốc Bảo Nhị' },
        { name: 'Hang Múa', description: 'Hang động vôi' },
        { name: 'Chùa Bái Đính', description: 'Chùa cổ' },
        { name: 'Cố đô Hoa Lư', description: 'Cố đô xưa' }
      ]
    },
    'phu quoc': {
      description: 'Đảo ngọc với biển xanh bãi tắm đẹp.',
      specialties: 'Ngọc trai, Hải sản, Nước mắm',
      bestTimeToVisit: ['Tháng 10-3'],
      budgetRange: { min: 1500000, max: 5000000 },
      famousSpots: [
        { name: 'Grand World', description: 'Khu du lịch' },
        { name: 'Bãi Sao', description: 'Bãi biển đẹp' },
        { name: 'Suối Tranh', description: 'Suối nước' },
        { name: 'Dinh Cậu', description: 'Đền thờ' },
        { name: 'Hòn Gầm', description: 'Đảo nhỏ' }
      ]
    }
  };

  // Kiểm tra static data trước (hỗ trợ nhiều biến thể tên)
  const normalizedKey = locationName.toLowerCase()
    .replace(/thành phố /gi, '')
    .replace(/[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộùúủũụưừứửữựỳýỷỹỵ]/g, c => 'ăàảãạâèéẻẽẹêìíỉĩịòóỏõọôùúủũụưỳýỷỹỵ'[c.charCodeAt(0) - 97] || c)
    .trim();

  // Map các biến thể tên city
  const cityAliases = {
    'ha noi': 'ha noi', 'hà nội': 'ha noi', 'ha no': 'ha noi', 'hà no': 'ha noi', 'hà nôi': 'ha noi',
    'da nang': 'da nang', 'đà nẵng': 'da nang', 'da na': 'da nang', 'đà na': 'da nang',
    'ho chi minh': 'ho chi minh', 'hồ chí minh': 'ho chi minh', 'sai gon': 'ho chi minh', 'sài gòn': 'ho chi minh',
    'da lat': 'da lat', 'đà lạt': 'da lat', 'da la': 'da lat',
    'nha trang': 'nha trang', 'nha trang': 'nha trang',
    'hoi an': 'hoi an', 'hội an': 'hoi an', 'ho i an': 'hoi an',
    'hue': 'hue', 'huế': 'hue', 'hue': 'hue',
    'sapa': 'sapa', 'sa pa': 'sapa', 'sa-pa': 'sapa',
    'ninh binh': 'ninh binh', 'ninh binh': 'ninh binh',
    'phu quoc': 'phu quoc', 'phú quốc': 'phu quoc', 'phu quo': 'phu quoc',
    'ha long': 'ha long', 'hạ long': 'ha long', 'ha lo': 'ha long',
    'quang binh': 'quang binh', 'quảng bình': 'quang binh',
    'can tho': 'can tho', 'cần thơ': 'can tho',
    'moc chau': 'moc chau', 'mộc châu': 'moc chau', 'mo c chau': 'moc chau',
    'vung tau': 'vung tau', 'vũng tàu': 'vung tau',
    'tay ninh': 'tay ninh', 'tây ninh': 'tay ninh',
    'quy nhon': 'quy nhon', 'quy nhơn': 'quy nhon'
  };

  const lookupKey = cityAliases[normalizedKey];
  if (lookupKey && staticData[lookupKey]) {
    metadata = staticData[lookupKey];
  } else if (Date.now() < geminiCooldownUntil) {
    metadata = {
      description: `Kham pha ve dep cua ${locationName}, mot diem den hap dan tai Viet Nam.`,
      specialties: 'Cac mon an dac san dia phuong',
      bestTimeToVisit: ['Quanh nam'],
      budgetRange: { min: 1000000, max: 5000000 },
      famousSpots: []
    };
  } else {
    try {
      metadata = await Promise.race([
        geminiService.generateDestinationMetadata(locationName, country),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Gemini timeout 15s')), 15000))
      ]);
    } catch (error) {
      console.error(`Gemini failed for ${locationName}:`, error.message);
      if (error.message && (
        error.message.includes('429') ||
        error.message.includes('quota') ||
        error.message.includes('RESOURCE_EXHAUSTED') ||
        error.message.includes('503') ||
        error.message.includes('UNAVAILABLE') ||
        error.message.includes('high demand')
      )) {
        geminiCooldownUntil = Date.now() + 2 * 60 * 1000;
        console.log(`Gemini overloaded, cooldown for 2 minutes`);
      }

      metadata = {
        description: `Kham pha ve dep cua ${locationName}.`,
        specialties: 'Cac mon an dac san dia phuong',
        bestTimeToVisit: ['Quanh nam'],
        budgetRange: { min: 1000000, max: 5000000 },
        famousSpots: [
          { name: `Trung tam ${locationName}`, description: 'Đang cap nhat' },
          { name: `Bai bien ${locationName}`, description: 'Diem tham quan' },
          { name: `Thien duong am thuc`, description: 'An uong dia phuong' }
        ]
      };
    }
  }

  const cityImages = await fetchImages(`${locationName} city`, 2);
  const mappedFamousSpots = [];

  if (Array.isArray(metadata.famousSpots) && metadata.famousSpots.length > 0) {
    // Tăng từ 3 lên 5 spots để phong phú hơn
    const limitedSpots = metadata.famousSpots.slice(0, 5);
    const resolvedSpots = await Promise.all(limitedSpots.map(async (spot) => {
      const spotImages = await fetchImages(`${spot.name} ${locationName}`, 1);
      return {
        name: spot.name,
        description: spot.description,
        image: spotImages[0]
      };
    }));
    mappedFamousSpots.push(...resolvedSpots);
  }

  return {
    name: locationName,
    normalizedName: normalizeDestinationName(locationName),
    country,
    city,
    location: {
      type: 'Point',
      coordinates: [lon, lat]
    },
    category: 'city',
    specialties: metadata.specialties || 'Dang cap nhat',
    bestTimeToVisit: metadata.bestTimeToVisit || ['Quanh nam'],
    description: metadata.description || `Diem den tuyet voi tai ${country}`,
    famousSpots: mappedFamousSpots,
    budgetRange: metadata.budgetRange || { min: 1000000, max: 5000000 },
    recommendedDuration: 3,
    climate: 'tropical',
    images: cityImages,
    rating: {
      average: Number((Math.random() * 1.0 + 4.0).toFixed(1)),
      count: Math.floor(Math.random() * 200) + 100
    },
    isActive: true,
    safety: { level: 'safe', notes: ['An ninh kha tot'] }
  };
};

const convertSpotToDestination = (spot, parentCity) => ({
  _id: spot._id,
  name: spot.name,
  city: parentCity.name,
  country: parentCity.country,
  description: spot.description,
  images: spot.image ? [spot.image] : parentCity.images,
  location: parentCity.location,
  category: 'attraction',
  rating: { average: 4.5, count: 50 },
  price: 0,
  isActive: true
});

const dedupeDestinationsForUpsert = (destinations) => {
  const uniqueMap = new Map();

  destinations.forEach((destination) => {
    const normalizedName = normalizeDestinationName(destination.name);
    if (!normalizedName) {
      return;
    }

    uniqueMap.set(normalizedName, {
      ...destination,
      normalizedName
    });
  });

  return Array.from(uniqueMap.values());
};

const seedMissingDestinations = async () => {
  if (isSeeding) {
    return false;
  }

  isSeeding = true;

  try {
    const existingDestinations = await Destination.find({}, 'name normalizedName').lean();
    const existingNames = new Set(
      existingDestinations.map((destination) => destination.normalizedName || normalizeDestinationName(destination.name))
    );

    const missingCities = SEED_CITIES.filter((city) => !existingNames.has(normalizeDestinationName(city)));
    if (missingCities.length === 0) {
      return false;
    }

    const citiesToSeed = missingCities.sort(() => 0.5 - Math.random()).slice(0, 10);
    console.log('[featured] background seeding cities:', citiesToSeed);

    const destinations = [];
    for (const city of citiesToSeed) {
      try {
        const destination = await createDestinationDynamic(city);
        if (destination) {
          destinations.push(destination);
        }
      } catch (error) {
        console.error(`Failed to seed city ${city}:`, error.message);
      }
    }

    const dedupedDestinations = dedupeDestinationsForUpsert(destinations);
    if (dedupedDestinations.length === 0) {
      return false;
    }

    const bulkOps = dedupedDestinations.map((destination) => ({
      updateOne: {
        filter: {
          $or: [
            { normalizedName: destination.normalizedName },
            { name: destination.name }
          ]
        },
        update: { $set: destination },
        upsert: true
      }
    }));

    await Destination.bulkWrite(bulkOps);
    console.log(`[featured] seeded ${dedupedDestinations.length} destinations in background.`);
    return true;
  } catch (error) {
    console.error('[featured] background seeding failed:', error.message);
    return false;
  } finally {
    isSeeding = false;
  }
};

const triggerBackgroundSeeder = ({ activeCount }) => {
  if (activeCount >= SEED_CITIES.length || isSeeding) {
    return false;
  }

  setImmediate(() => {
    seedMissingDestinations().catch((error) => {
      console.error('[featured] deferred seeding error:', error.message);
    });
  });

  return true;
};

const getFeaturedDestinations = async ({ cursor, page, limit = FEATURED_PAGE_SIZE, refresh } = {}) => {
  const startedAt = Date.now();
  const safeLimit = Math.max(1, Math.min(Number(limit) || FEATURED_PAGE_SIZE, 20));
  const safePage = Math.max(1, Number(page) || 1);
  const cursorData = parseCursorToken(cursor);
  const count = await Destination.countDocuments({ isActive: true });

  // Khi DB trống hoàn toàn, seed NGAY LẬP TỨC thay vì async
  let seededInBackground = false;
  if (count === 0 && !isSeeding) {
    console.log('[featured] DB trống, seeding ngay...');
    seededInBackground = await seedMissingDestinations();
  } else if (count > 0 && count < SEED_CITIES.length && !isSeeding) {
    // Nếu còn city chưa seed, thêm tiếp
    seededInBackground = await seedMissingDestinations();
  } else {
    seededInBackground = triggerBackgroundSeeder({ activeCount: count });
  }

  const countAfterSeed = await Destination.countDocuments({ isActive: true });

  if (countAfterSeed === 0) {
    logFeaturedBatch({
      page: safePage,
      cursor,
      count: countAfterSeed,
      resultCount: 0,
      hasMore: false,
      durationMs: Date.now() - startedAt,
      seededInBackground
    });

    return {
      destinations: [],
      nextCursor: null,
      hasMore: false,
      source: 'cache'
    };
  }
  
  // Khi refresh=true HOẶC không có cursor/page (gọi mới), shuffle kết quả ngẫu nhiên
  const shouldShuffle = refresh || (!cursorData && safePage <= 1);
  if (shouldShuffle) {
    const allDocs = await Destination.find({ isActive: true }).lean();
    // Xáo trộn ngẫu nhiên
    const shuffled = allDocs.sort(() => Math.random() - 0.5);

    // Loại bỏ trùng lặp dựa trên _id VÀ spot name đầu tiên
    const seen = new Set();
    const uniqueDestinations = shuffled.filter(doc => {
      const docId = String(doc._id);
      if (seen.has(docId)) return false;
      seen.add(docId);

      // Loại bỏ nếu spot đầu tiên trùng với doc đã lấy
      const firstSpotName = doc.famousSpots && doc.famousSpots[0] ? doc.famousSpots[0].name : null;
      if (firstSpotName && seen.has('spot_' + firstSpotName)) return false;
      if (firstSpotName) seen.add('spot_' + firstSpotName);

      return true;
    });

    const destinations = uniqueDestinations.slice(0, safeLimit);
    const hasMore = uniqueDestinations.length > safeLimit;

    logFeaturedBatch({
      page: safePage,
      cursor,
      count,
      resultCount: destinations.length,
      hasMore,
      durationMs: Date.now() - startedAt,
      seededInBackground
    });

    return {
      destinations,
      nextCursor: null,
      hasMore,
      source: 'cache'
    };
  }

  const query = buildFeaturedQuery(cursorData);
  let databaseQuery = Destination.find(query)
    .sort(FEATURED_SORT)
    .limit(safeLimit + 1)
    .lean();

  if (!cursorData && safePage > 1) {
    databaseQuery = databaseQuery.skip((safePage - 1) * safeLimit);
  }

  let docs = await databaseQuery;

  // If the client keeps an old cursor/page while refreshing, avoid returning
  // an empty list by transparently serving the first batch again.
  if (docs.length === 0 && count > 0 && (cursorData || safePage > 1)) {
    docs = await Destination.find({ isActive: true })
      .sort(FEATURED_SORT)
      .limit(safeLimit + 1)
      .lean();
  }

  const hasMore = docs.length > safeLimit;
  const destinations = hasMore ? docs.slice(0, safeLimit) : docs;
  const nextCursor = hasMore && destinations.length > 0
    ? buildCursorToken(destinations[destinations.length - 1])
    : null;

  logFeaturedBatch({
    page: safePage,
    cursor,
    count,
    resultCount: destinations.length,
    hasMore,
    durationMs: Date.now() - startedAt,
    seededInBackground
  });

  return {
    destinations,
    nextCursor,
    hasMore,
    source: 'cache'
  };
};

const searchAndCacheDestinations = async ({ query, category, budget }) => {
  if (!query) {
    const featured = await getFeaturedDestinations({});
    return featured.destinations;
  }

  // Yêu cầu query tối thiểu 2 ký tự để tránh trả về quá nhiều kết quả
  const trimmedQuery = query.trim();
  if (trimmedQuery.length < 2) {
    console.log('Query too short, returning empty.');
    return [];
  }

  console.log(`Searching destinations for "${trimmedQuery}"`);
  const escapedQuery = trimmedQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Match từ đầu hoặc có space trước (VD: "Hanoi" match "Thành phố Hanoi", "Hà" match "Hà nôi")
  const startMatchRegex = new RegExp(`(^|\\s)${escapedQuery}`, 'i');
  const regex = new RegExp(escapedQuery, 'i');
  const dbQuery = {
    $or: [
      { name: { $regex: escapedQuery, $options: 'i' } },
      { city: { $regex: escapedQuery, $options: 'i' } },
      { 'famousSpots.name': { $regex: escapedQuery, $options: 'i' } }
    ],
    isActive: true
  };

  const parents = await Destination.find(dbQuery).limit(20).lean();
  const finalResults = [];

  if (parents.length > 0) {
    parents.forEach((parent) => {
      // Chỉ thêm nếu name hoặc city bắt đầu bằng query
      if (startMatchRegex.test(parent.name) || startMatchRegex.test(parent.city)) {
        finalResults.push(parent);
      }

      if (Array.isArray(parent.famousSpots) && parent.famousSpots.length > 0) {
        parent.famousSpots.forEach((spot) => {
          if (startMatchRegex.test(spot.name)) {
            finalResults.push(convertSpotToDestination(spot, parent));
          }
        });
      }
    });

    console.log(`Returned ${finalResults.length} cached search results.`);
    return finalResults;
  }

  // Chỉ generate destination mới khi query đủ dài (>= 3 ký tự) để tránh delay
  if (query.trim().length < 3) {
    console.log('Query too short, skipping dynamic generation.');
    return [];
  }

  console.log('Cache miss for destination search, generating dynamic destination...');

  // Thử generate destination mới với timeout ngắn (5s)
  try {
    const newDestination = await Promise.race([
      createDestinationDynamic(query),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout 5s')), 5000))
    ]);
    if (newDestination) {
      const normalizedName = newDestination.normalizedName || normalizeDestinationName(newDestination.name);
      await Destination.findOneAndUpdate(
        {
          $or: [
            { normalizedName },
            { name: newDestination.name }
          ]
        },
        { $set: { ...newDestination, normalizedName } },
        { upsert: true, new: true }
      );
      return [{ ...newDestination, normalizedName }];
    }
  } catch (error) {
    console.error('Dynamic destination generation failed or timed out:', error.message);
  }

  // Không fallback - chỉ trả về kết quả tìm được hoặc empty
  return [];
};

module.exports = {
  getFeaturedDestinations,
  searchAndCacheDestinations
};
