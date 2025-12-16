// server/constants/vietnamLocations.js

const LOCATION_METADATA = {
    // ================= MIỀN BẮC =================
    'hanoi': {
        specialties: 'Phở bò Lý Quốc Sư, Bún chả Hương Liên, Cốm làng Vòng, Cà phê trứng Giảng.',
        bestTime: 'Mùa thu (Tháng 8-10) và Mùa xuân (Tháng 2-4).',
        description: 'Thủ đô nghìn năm văn hiến, nơi lưu giữ hồn thiêng sông núi.',
        famousPlaces: [
            {
                name: 'Hồ Gươm',
                description: 'Viên ngọc xanh giữa lòng thủ đô, gắn liền với truyền thuyết vua Lê Lợi trả gươm báu.',
                image: 'https://xesaoviet.com.vn/wp-content/uploads/2025/08/c.jpg'
            },
            {
                name: 'Lăng Chủ tịch Hồ Chí Minh',
                description: 'Nơi an nghỉ vĩnh hằng của Bác Hồ, biểu tượng của lòng tôn kính dân tộc.',
                image: 'https://hanoilarosahotel.com/wp-content/uploads/2019/05/lang-bac-11.jpg'
            },
            {
                name: 'Phố Cổ Hà Nội',
                description: 'Khu phố bảo tồn kiến trúc cổ với 36 phố phường sầm uất.',
                image: 'https://cdn.xanhsm.com/2024/12/b4da1c2e-pho-co-ha-noi.jpg'
            },
            {
                name: 'Văn Miếu',
                description: 'Trường đại học đầu tiên của Việt Nam.',
                image: 'https://statics.vinwonders.com/van-mieu-mon-van-mieu-quoc-tu-giam_1752765402.jpg'
            }
        ],
        lat: 21.0285, lng: 105.8542
    },
    'ha long': {
        specialties: 'Chả mực giã tay, Sá sùng, Sam biển, Bún bề bề.',
        bestTime: 'Tháng 4-6 (Mùa hè) hoặc Tháng 9-11 (Mùa thu mát mẻ).',
        description: 'Di sản thiên nhiên thế giới với hàng nghìn hòn đảo đá vôi kỳ vĩ.',
        famousPlaces: [
            {
                name: 'Vịnh Hạ Long',
                description: 'Kỳ quan thiên nhiên thế giới với hàng nghìn đảo đá vôi.',
                image: 'https://statics.vinwonders.com/du-lich-vinh-Ha-Long-hinh-anh1_1625911963.jpg'
            },
            {
                name: 'Đảo Tuần Châu',
                description: 'Khu du lịch giải trí quốc tế với bãi biển nhân tạo đẹp.',
                image: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRIWdyzq2YDt4xi24edqf0SnxY-UMJhCWo5kw&s'
            },
            {
                name: 'Hang Sửng Sốt',
                description: 'Hang động đẹp và rộng nhất vịnh Hạ Long.',
                image: 'https://static.vinwonders.com/production/hang-sung-sot-1.jpg'
            }
        ],
        lat: 20.90, lng: 107.08
    },
    'sapa': {
        specialties: 'Lẩu cá tầm, Thắng cố, Thịt trâu gác bếp, Rau mầm đá.',
        bestTime: 'Tháng 9-10 (Lúa chín vàng) hoặc Tháng 12-1 (Săn tuyết).',
        description: 'Thị trấn trong sương, nơi gặp gỡ đất trời.',
        famousPlaces: [
            { name: 'Đỉnh Fansipan', description: 'Nóc nhà Đông Dương.', image: 'https://viettrekking.vn/wp-content/uploads/2022/08/dinh-fansipan-nam-o-dau.jpg' },
            { name: 'Bản Cát Cát', description: 'Ngôi làng cổ đẹp nhất Tây Bắc.', image: 'https://cdn3.ivivu.com/2024/07/ban-cat-cat-ivivu-17.jpg' },
            { name: 'Nhà thờ đá', description: 'Biểu tượng kiến trúc Pháp cổ.', image: 'https://static.vinwonders.com/production/gioi-thieu-nha-tho-da-sa-pa.jpg' }
        ],
        lat: 22.33, lng: 103.84
    },
    'ninh binh': {
        specialties: 'Thịt dê núi, Cơm cháy kho quẹt, Ốc núi.',
        bestTime: 'Tháng 1-3 (Lễ hội) hoặc Tháng 5-6 (Mùa lúa chín).',
        description: 'Vịnh Hạ Long trên cạn.',
        famousPlaces: [
            { name: 'Tràng An', description: 'Di sản kép thế giới.', image: 'https://ik.imagekit.io/tvlk/blog/2024/07/du-lich-trang-an-1.jpg?tr=q-70,c-at_max,w-1000,h-600' },
            { name: 'Tam Cốc', description: 'Nam thiên đệ nhị động.', image: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQgjwR4wXYa2iJ8MWCxUvcU4Qz6zO4U-4bopg&s' },
            { name: 'Hang Múa', description: 'Vạn lý trường thành thu nhỏ.', image: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSZLx41uEiMOwNfLGBFRqErgo05gq8_Mm2kcg&s' }
        ],
        lat: 20.25, lng: 105.97
    },
    'ha giang': {
        specialties: 'Cháo ấu tẩu, Thắng dền, Rêu nướng.',
        bestTime: 'Tháng 10-12 (Hoa tam giác mạch).',
        description: 'Vùng cao nguyên đá hùng vĩ.',
        famousPlaces: [
            { name: 'Đèo Mã Pí Lèng', description: 'Tứ đại đỉnh đèo.', image: 'https://www.vacationtravel.com.vn/CustomFolder/images/khamphavietnam/2--deo-Ma-Pi-Leng-Ha-Giang.jpg' },
            { name: 'Sông Nho Quế', description: 'Dòng sông xanh ngọc bích.', image: 'https://dynamic-media-cdn.tripadvisor.com/media/photo-o/1d/21/5a/c0/phong-t-m-m-t-nhin-song.jpg?w=1200&h=-1&s=1' }
        ],
        lat: 22.82, lng: 104.98
    },
    'moc chau': {
        specialties: 'Bê chao, Sữa tươi, Chè xanh.',
        bestTime: 'Tháng 1-2 (Hoa mận) hoặc Tháng 10-12 (Hoa cải).',
        description: 'Thảo nguyên xanh mát.',
        famousPlaces: [
            { name: 'Đồi chè Trái Tim', description: 'Biểu tượng tình yêu.', image: 'https://mocchaumoc.com/wp-content/uploads/2022/08/doi-che-trai-tim-moc-chau-68-1.jpg' },
            { name: 'Thác Dải Yếm', description: 'Dòng thác mềm mại.', image: 'https://cdn.tgdd.vn/Files/2022/10/26/1481631/chiem-nguong-ve-dep-hoang-so-cua-thac-dai-yem-moc-chau-202210261035090187.jpg' }
        ],
        lat: 20.84, lng: 104.65
    },

    // ================= MIỀN TRUNG =================
    'hue': {
        specialties: 'Bún bò Huế, Cơm hến, Chè cung đình.',
        bestTime: 'Tháng 1-4 (Thời tiết mát mẻ).',
        description: 'Cố đô trầm mặc bên sông Hương.',
        famousPlaces: [
            { name: 'Đại Nội Huế', description: 'Hoàng cung triều Nguyễn.', image: 'https://queenbus.com.vn/wp-content/uploads/2025/07/Dai-Noi-Hue-khi-hoang-hon-buong-xuong-1.jpg' },
            { name: 'Chùa Thiên Mụ', description: 'Biểu tượng xứ Huế.', image: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTmQlVupoVF6ZmA2V_hG5nNxQ2o-gvLXcR9cg&s' },
            { name: 'Lăng Khải Định', description: 'Kiến trúc lăng tẩm độc đáo.', image: 'https://dulichdaibang.com/theme/root/Lang%20Khai%20Dinh.jpg' }
        ],
        lat: 16.46, lng: 107.59
    },
    'da nang': {
        specialties: 'Mì quảng, Bánh tráng cuốn thịt heo.',
        bestTime: 'Tháng 2-8 (Biển đẹp).',
        description: 'Thành phố đáng sống.',
        famousPlaces: [
            { name: 'Bà Nà Hills', description: 'Đường lên tiên cảnh.', image: 'https://daivietourist.vn/wp-content/uploads/2025/01/ba-na-hills-co-nhung-tro-choi-gi-1.jpg.webp' },
            { name: 'Cầu Rồng', description: 'Cây cầu phun lửa.', image: 'https://statics.vinwonders.com/cau-rong-da-nang-3_1629438765.png' },
            { name: 'Biển Mỹ Khê', description: 'Bãi biển quyến rũ nhất.', image: 'https://vcdn1-dulich.vnecdn.net/2023/03/01/bai-bien-my-khe-jpeg-167763815-6011-1898-1677638252.jpg?w=1200&h=0&q=100&dpr=1&fit=crop&s=NeyKbOipMzANDXNICpGlRA' }
        ],
        lat: 16.05, lng: 108.20
    },
    'hoi an': {
        specialties: 'Cao lầu, Cơm gà, Nước Mót.',
        bestTime: 'Tháng 2-4 (Nắng nhẹ).',
        description: 'Phố cổ di sản.',
        famousPlaces: [
            { name: 'Chùa Cầu', description: 'Biểu tượng Hội An.', image: 'https://statics.vinwonders.com/chua-cau-hoi-an-21_1628047454.jpg' },
            { name: 'Phố đèn lồng', description: 'Lung linh về đêm.', image: 'https://static.vinwonders.com/2022/03/pho-den-long-hoi-an-1.jpg' }
        ],
        lat: 15.88, lng: 108.33
    },
    'nha trang': {
        specialties: 'Bún sứa, Nem nướng, Tôm hùm.',
        bestTime: 'Tháng 1-8 (Biển êm).',
        description: 'Thiên đường biển đảo.',
        famousPlaces: [
            { name: 'VinWonders', description: 'Công viên giải trí.', image: 'https://static.vinwonders.com/2022/09/vinwonders-nha-trang-o-dau-1.jpg' },
            { name: 'Tháp Bà Ponagar', description: 'Kiến trúc Chăm Pa.', image: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTCDMP1eO2XDCoh9TtY7tBBgfPglKcmyx2Vfg&s' }
        ],
        lat: 12.23, lng: 109.19
    },
    'dalat': {
        specialties: 'Bánh tráng nướng, Lẩu gà lá é, Dâu tây.',
        bestTime: 'Tháng 11-3 (Mùa hoa).',
        description: 'Thành phố ngàn hoa.',
        famousPlaces: [
            { name: 'Quảng trường Lâm Viên', description: 'Nụ hoa Atiso khổng lồ.', image: 'https://samtenhills.vn/wp-content/uploads/2025/07/quang-truong-lam-vien-1.jpg' },
            { name: 'Langbiang', description: 'Nóc nhà Đà Lạt.', image: 'https://statics.vinwonders.com/dinh-langbiang-2_1689567150.jpg' },
            { name: 'Hồ Xuân Hương', description: 'Trái tim thành phố.', image: 'https://statics.vinwonders.com/ho-xuan-huong-da-lat-3_1688573677.png' }
        ],
        lat: 11.94, lng: 108.43
    },
    'quy nhon': {
        specialties: 'Bánh xèo tôm nhảy, Bún chả cá.',
        bestTime: 'Tháng 2-8 (Biển Kỳ Co đẹp).',
        description: 'Thành phố biển yên bình.',
        famousPlaces: [
            { name: 'Kỳ Co', description: 'Maldives Việt Nam.', image: 'https://statics.vinwonders.com/ky-co-quy-nhon-1_1706683553.jpeg' },
            { name: 'Eo Gió', description: 'Nơi ngắm hoàng hôn.', image: 'https://statics.vinwonders.com/eo-gio-quy-nhon-1_1703490274.jpg' }
        ],
        lat: 13.78, lng: 109.23
    },
    'phu yen': {
        specialties: 'Mắt cá ngừ, Cơm gà Phú Yên.',
        bestTime: 'Tháng 1-8.',
        description: 'Hoa vàng trên cỏ xanh.',
        famousPlaces: [
            { name: 'Ghềnh Đá Đĩa', description: 'Kiệt tác đá tổ ong.', image: 'https://statics.vinwonders.com/ganh-da-dia-phu-yen_1751078702.jpg' },
            { name: 'Mũi Điện', description: 'Nơi đón bình minh.', image: 'https://cdn.xanhsm.com/2025/03/7f4f3656-mui-dien-2.jpg' }
        ],
        lat: 13.08, lng: 109.31
    },
    'quang binh': {
        specialties: 'Cháo canh, Khoai deo.',
        bestTime: 'Tháng 4-8.',
        description: 'Vương quốc hang động.',
        famousPlaces: [
            { name: 'Phong Nha', description: 'Động nước đẹp nhất.', image: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQc98jx6u_46i1_sdWk_AkYnsFtZ7vyUnOxdQ&s' },
            { name: 'Sơn Đoòng', description: 'Hang lớn nhất thế giới.', image: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRmxda7ATnRn4fz_sbv98Ezc4CXYHBoo4okRQ&s' }
        ],
        lat: 17.47, lng: 106.60
    },
    'mui ne': {
        specialties: 'Dông cát, Lẩu thả.',
        bestTime: 'Tháng 10-3 năm sau.',
        description: 'Thủ phủ resort.',
        famousPlaces: [
            { name: 'Đồi Cát Bay', description: 'Tiểu sa mạc.', image: 'https://goldencoastresort.com.vn/wp-content/uploads/2018/07/1233312-5-1920x1271.jpg' },
            { name: 'Bàu Trắng', description: 'Hồ sen giữa đồi cát.', image: 'https://bizweb.dktcdn.net/thumb/grande/100/101/075/articles/bt-3b21d513-79ff-4fbf-8abf-ee6502755f64.jpg?v=1563266119937' }
        ],
        lat: 10.93, lng: 108.29
    },
    'buon ma thuot': {
        specialties: 'Cà phê, Bún đỏ.',
        bestTime: 'Tháng 12-3.',
        description: 'Thủ phủ cà phê.',
        famousPlaces: [
            { name: 'Bảo tàng Cà phê', description: 'Kiến trúc độc đáo.', image: 'https://cdn.tgdd.vn/Files/2020/11/23/1308698/bao-tang-ca-phe-o-buon-me-thuot-co-gi-hot-ma-gioi-tre-dua-nhau-check-in-202202141352435788.jpg' },
            { name: 'Buôn Đôn', description: 'Vùng đất của voi.', image: 'https://www.vietnambooking.com/wp-content/uploads/2023/11/khu-du-lich-buon-don-3.jpg' }
        ],
        lat: 12.66, lng: 108.03
    },

    // ================= MIỀN NAM =================
    'ho chi minh': {
        specialties: 'Cơm tấm, Hủ tiếu, Bánh mì.',
        bestTime: 'Tháng 12-4 (Mùa khô).',
        description: 'Hòn ngọc Viễn Đông.',
        famousPlaces: [
            { name: 'Dinh Độc Lập', description: 'Di tích lịch sử.', image: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTY-RmuDCQ5osYQalOomBCa_-op2_NMXpn5hw&s' },
            { name: 'Chợ Bến Thành', description: 'Biểu tượng Sài Gòn.', image: 'https://statics.vinwonders.com/cho-ben-thanh_1760415609.jpg' },
            { name: 'Phố đi bộ Nguyễn Huệ', description: 'Sôi động về đêm.', image: 'https://isaigon.vn/wp-content/uploads/2025/05/sukienhanoitrinhnguyen20-1724428439640.webp' }
        ],
        lat: 10.82, lng: 106.62
    },
    'can tho': {
        specialties: 'Lẩu mắm, Bánh cống.',
        bestTime: 'Tháng 9-11 (Mùa nước nổi).',
        description: 'Tây Đô sông nước.',
        famousPlaces: [
            { name: 'Chợ nổi Cái Răng', description: 'Văn hóa sông nước.', image: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTmXQau0jGYvNd49mCULwXOPNh4UQ8BFQV2fg&s' },
            { name: 'Bến Ninh Kiều', description: 'Biểu tượng Cần Thơ.', image: 'https://placehold.co/600x400?text=Ninh+Kieu' }
        ],
        lat: 10.04, lng: 105.78
    },
    'phu quoc': {
        specialties: 'Gỏi cá trích, Bún quậy.',
        bestTime: 'Tháng 10-4 (Biển đẹp).',
        description: 'Đảo Ngọc thiên đường.',
        famousPlaces: [
            { name: 'Grand World', description: 'Thành phố không ngủ.', image: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTymbMnTKr_LOBFOLFltWE8ogZPvLzCgjct-A&s' },
            { name: 'Bãi Sao', description: 'Bãi biển cát trắng.', image: 'https://placehold.co/600x400?text=Bai+Sao' },
            { name: 'VinWonders', description: 'Công viên chủ đề.', image: 'https://placehold.co/600x400?text=VinWonders+PQ' }
        ],
        lat: 10.28, lng: 103.98
    },
    'tay ninh': {
        specialties: 'Bò tơ, Muối tôm.',
        bestTime: 'Tháng 12-4.',
        description: 'Vùng đất tâm linh.',
        famousPlaces: [
            { name: 'Núi Bà Đen', description: 'Nóc nhà Nam Bộ.', image: 'https://placehold.co/600x400?text=Nui+Ba+Den' },
            { name: 'Tòa Thánh', description: 'Kiến trúc Cao Đài.', image: 'https://placehold.co/600x400?text=Toa+Thanh' }
        ],
        lat: 11.31, lng: 106.10
    },
    'con dao': {
        specialties: 'Mứt hạt bàng, Cháo hàu.',
        bestTime: 'Tháng 3-9.',
        description: 'Du lịch tâm linh.',
        famousPlaces: [
            { name: 'Nhà tù Côn Đảo', description: 'Di tích lịch sử.', image: 'https://placehold.co/600x400?text=Nha+Tu+Con+Dao' },
            { name: 'Mộ Cô Sáu', description: 'Điểm đến tâm linh.', image: 'https://placehold.co/600x400?text=Mo+Co+Sau' }
        ],
        lat: 8.68, lng: 106.60
    },
    'ca mau': {
        specialties: 'Cua Cà Mau, Ba khía.',
        bestTime: 'Tháng 12-4.',
        description: 'Đất mũi cực Nam.',
        famousPlaces: [
            { name: 'Mũi Cà Mau', description: 'Cực Nam tổ quốc.', image: 'https://placehold.co/600x400?text=Mui+Ca+Mau' },
            { name: 'Rừng U Minh', description: 'Rừng ngập mặn.', image: 'https://placehold.co/600x400?text=U+Minh' }
        ],
        lat: 9.17, lng: 105.15
    },
    'chau doc': {
        specialties: 'Bún cá, Lẩu mắm.',
        bestTime: 'Tháng 8-11.',
        description: 'Vùng đất biên giới.',
        famousPlaces: [
            { name: 'Miếu Bà Chúa Xứ', description: 'Điểm hành hương.', image: 'https://placehold.co/600x400?text=Ba+Chua+Xu' },
            { name: 'Rừng tràm Trà Sư', description: 'Thiên đường xanh.', image: 'https://placehold.co/600x400?text=Tra+Su' }
        ],
        lat: 10.70, lng: 105.11
    }
};

const removeAccents = (str) => {
    if (!str) return '';
    return str.normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd').replace(/Đ/g, 'D')
        .toLowerCase()
        .trim();
};

const findLocationData = (cityName) => {
    if (!cityName) return null;
    const normalizedInput = removeAccents(cityName);
    const key = Object.keys(LOCATION_METADATA).find(k => {
        const normalizedKey = removeAccents(k);
        return normalizedInput.includes(normalizedKey) || normalizedKey.includes(normalizedInput);
    });
    return key ? { ...LOCATION_METADATA[key], key: key } : null;
};

module.exports = {
    LOCATION_METADATA,
    findLocationData
};