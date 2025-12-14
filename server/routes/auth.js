const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('../models/User');
const nodemailer = require('nodemailer');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const { OAuth2Client } = require('google-auth-library');

// Đảm bảo bạn đã có GOOGLE_CLIENT_ID trong file .env (Web Client ID)
const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const sendEmail = async (options) => {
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

// Đăng ký
router.post('/register', async (req, res) => {
  try {
      const { email, password, name, phone } = req.body;
      const existingUser = await User.findOne({ email });
      if (existingUser) {
        return res.status(400).json({ message: 'Email đã được sử dụng' });
      }
      const hashedPassword = await bcrypt.hash(password, 12);
      
      const user = new User({ email, password: hashedPassword, name, phone }); 
      
      await user.save();
      const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });

      res.status(201).json({
        message: 'Đăng ký thành công',
        token,
        user: { id: user._id, email: user.email, name: user.name, phone: user.phone }
      });
  } catch (error) {
      res.status(500).json({ message: 'Lỗi server', error: error.message });
  }
});

// --- ROUTE GOOGLE ĐÃ ĐƯỢC SỬA ---
router.post('/google', async (req, res) => {
    try {
        const { token } = req.body; 

        if (!token) {
            return res.status(400).json({ message: 'Thiếu Token.' });
        }

        // 1. Thay đổi logic: Verify ID Token thay vì gọi API userinfo
        const ticket = await client.verifyIdToken({
            idToken: token,
            audience: process.env.GOOGLE_CLIENT_ID, // Phải khớp với Web Client ID ở Frontend
        });

        // 2. Lấy thông tin user từ payload của token
        const payload = ticket.getPayload();
        const { email, name, picture, sub } = payload;
        
        console.log("Google Login Success for:", email);

        // 3. Xử lý lưu/cập nhật User (Logic cũ của bạn giữ nguyên)
        let user = await User.findOne({ email });

        if (user) {
            // Nếu user đã có nhưng chưa có avatar, cập nhật avatar
            if (!user.avatar && picture) {
                user.avatar = picture;
                await user.save();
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
                authType: 'google', // Lưu ý: Schema User của bạn chưa có field này, nhưng không sao nếu MongoDB strict=false
                preferences: { interests: [], travelStyle: 'cultural', budgetRange: { min: 0, max: 10000000 } }
            });

            await user.save();
        }

        // 4. Tạo token của hệ thống mình
        const serverToken = jwt.sign(
            { userId: user._id }, 
            process.env.JWT_SECRET, 
            { expiresIn: '7d' }
        );

        res.json({
            message: 'Đăng nhập Google thành công',
            token: serverToken,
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

// Đăng nhập thường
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
      const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
      
      res.json({
        message: 'Đăng nhập thành công',
        token,
        user: { id: user._id, email: user.email, name: user.name, phone: user.phone }
      });
  } catch (error) {
      res.status(500).json({ message: 'Lỗi server', error: error.message });
  }
});

// Quên mật khẩu
router.post('/forgot-password', async (req, res) => {
  let user;
  try {
      const { email } = req.body;

      user = await User.findOne({ email });
      if (!user) {
          return res.json({ message: 'Nếu email tồn tại, một mã đặt lại mật khẩu sẽ được gửi đi.' });
      }

      const resetCode = Math.floor(100000 + Math.random() * 900000).toString(); 

      const hashedCode = crypto
          .createHash('sha256')
          .update(resetCode)
          .digest('hex');
          
      user.resetPasswordToken = hashedCode;
      user.resetPasswordExpires = Date.now() + 600000; 

      await user.save(); 

      const resetUrl = `${process.env.CLIENT_URL}/reset-password`; 
      
      const message = `
          <p>Chào ${user.name || 'bạn'},</p>
          <p>Bạn đã yêu cầu đặt lại mật khẩu cho tài khoản Travel Planner. Vui lòng sử dụng **MÃ XÁC NHẬN** dưới đây:</p>
          <h1 style="color: #667eea; background: #f0f4ff; padding: 15px; text-align: center; border-radius: 8px;">${resetCode}</h1>
          <p>Mã này sẽ hết hạn sau 10 phút.</p>
      `;

      await sendEmail({
          email: user.email,
          subject: 'Mã đặt lại mật khẩu của bạn',
          html: message,
      }); 

      console.log(`Reset Code for ${user.email}: ${resetCode}`);

      res.json({ message: 'Nếu email tồn tại, một mã đặt lại mật khẩu đã được gửi đi.' });

  } catch (error) {
      if (user) {
          user.resetPasswordToken = undefined;
          user.resetPasswordExpires = undefined;
          await user.save();
      }
      console.error('Lỗi quên mật khẩu:', error);
      res.status(500).json({ message: 'Lỗi server.', error: error.message });
  }
});

router.patch('/reset-password/:token', async (req, res) => {
  try {
      const { token } = req.params; 
      const { newPassword } = req.body;

      const hashedCode = crypto.createHash('sha256').update(token).digest('hex');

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

      await user.save();

      res.json({ message: 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại.' });

  } catch (error) {
      res.status(500).json({ message: 'Lỗi server', error: error.message });
  }
});

router.put('/profile', auth, async (req, res) => {
  try {
      const userId = req.userId;
      const { name, phone, email, password } = req.body;

      const user = await User.findById(userId);
      if (!user) {
          return res.status(404).json({ message: 'Người dùng không tồn tại.' });
      }

      if (name) user.name = name;
      if (phone) user.phone = phone;

      if (email && email !== user.email) {
          const existingUser = await User.findOne({ email });
          if (existingUser) {
              return res.status(400).json({ message: 'Email này đã được sử dụng.' });
          }
          user.email = email;
      }

      if (password && password.trim().length > 0) {
          if (password.length < 6) {
              return res.status(400).json({ message: 'Mật khẩu phải có ít nhất 6 ký tự.' });
          }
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
          }
      });

  } catch (error) {
      res.status(500).json({ message: 'Lỗi server', error: error.message });
  }
});

router.get('/profile', auth, async (req, res) => {
  try {
      const user = await User.findById(req.userId).select('-password -resetPasswordToken -resetPasswordExpires');
      if (!user) return res.status(404).json({ message: 'User not found' });
      res.json(user);
  } catch (error) {
      res.status(500).json({ message: 'Lỗi server' });
  }
});

module.exports = router;
