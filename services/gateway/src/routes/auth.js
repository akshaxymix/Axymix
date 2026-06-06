const express = require('express');
const { body, validationResult } = require('express-validator');
const { registerCustomer, loginCustomer, refreshToken, logout, forgotPassword, resetPassword } = require('../controllers/authController');
const { authenticateToken } = require('../middleware/auth');
const { authRateLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

// Register new customer
router.post('/register', authRateLimiter, [
  body('email').isEmail().normalizeEmail({ gmail_remove_dots: false }),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
  body('firstName').trim().isLength({ min: 2 }),
  body('lastName').trim().isLength({ min: 2 }),
  body('phone').optional().isMobilePhone(),
  body('companyName').optional().trim().isLength({ min: 2 }),
  body('selectedServices').isArray().withMessage('Selected services must be an array'),
  body('selectedServices.*.serviceId').isUUID(),
  body('selectedServices.*.planId').isUUID()
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }
    await registerCustomer(req, res);
  } catch (error) {
    next(error);
  }
});

// Login customer
router.post('/login', [
  body('email').isEmail().normalizeEmail({ gmail_remove_dots: false }),
  body('password').notEmpty()
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }
    await loginCustomer(req, res);
  } catch (error) {
    next(error);
  }
});

// Refresh token
router.post('/refresh', [
  body('refreshToken').notEmpty()
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }
    await refreshToken(req, res);
  } catch (error) {
    next(error);
  }
});

// Forgot password — send reset email
router.post('/forgot-password', authRateLimiter, [
  body('email').isEmail().normalizeEmail({ gmail_remove_dots: false }),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      // Still return 200 to avoid email enumeration
      return res.status(200).json({ message: 'If that email is registered you will receive a reset link shortly.' });
    }
    await forgotPassword(req, res);
  } catch (error) {
    next(error);
  }
});

// Reset password — consume token and set new password
router.post('/reset-password', [
  body('token').notEmpty(),
  body('newPassword').isLength({ min: 8 }),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: 'Validation failed', details: errors.array() });
    }
    await resetPassword(req, res);
  } catch (error) {
    next(error);
  }
});

// Logout
router.post('/logout', authenticateToken, async (req, res, next) => {
  try {
    await logout(req, res);
  } catch (error) {
    next(error);
  }
});

// Verify token
router.get('/verify', authenticateToken, (req, res) => {
  const payload = {
    valid: true,
    customer: {
      id: req.customer.id,
      email: req.customer.email,
      customerAccountNumber: req.customer.customer_account_number,
      firstName: req.customer.first_name,
      lastName: req.customer.last_name,
    },
  };

  if (req.customer.axymixRole) {
    payload.axymixStaff = {
      role: req.customer.axymixRole,
      permissions: req.customer.axymixPermissions,
    };
  }

  res.status(200).json(payload);
});

module.exports = router;
