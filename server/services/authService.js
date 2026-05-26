// fileName: services/authService.js
// Chứa các helper dùng chung cho authentication

const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');

/**
 * Tạo cặp accessToken + refreshToken từ payload
 * @param {object} payload - Dữ liệu cần mã hóa vào token (vd: { userId })
 * @returns {{ accessToken: string, refreshToken: string }}
 */
const generateTokens = (payload) => {
  const accessToken = jwt.sign(
    payload,
    process.env.ACCESS_TOKEN_SECRET || process.env.JWT_SECRET,
    { expiresIn: '15m' }
  );
  const refreshToken = jwt.sign(
    payload,
    process.env.REFRESH_TOKEN_SECRET || process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
  return { accessToken, refreshToken };
};

/**
 * Gửi email thông qua nodemailer
 * @param {object} options
 * @param {string} options.email    - Địa chỉ email người nhận
 * @param {string} options.subject  - Tiêu đề email
 * @param {string} options.html     - Nội dung HTML của email
 */
const sendEmail = async (options) => {
  const transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST,
    port: process.env.EMAIL_PORT,
    secure: process.env.EMAIL_PORT == 465,
    auth: {
      user: process.env.EMAIL_USERNAME,
      pass: process.env.EMAIL_PASSWORD
    }
  });

  const mailOptions = {
    from: `Travel Planner <${process.env.EMAIL_USERNAME}>`,
    to: options.email,
    subject: options.subject,
    html: options.html
  };

  await transporter.sendMail(mailOptions);
};

module.exports = { generateTokens, sendEmail };
