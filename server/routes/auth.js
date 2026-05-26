// fileName: routes/auth.js
const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const authController = require('../controllers/authController');

router.post('/register',               authController.register);
router.post('/google',                 authController.googleLogin);
router.post('/login',                  authController.login);
router.post('/forgot-password',        authController.forgotPassword);
router.patch('/reset-password/:token', authController.resetPassword);
router.put('/profile',   auth,         authController.updateProfile);
router.get('/profile',   auth,         authController.getProfile);
router.post('/refresh',                authController.refreshToken);
router.get('/me',        auth,         authController.getMe);

module.exports = router;
