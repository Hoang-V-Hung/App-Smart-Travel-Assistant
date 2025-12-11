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

// Đăng ký
router.post('/register', async (req, res) => {
  try {
      const { email, password, name, phone } = req.body;
      const existingUser = await User.findOne({ email });
      if (existingUser) {
        return res.status(400).json({ message: 'Email đã được sử dụng' });
      }
      const hashedPassword = await bcrypt.hash(password, 12);
      
      // **KHÔNG** set resetPasswordToken ở đây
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

router.post('/google', async (req, res) => {
    try {
        const { token } = req.body; 

        if (!token) {
            return res.status(400).json({ message: 'Thiếu Token.' });
        }

        // 1. Tạo client mới
        const requestClient = new OAuth2Client(); 

        // 2. --- QUAN TRỌNG: NẠP TOKEN VÀO CLIENT ---
        // Thay vì gửi header thủ công, ta nạp token vào client để nó tự xử lý
        requestClient.setCredentials({ access_token: token });

        // 3. Gọi Google API
        // Lúc này không cần truyền header Authorization nữa, thư viện tự điền
        const userInfoResponse = await requestClient.request({
            url: 'https://www.googleapis.com/oauth2/v3/userinfo',
            method: 'GET'
        });

        // 4. Lấy dữ liệu
        const { email, name, picture, sub } = userInfoResponse.data;
        console.log("Google Login Success:", email);

        // =======================================================
        // PHẦN DƯỚI GIỮ NGUYÊN NHƯ CŨ
        // =======================================================
        let user = await User.findOne({ email });

        if (user) {
            if (!user.avatar && picture) {
                user.avatar = picture;
                await user.save();
            }
        } else {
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

            await user.save();
        }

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
        console.error('Lỗi xác thực Google:', error.response?.data || error.message);
        res.status(401).json({ 
            message: 'Không thể xác thực với Google.', 
            detail: error.message 
        });
    }
});

// Đăng nhập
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
      const user = await User.findById(req.userId).select('-password -resetPasswordToken -resetPasswordExpires');
      if (!user) return res.status(404).json({ message: 'User not found' });
      res.json(user);
  } catch (error) {
      res.status(500).json({ message: 'Lỗi server' });
  }
});

module.exports = router;
