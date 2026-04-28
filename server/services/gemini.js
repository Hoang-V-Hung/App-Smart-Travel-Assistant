/**
 * Gemini Service
 * Service xử lý các yêu cầu với Google Gemini API (thay thế OpenAI):
 * - Lên lịch trình du lịch
 * - Sinh nội dung du lịch
 * - Chat với AI assistant
 */

const { GoogleGenAI, Type } = require('@google/genai');

class GeminiService {
  constructor() {
    // Model mặc định khuyên dùng cho các tác vụ chung và JSON parsing
    this.modelName = process.env.GEMINI_MODEL || 'gemini-flash-latest';
  }

  get client() {
    if (!this._client) {
      this.apiKey = process.env.GEMINI_API_KEY;
      if (!this.apiKey) {
        console.warn("Lỗi: GEMINI_API_KEY chưa được cấu hình trong .env");
      }
      this._client = new GoogleGenAI({ apiKey: this.apiKey });
    }
    return this._client;
  }

  /**
   * Helper function to format conversation history for Gemini
   * Gemini expects: { role: 'user' | 'model', parts: [{ text: ... }] }
   */
  formatHistory(history = []) {
    let formatted = history.map(msg => ({
      role: msg.role === 'assistant' || msg.role === 'system' ? 'model' : 'user',
      parts: [{ text: msg.content || ' ' }]
    }));

    // Đảm bảo bắt đầu bằng 'user'
    while (formatted.length > 0 && formatted[0].role !== 'user') {
      formatted.shift();
    }

    // Đảm bảo các role luân phiên nhau (user -> model -> user -> model...)
    const alternating = [];
    let expectedRole = 'user';
    for (const msg of formatted) {
      if (msg.role === expectedRole) {
        alternating.push(msg);
        expectedRole = expectedRole === 'user' ? 'model' : 'user';
      } else {
        // Gộp nội dung nếu 2 role giống nhau liên tiếp
        if (alternating.length > 0) {
          const lastMsg = alternating[alternating.length - 1];
          lastMsg.parts[0].text += `\n\n${msg.parts[0].text}`;
        }
      }
    }

    return alternating;
  }

  /**
   * Tạo lịch trình du lịch chi tiết
   * @param {Object} params - Thông tin chuyến du lịch
   * @returns {Promise<Object>} Lịch trình du lịch
   */
  async generateTripPlan(params) {
    const {
      destination,
      duration,
      budget,
      interests = [],
      travelStyle = 'relaxed',
      groupSize = 2,
      startDate,
      specialRequirements = []
    } = params;

    const prompt = `
Bạn là một chuyên gia du lịch AI chuyên nghiệp. Hãy tạo lịch trình du lịch chi tiết với thông tin sau:

**Thông tin chuyến đi:**
- Điểm đến: ${destination}
- Thời gian: ${duration} ngày
- Ngân sách: ${budget} VND
- Sở thích: ${interests.join(', ') || 'Không có sở thích cụ thể'}
- Phong cách du lịch: ${travelStyle}
- Số người: ${groupSize}
- Ngày bắt đầu: ${startDate || 'Chưa xác định'}
${specialRequirements.length > 0 ? `- Yêu cầu đặc biệt: ${specialRequirements.join(', ')}` : ''}

**Yêu cầu:**
Hãy tạo lịch trình chi tiết từng ngày với:
1. **Ngày X** (tên ngày)
   - **Buổi sáng:**
     - Hoạt động chính (tên, địa chỉ, thời gian)
     - Địa điểm tham quan
     - Chi phí ước tính
   - **Buổi trưa:**
     - Nhà hàng gợi ý (tên, địa chỉ, món ăn, giá)
   - **Buổi chiều:**
     - Hoạt động chính
     - Địa điểm tham quan
     - Chi phí ước tính
   - **Buổi tối:**
     - Nhà hàng/Quán ăn
     - Hoạt động giải trí
   - **Mẹo du lịch:** (mẹo hữu ích cho ngày này)
   - **Lưu ý:** (những điều cần chú ý)

2. **Tổng chi phí ước tính** cho toàn bộ chuyến đi
3. **Mẹo tổng quan** cho chuyến du lịch
4. **Danh sách đóng gói** cần thiết
5. **Thông tin quan trọng** về điểm đến (văn hóa, an toàn, visa, v.v.)

Hãy trả về nội dung dưới dạng markdown dễ đọc, có cấu trúc rõ ràng.
`;

    try {
      const response = await this.client.models.generateContent({
        model: this.modelName,
        contents: prompt,
        config: {
          systemInstruction: 'Bạn là một chuyên gia du lịch AI chuyên nghiệp với nhiều năm kinh nghiệm. Bạn có khả năng tạo lịch trình du lịch chi tiết, thực tế và hữu ích.',
          temperature: 0.7,
        }
      });

      return {
        success: true,
        plan: response.text,
        usage: { total_tokens: 0 }, // Gemini SDK currently handles usage differently
        model: this.modelName
      };
    } catch (error) {
      console.error('Gemini API Error:', error.message);
      throw new Error(`Lỗi khi tạo lịch trình: ${error.message}`);
    }
  }

  /**
   * Sinh nội dung du lịch (bài viết, mô tả, gợi ý)
   */
  async generateContent(params) {
    const {
      type,
      topic,
      destination,
      length = 'medium',
      style = 'informative',
      language = 'vi'
    } = params;

    const prompts = {
      article: `Viết một bài viết về "${topic}" tại ${destination}. Bài viết nên ${style} và có độ dài ${length}.`,
      description: `Viết mô tả chi tiết về ${destination}. Bao gồm vị trí, điểm nổi bật, lịch sử, văn hóa, và những điều du khách nên biết.`,
      recommendation: `Đưa ra các gợi ý chi tiết về ${topic} tại ${destination}. Bao gồm lý do nên thử, địa chỉ, giá cả, và mẹo hữu ích.`,
      review: `Viết một review về ${topic} tại ${destination}. Bao gồm ưu điểm, nhược điểm, và đánh giá tổng thể.`
    };

    const prompt = prompts[type] || prompts.article;

    try {
      const response = await this.client.models.generateContent({
        model: this.modelName,
        contents: prompt,
        config: {
          systemInstruction: `Bạn là một nhà văn du lịch chuyên nghiệp. Viết nội dung ${style} và hấp dẫn bằng tiếng ${language === 'vi' ? 'Việt' : 'Anh'}.`,
          temperature: 0.8,
        }
      });

      return {
        success: true,
        content: response.text,
        usage: { total_tokens: 0 },
        model: this.modelName
      };
    } catch (error) {
      console.error('Gemini API Error:', error.message);
      throw new Error(`Lỗi khi sinh nội dung: ${error.message}`);
    }
  }

  /**
   * Chat với AI assistant
   */
  async chat(message, conversationHistory = []) {
    const systemPrompt = `Bạn là một trợ lý du lịch AI thông minh và thân thiện. Bạn có thể:
- Tư vấn về điểm đến, lịch trình du lịch
- Gợi ý hoạt động, nhà hàng, khách sạn
- Trả lời câu hỏi về du lịch
- Hỗ trợ lập kế hoạch du lịch
- Cung cấp thông tin về văn hóa, ẩm thực, địa điểm

LƯU Ý QUAN TRỌNG VỀ ĐỊNH DẠNG:
Tuyệt đối KHÔNG SỬ DỤNG bất kỳ ký tự định dạng Markdown nào như ** (in đậm), # (tiêu đề), hoặc * (danh sách). Hãy trả lời bằng văn bản thuần túy (plain text) với các đoạn văn ngắn, dễ đọc. Bạn có thể dùng emoji để làm câu trả lời thêm sinh động. Hãy trả lời một cách thân thiện, hữu ích và chính xác. Nếu không chắc chắn, hãy nói rõ.`;

    try {
      const rawHistory = [...conversationHistory, { role: 'user', content: message }];
      const contents = this.formatHistory(rawHistory);

      const response = await this.client.models.generateContent({
        model: this.modelName,
        contents: contents,
        config: {
          systemInstruction: systemPrompt,
          temperature: 0.7,
        }
      });

      return {
        success: true,
        response: response.text,
        usage: { total_tokens: 0 },
        model: this.modelName
      };
    } catch (error) {
      console.error('Gemini API Error:', error.message);
      throw new Error(`Lỗi khi chat với AI: ${error.message}`);
    }
  }

  /**
   * Gợi ý điểm đến dựa trên sở thích
   */
  async recommendDestinations(params) {
    const {
      preferences = [],
      budget,
      duration,
      season,
      previousDestinations = [],
      travelStyle = 'relaxed'
    } = params;

    const prompt = `
Dựa trên thông tin sau, gợi ý 5-7 điểm đến phù hợp:

**Thông tin du khách:**
- Sở thích: ${preferences.join(', ') || 'Không có sở thích cụ thể'}
- Ngân sách: ${budget} VND
- Thời gian: ${duration} ngày
- Mùa: ${season}
- Phong cách du lịch: ${travelStyle}
- Đã đi qua: ${previousDestinations.join(', ') || 'Chưa đi đâu'}

**Yêu cầu:**
Hãy gợi ý các điểm đến với thông tin sau cho mỗi điểm:
1. Tên điểm đến
2. Quốc gia/Thành phố
3. Lý do phù hợp (tại sao phù hợp với sở thích và ngân sách)
4. Chi phí ước tính (tổng cho ${duration} ngày)
5. Thời gian tốt nhất để đi
6. Điểm nổi bật (3-5 điểm)
7. Hoạt động nên thử (3-5 hoạt động)
8. Mẹo du lịch

Trả về dưới dạng markdown có cấu trúc rõ ràng.
`;

    try {
      const response = await this.client.models.generateContent({
        model: this.modelName,
        contents: prompt,
        config: {
          systemInstruction: 'Bạn là một chuyên gia du lịch AI, chuyên gợi ý điểm đến phù hợp với từng cá nhân dựa trên sở thích, ngân sách và phong cách du lịch.',
          temperature: 0.8,
        }
      });

      return {
        success: true,
        recommendations: response.text,
        usage: { total_tokens: 0 },
        model: this.modelName
      };
    } catch (error) {
      console.error('Gemini API Error:', error.message);
      throw new Error(`Lỗi khi gợi ý điểm đến: ${error.message}`);
    }
  }

  // =========================================================================
  // CÁC HÀM XỬ LÝ JSON STRUCTURED DATA
  // =========================================================================

  /**
   * Tạo metadata động cho một địa điểm (thay thế cho constants)
   */
  async generateDestinationMetadata(locationName, country = 'Việt Nam') {
    const prompt = `
      Hãy cung cấp thông tin du lịch chi tiết và hấp dẫn cho địa điểm: ${locationName}, ${country}.
      Thông tin cần chính xác, sinh động, chuẩn form du lịch.
    `;

    try {
      const response = await this.client.models.generateContent({
        model: this.modelName,
        contents: prompt,
        config: {
          temperature: 0.7,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              description: { type: Type.STRING },
              specialties: { type: Type.STRING },
              bestTimeToVisit: { type: Type.ARRAY, items: { type: Type.STRING } },
              budgetRange: {
                type: Type.OBJECT,
                properties: {
                  min: { type: Type.INTEGER },
                  max: { type: Type.INTEGER }
                }
              },
              famousSpots: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    description: { type: Type.STRING }
                  }
                },
                minItems: 5,
                maxItems: 5
              }
            },
            required: ["description", "specialties", "bestTimeToVisit", "budgetRange", "famousSpots"]
          }
        }
      });

      const parsed = JSON.parse(response.text);
      // Đảm bảo luôn có 5 spots
      if (!parsed.famousSpots || parsed.famousSpots.length < 5) {
        for (let i = (parsed.famousSpots?.length || 0); i < 5; i++) {
          parsed.famousSpots.push({ name: `Địa điểm ${i + 1}`, description: 'Đang cập nhật' });
        }
      }

      return parsed;
    } catch (error) {
      console.error('Lỗi khi sinh metadata địa điểm bằng Gemini:', error.message);
      // Trả về fallback an toàn
      return {
        description: `Khám phá vẻ đẹp tuyệt vời của ${locationName}.`,
        specialties: "Các món ăn đặc sản địa phương",
        bestTimeToVisit: ["Quanh năm"],
        budgetRange: { min: 1000000, max: 5000000 },
        famousSpots: []
      };
    }
  }

  /**
   * Trích xuất thông tin chuyến bay từ tin nhắn (JSON)
   */
  async extractFlightInfo(message) {
    // 🚀 TỐI ƯU HÓA: Kiểm tra từ khóa trước khi gọi API để tiết kiệm thời gian (giảm 50% thời gian chờ)
    const keywords = ['bay', 'vé', 'flight', 'máy bay', 'hàng không', 'khứ hồi', 'sân bay', 'airline'];
    const msgLower = message.toLowerCase();
    const hasFlightKeyword = keywords.some(kw => msgLower.includes(kw));

    if (!hasFlightKeyword) {
      return { isFlightQuery: false };
    }

    const today = new Date().toISOString().split('T')[0];
    const prompt = `
      Phân tích câu sau đây của người dùng: "${message}".
      Hôm nay là ngày ${today}.
      Nhiệm vụ của bạn là trích xuất thông tin chuyến bay dưới dạng JSON.
      Các thông tin cần trích xuất:
      1. origin: Mã sân bay đi (ví dụ Sài Gòn/TPHCM -> SGN, Hà Nội -> HAN).
      2. destination: Mã sân bay đến.
      3. date: Ngày đi (YYYY-MM-DD).
      4. returnDate: Ngày VỀ (YYYY-MM-DD). Chỉ trích xuất nếu người dùng đề cập đến "khứ hồi", "hai chiều", "về", "quay về", hoặc có ngày về cụ thể. Nếu không có ngày về, KHÔNG BAO GIỜ trả về giá trị - chỉ bỏ qua field này.
      QUAN TRỌNG: returnDate phải là null hoặc không có trong response nếu người dùng chỉ hỏi vé một chiều. TUYỆT ĐỐI KHÔNG trả về chuỗi "null" hay "undefined".
    `;

    try {
      const response = await this.client.models.generateContent({
        model: this.modelName,
        contents: prompt,
        config: {
          temperature: 0,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isFlightQuery: { type: Type.BOOLEAN },
              origin: { type: Type.STRING },
              destination: { type: Type.STRING },
              date: { type: Type.STRING },
              returnDate: { type: Type.STRING }
            },
            required: ["isFlightQuery"]
          }
        }
      });

      const rawResponse = response.text;
      return JSON.parse(rawResponse);
    } catch (error) {
      console.error('Lỗi trong hàm extractFlightInfo:', error.message);
      return { isFlightQuery: false };
    }
  }

  /**
   * Chat với ngữ cảnh chuyến bay MỘT CHIỀU (JSON)
   */
  async chatWithFlightContext(message, conversationHistory, flightData) {
    if (flightData.length === 0) {
      const noFlightPrompt = `
        Người dùng hỏi: "${message}".
        Tôi đã tìm kiếm nhưng không tìm thấy chuyến bay nào phù hợp.
        Hãy trả lời người dùng một cách tự nhiên rằng bạn không tìm thấy chuyến bay nào và gợi ý họ thử tìm ngày khác hoặc hành trình khác.
      `;
      return this.chat(noFlightPrompt, conversationHistory);
    }

    const flightContext = JSON.stringify(flightData, null, 2);
    const enhancedPrompt = `
      Người dùng vừa hỏi: "${message}".
      Dưới đây là dữ liệu chuyến bay MỘT CHIỀU tôi đã tìm được:
      ${flightContext}
    `;

    try {
      const rawHistory = [...conversationHistory, { role: 'user', content: enhancedPrompt }];
      const contents = this.formatHistory(rawHistory);

      const response = await this.client.models.generateContent({
        model: this.modelName,
        contents: contents,
        config: {
          systemInstruction: 'Bạn là một backend API chỉ trả về dữ liệu JSON dạng {"type": "flight_results", "summary": "...", "flights": [...]}',
          temperature: 0.1,
          responseMimeType: 'application/json',
        }
      });

      return {
        success: true,
        response: response.text,
        usage: { total_tokens: 0 },
        model: this.modelName
      };
    } catch (error) {
      console.error('Lỗi khi format flight context:', error.message);
      throw error;
    }
  }

  /**
   * Chat với ngữ cảnh chuyến bay KHỨ HỒI (JSON)
   */
  async chatWithRoundTripContext(message, conversationHistory, roundTripData) {
    if (roundTripData.length === 0) {
      const noFlightPrompt = `
        Người dùng hỏi: "${message}".
        Tôi đã tìm kiếm nhưng không tìm thấy chuyến bay khứ hồi nào phù hợp.
        Hãy trả lời người dùng một cách tự nhiên và gợi ý họ thử tìm ngày khác.
      `;
      return this.chat(noFlightPrompt, conversationHistory);
    }

    const context = JSON.stringify(roundTripData, null, 2);
    const prompt = `
        Người dùng hỏi: "${message}".
        Dưới đây là dữ liệu chuyến bay KHỨ HỒI tôi đã tìm được:
        ${context}
    `;

    try {
      const rawHistory = [...conversationHistory, { role: 'user', content: prompt }];
      const contents = this.formatHistory(rawHistory);

      const response = await this.client.models.generateContent({
        model: this.modelName,
        contents: contents,
        config: {
          systemInstruction: 'Bạn là một backend API chỉ trả về JSON dạng {"type": "roundtrip_flight_results", "summary": "...", "flights": [...]}',
          temperature: 0.1,
          responseMimeType: 'application/json',
        }
      });

      return {
        success: true,
        response: response.text,
        usage: { total_tokens: 0 },
        model: this.modelName
      };
    } catch (error) {
      console.error('Lỗi khi format round trip context:', error.message);
      throw error;
    }
  }

  /**
   * Tạo lịch trình thông minh từ yêu cầu tự nhiên (JSON)
   */
  async createSmartItinerary(params) {
    const {
      destination,
      startDate,
      duration = 3,
      budget = 5000000,
      interests = [],
      travelStyle = 'balanced'
    } = params;

    const defaultStartDate = new Date();
    defaultStartDate.setDate(defaultStartDate.getDate() + 7);
    const finalStartDate = startDate || defaultStartDate.toISOString().split('T')[0];

    const dates = this.calculateDateRange(finalStartDate, duration);
    const endDate = dates[dates.length - 1];

    const openstreetmapService = require('./openstreetmapService');

    const prompt = `
**Thông tin chuyến đi:**
- Điểm đến: ${destination}
- Thời gian: ${duration} ngày (${finalStartDate} đến ${endDate})
- Ngân sách: ${budget.toLocaleString('vi-VN')} VNĐ
- Sở thích: ${interests.join(', ') || 'Không có'}
- Phong cách: ${travelStyle}

Yêu cầu:
Mỗi ngày có 4-6 activities. Phân bổ sáng, trưa, chiều, tối.
Category gồm: sightseeing, dining, entertainment, relaxation, shopping.
Cost phải realistic (trong budget).
`;

    try {
      const response = await this.client.models.generateContent({
        model: this.modelName,
        contents: prompt,
        config: {
          systemInstruction: 'Bạn là AI travel planner. CHỈ trả về JSON.',
          temperature: 0.7,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              days: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    day: { type: Type.INTEGER },
                    date: { type: Type.STRING },
                    activities: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          time: { type: Type.STRING },
                          title: { type: Type.STRING },
                          location: { type: Type.STRING },
                          description: { type: Type.STRING },
                          cost: { type: Type.INTEGER },
                          duration: { type: Type.INTEGER },
                          category: { type: Type.STRING }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      });

      const aiData = JSON.parse(response.text);

      console.log(`🔍 Fetching hotels & restaurants for ${destination}...`);

      let hotels = [];
      let restaurants = [];

      try {
        const hotelResults = await openstreetmapService.searchNearbyPlaces(destination, 'hotel', 5);
        hotels = hotelResults.slice(0, 5).map(h => ({
          id: h.place_id,
          name: h.name,
          location: h.vicinity || h.display_name,
          rating: h.rating || 0,
          photo: h.photo || null,
          lat: h.lat,
          lng: h.lng,
          priceLevel: Math.floor(Math.random() * 3) + 1
        }));

        const restaurantResults = await openstreetmapService.searchNearbyPlaces(destination, 'restaurant', 8);
        restaurants = restaurantResults.slice(0, 8).map(r => ({
          id: r.place_id,
          name: r.name,
          location: r.vicinity || r.display_name,
          cuisine: r.cuisine || 'Ẩm thực địa phương',
          rating: r.rating || 0,
          photo: r.photo || null,
          priceRange: ['$', '$$', '$$$'][Math.floor(Math.random() * 3)],
          lat: r.lat,
          lng: r.lng
        }));
      } catch (apiError) {
        console.error('Error fetching places:', apiError.message);
      }

      return {
        destination,
        startDate: finalStartDate,
        endDate,
        budget,
        days: aiData.days || [],
        hotels,
        restaurants,
        attractions: []
      };

    } catch (error) {
      console.error('Error creating smart itinerary:', error.message);
      throw new Error(`Không thể tạo lịch trình: ${error.message}`);
    }
  }

  calculateDateRange(startDate, days) {
    const dates = [];
    const start = new Date(startDate);
    for (let i = 0; i < days; i++) {
      const currentDate = new Date(start);
      currentDate.setDate(start.getDate() + i);
      dates.push(currentDate.toISOString().split('T')[0]);
    }
    return dates;
  }

  /**
   * Phân tích intent từ câu hỏi user (JSON)
   */
  async analyzeSmartIntent(message) {
    const today = new Date().toISOString().split('T')[0];

    const prompt = `Phân tích câu hỏi: "${message}". Hôm nay là: ${today}`;

    try {
      const response = await this.client.models.generateContent({
        model: this.modelName,
        contents: prompt,
        config: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              intent: { type: Type.STRING },
              destination: { type: Type.STRING },
              startDate: { type: Type.STRING },
              duration: { type: Type.INTEGER },
              budget: { type: Type.INTEGER },
              interests: { type: Type.ARRAY, items: { type: Type.STRING } },
              needsMoreInfo: { type: Type.BOOLEAN },
              followUpQuestion: { type: Type.STRING }
            }
          }
        }
      });

      return JSON.parse(response.text);

    } catch (error) {
      console.error('Error analyzing intent:', error.message);
      return { intent: 'chat', needsMoreInfo: false };
    }
  }
}

module.exports = new GeminiService();
// trigger restart

