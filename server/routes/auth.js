const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('../models/User');
const nodemailer = require('nodemailer');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const { OAuth2Client } = require('google-auth-library');


const globalClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

// --- MỚI: Helper tạo 2 token ---
const generateTokens = (payload) => {
    const accessToken = jwt.sign(payload, process.env.ACCESS_TOKEN_SECRET || process.env.JWT_SECRET, { expiresIn: '15m' });
    const refreshToken = jwt.sign(payload, process.env.REFRESH_TOKEN_SECRET || process.env.JWT_SECRET, { expiresIn: '7d' });
    return { accessToken, refreshToken };
};
// ------------------------------

const sendEmail = async (options) => {
  // Cần biến môi trường EMAIL_HOST, EMAIL_PORT, EMAIL_USERNAME, EMAIL_PASSWORD
  const transporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST,
      port: process.env.EMAIL_PORT,
      secure: process.env.EMAIL_PORT == 465, 
      auth: {
          user: process.env.EMAIL_USERNAME,
          pass: process.env.EMAIL_PASSWORD
      },
  });

  const mailOptions = {
      from: `Travel Planner <${process.env.EMAIL_USERNAME}>`,
      to: options.email,
      subject: options.subject,
      html: options.html, 
  };

  await transporter.sendMail(mailOptions);
};

// Đăng ký (ĐÃ SỬA: Trả về accessToken + refreshToken)
router.post('/register', async (req, res) => {
  try {
      const { email, password, name, phone } = req.body;
      const existingUser = await User.findOne({ email });
      if (existingUser) {
        return res.status(400).json({ message: 'Email đã được sử dụng' });
      }
      const hashedPassword = await bcrypt.hash(password, 12);
      
      const user = new User({ email, password: hashedPassword, name, phone }); 
      
      // --- Thay đổi logic tạo token ---
      const tokens = generateTokens({ userId: user._id });
      user.refreshToken = tokens.refreshToken; // Lưu refresh token vào DB
      
      await user.save();

      res.status(201).json({
        message: 'Đăng ký thành công',
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        user: { id: user._id, email: user.email, name: user.name, phone: user.phone }
      });
  } catch (error) {
      res.status(500).json({ message: 'Lỗi server', error: error.message });
  }
});

// Google Login (ĐÃ SỬA: Trả về accessToken + refreshToken)
router.post('/google', async (req, res) => {
    try {
        const { token } = req.body; 

        if (!token) {
            return res.status(400).json({ message: 'Thiếu Token.' });
        }

        // --- PHẦN SỬA ĐỔI QUAN TRỌNG ---
        // 1. Xác thực ID Token trực tiếp thay vì gọi API userinfo
        // LƯU Ý: Biến môi trường này PHẢI là Web Client ID (đuôi ...s26)
        const ticket = await globalClient.verifyIdToken({
            idToken: token,
            audience: process.env.GOOGLE_CLIENT_ID,  
        });

        // 2. Lấy thông tin user từ token đã giải mã
        const payload = ticket.getPayload();
        const { email, name, picture, sub } = payload;
        
        console.log("Google Login Verified:", email);

        // 3. Xử lý logic tìm hoặc tạo User (như cũ)
        let user = await User.findOne({ email });

        if (user) {
            // Cập nhật avatar nếu chưa có
            if (!user.avatar && picture) {
                user.avatar = picture;
            }
            // Cập nhật googleId nếu user cũ chưa có (để link tài khoản)
            if (!user.googleId) {
                user.googleId = sub;
            }
        } else {
            // Tạo user mới nếu chưa tồn tại
            const randomPassword = crypto.randomBytes(16).toString('hex');
            const hashedPassword = await bcrypt.hash(randomPassword, 12);

            user = new User({
                email,
                name,
                password: hashedPassword,
                phone: '', 
                avatar: picture,
                googleId: sub,
                authType: 'google',
                preferences: { interests: [], travelStyle: 'cultural', budgetRange: { min: 0, max: 10000000 } }
            });
        }

        // 4. Tạo Access/Refresh Token cho App của bạn
        const tokens = generateTokens({ userId: user._id });
        
        // Lưu refresh token vào DB
        user.refreshToken = tokens.refreshToken; 
        await user.save();

        // 5. Trả về kết quả cho Frontend
        res.json({
            message: 'Đăng nhập Google thành công',
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
            user: {
                id: user._id,
                email: user.email,
                name: user.name,
                phone: user.phone,
                avatar: user.avatar,
                preferences: user.preferences
            }
        });

    } catch (error) {
        console.error('Lỗi xác thực Google:', error.message);
        res.status(401).json({ 
            message: 'Không thể xác thực với Google.', 
            detail: error.message 
        });
    }
});

// Đăng nhập (ĐÃ SỬA: Trả về accessToken + refreshToken)
router.post('/login', async (req, res) => {
  try {
      const { email, password } = req.body;
      const user = await User.findOne({ email });
      if (!user) {
        return res.status(401).json({ message: 'Email hoặc mật khẩu không đúng' });
      }
      const isPasswordValid = await bcrypt.compare(password, user.password);
      if (!isPasswordValid) {
        return res.status(401).json({ message: 'Email hoặc mật khẩu không đúng' });
      }

      // --- Thay đổi logic tạo token ---
      const tokens = generateTokens({ userId: user._id });
      user.refreshToken = tokens.refreshToken; // Lưu refresh token mới nhất
      await user.save();
      
      res.json({
        message: 'Đăng nhập thành công',
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        user: { id: user._id, email: user.email, name: user.name, phone: user.phone }
      });
  } catch (error) {
      res.status(500).json({ message: 'Lỗi server', error: error.message });
  }
});


router.post('/forgot-password', async (req, res) => {
  let user;
  try {
      const { email } = req.body;

      user = await User.findOne({ email });
      if (!user) {
          return res.json({ message: 'Nếu email tồn tại, một mã đặt lại mật khẩu sẽ được gửi đi.' });
      }

      // 1. TẠO MÃ 6 CHỮ SỐ MỚI
      const resetCode = Math.floor(100000 + Math.random() * 900000).toString(); 

      // 2. Mã hóa mã code và LƯU MỚI vào DB
      const hashedCode = crypto
          .createHash('sha256')
          .update(resetCode)
          .digest('hex');
          
      user.resetPasswordToken = hashedCode;
      user.resetPasswordExpires = Date.now() + 600000; // Hết hạn trong 10 phút

      await user.save(); 

      // 3. Gửi Email (Cần biến môi trường CLIENT_URL)
      const resetUrl = `${process.env.CLIENT_URL}/reset-password`; 
      
      const message = `
          <p>Chào ${user.name || 'bạn'},</p>
          <p>Bạn đã yêu cầu đặt lại mật khẩu cho tài khoản Travel Planner. Vui lòng sử dụng **MÃ XÁC NHẬN** dưới đây:</p>
          
          <h1 style="color: #667eea; background: #f0f4ff; padding: 15px; text-align: center; border-radius: 8px;">${resetCode}</h1>
          
          <p>Mã này sẽ hết hạn sau 10 phút. Nếu bạn không yêu cầu điều này, hãy bỏ qua email này.</p>
          <p>Sau khi có mã, bạn truy cập <a href="${resetUrl}" style="color: #667eea;">trang đặt lại mật khẩu</a> để nhập mã và mật khẩu mới.</p>
      `;

      await sendEmail({
          email: user.email,
          subject: 'Mã đặt lại mật khẩu của bạn (Hết hạn trong 10 phút)',
          html: message,
      }); 

      console.log(`Reset Code for ${user.email} (nhập vào FE): ${resetCode}`);

      res.json({ message: 'Nếu email tồn tại, một mã đặt lại mật khẩu đã được gửi đi.' });

  } catch (error) {
      if (user) {
          user.resetPasswordToken = undefined;
          user.resetPasswordExpires = undefined;
          await user.save();
      }
      console.error('Lỗi khi xử lý quên mật khẩu:', error);
      res.status(500).json({ message: 'Lỗi server khi xử lý quên mật khẩu hoặc gửi email thất bại.', error: error.message });
  }
});

router.patch('/reset-password/:token', async (req, res) => {
  try {
      const { token } = req.params; 
      const { newPassword } = req.body;

      // Mã hóa mã code nhận được từ FE để so sánh với mã đã hash trong DB
      const hashedCode = crypto.createHash('sha256').update(token).digest('hex');

      // Tìm User dựa trên mã đã mã hóa và kiểm tra thời gian hết hạn
      const user = await User.findOne({
          resetPasswordToken: hashedCode,
          resetPasswordExpires: { $gt: Date.now() },
      });

      if (!user) {
          return res.status(400).json({ message: 'Mã xác nhận không hợp lệ hoặc đã hết hạn.' });
      }
      
      if (!newPassword || newPassword.length < 6) {
          return res.status(400).json({ message: 'Mật khẩu phải có ít nhất 6 ký tự.' });
      }

      user.password = await bcrypt.hash(newPassword, 12);
      user.resetPasswordToken = undefined;
      user.resetPasswordExpires = undefined;
      user.refreshToken = undefined; // Force logout (nếu muốn)

      await user.save();

      res.json({ message: 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại.' });

  } catch (error) {
      res.status(500).json({ message: 'Lỗi server khi đặt lại mật khẩu', error: error.message });
  }
});

router.put('/profile', auth, async (req, res) => {
  try {
      const userId = req.userId;
      const { name, phone, email, password } = req.body; // Chỉ lấy 4 trường này

      const user = await User.findById(userId);
      if (!user) {
          return res.status(404).json({ message: 'Người dùng không tồn tại.' });
      }

      // 1. Cập nhật Tên & SĐT
      if (name) user.name = name;
      if (phone) user.phone = phone;

      // 2. Cập nhật Email (Cần kiểm tra trùng lặp)
      if (email && email !== user.email) {
          const existingUser = await User.findOne({ email });
          if (existingUser) {
              return res.status(400).json({ message: 'Email này đã được sử dụng bởi tài khoản khác.' });
          }
          user.email = email;
      }

      // 3. Cập nhật Mật khẩu (Nếu có gửi lên)
      if (password && password.trim().length > 0) {
          if (password.length < 6) {
              return res.status(400).json({ message: 'Mật khẩu phải có ít nhất 6 ký tự.' });
          }
          // Mã hóa mật khẩu mới
          user.password = await bcrypt.hash(password, 12);
      }

      await user.save();

      res.json({
          message: 'Cập nhật thông tin thành công',
          user: {
              id: user._id,
              email: user.email,
              name: user.name,
              phone: user.phone,
              // Không trả về password
          }
      });

  } catch (error) {
      console.error('Lỗi cập nhật profile:', error);
      res.status(500).json({ message: 'Lỗi server', error: error.message });
  }
});

router.get('/profile', auth, async (req, res) => {
  try {
      const user = await User.findById(req.userId).select('-password -resetPasswordToken -resetPasswordExpires -refreshToken');
      if (!user) return res.status(404).json({ message: 'User not found' });
      res.json(user);
  } catch (error) {
      res.status(500).json({ message: 'Lỗi server' });
  }
});

// ==========================================
// CÁC HÀM MỚI (Được thêm vào cuối)
// ==========================================

// 2. API refresh: POST /auth/refresh
router.post('/refresh', async (req, res) => {
    const { refreshToken } = req.body;

    if (!refreshToken) {
        return res.status(401).json({ message: 'Chưa cung cấp Refresh Token' });
    }

    try {
        const decoded = jwt.verify(refreshToken, process.env.REFRESH_TOKEN_SECRET || process.env.JWT_SECRET);
        
        // Kiểm tra token có khớp trong DB không (để xử lý logout/revocation)
        const user = await User.findOne({ _id: decoded.userId, refreshToken: refreshToken });

        if (!user) {
            return res.status(403).json({ message: 'Refresh Token không hợp lệ' });
        }

        // Tạo lại Access Token mới
        const accessToken = jwt.sign(
            { userId: user._id }, 
            process.env.ACCESS_TOKEN_SECRET || process.env.JWT_SECRET, 
            { expiresIn: '15m' }
        );

        res.json({ accessToken });

    } catch (error) {
        return res.status(403).json({ message: 'Refresh Token không hợp lệ hoặc đã hết hạn' });
    }
});

// 3. API verify: GET /auth/me (dùng accessToken)
router.get('/me', auth, async (req, res) => {
    try {
        const user = await User.findById(req.userId).select('-password -refreshToken -resetPasswordToken -resetPasswordExpires');
        if (!user) return res.status(404).json({ message: 'User not found' });
        
        // Trả về thông tin user
        res.json({ 
            user: {
                id: user._id,
                email: user.email,
                name: user.name,
                phone: user.phone,
                avatar: user.avatar,
                preferences: user.preferences
            }
        });
    } catch (error) {
        res.status(500).json({ message: 'Lỗi server' });
    }
});

module.exports = router;
