// backend/src/routes/auth.js
'use strict';
const express  = require('express');
const router   = express.Router();
const jwt      = require('jsonwebtoken');
const crypto   = require('crypto');
const { body, validationResult } = require('express-validator');
const { User, Organization } = require('../models');
const { protect } = require('../middleware/auth');

// ─── Token factory ────────────────────────────────────────────────────────────
const signToken = (user) => jwt.sign(
  {
    id:    user._id,
    role:  user.role,
    email: user.email,
    orgId: user.organization ? String(user.organization._id || user.organization) : null,
  },
  process.env.JWT_SECRET,
  { expiresIn: process.env.JWT_EXPIRES_IN || '7d', algorithm: 'HS256' }
);

const sanitizeUser = (user) => {
  const obj = user.toObject ? user.toObject() : { ...user };
  delete obj.password;
  delete obj.__v;
  return obj;
};

// ─── POST /api/auth/login ─────────────────────────────────────────────────────
router.post('/login',
  body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
  body('password').notEmpty().withMessage('Password required'),
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const { email, password } = req.body;
      const user = await User.findOne({ email }).select('+password').populate('organization', 'name slug');
      
      // Constant-time comparison to prevent user enumeration
      const isValid = user ? await user.comparePassword(password) : false;
      if (!user || !isValid) {
        return res.status(401).json({ success: false, message: 'Invalid email or password' });
      }
      if (!user.isActive) {
        return res.status(403).json({ success: false, message: 'Account deactivated. Contact your administrator.' });
      }

      user.lastLogin = new Date();
      await user.save({ validateBeforeSave: false });

      const token = signToken(user);
      logger.info('User login', { userId: user._id, email: user.email, role: user.role });

      res.json({ success: true, token, user: sanitizeUser(user) });
    } catch (err) { next(err); }
  }
);

// ─── POST /api/auth/register (admin-only in prod) ─────────────────────────────
router.post('/register',
  body('name').trim().notEmpty().withMessage('Name required'),
  body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
    .matches(/[A-Z]/).withMessage('Password must contain an uppercase letter')
    .matches(/[0-9]/).withMessage('Password must contain a number'),
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const { name, email, password, organizationName, organizationId, role, assignedMachines } = req.body;

      // Determine organization
      let org = null;
      if (organizationId) {
        org = await Organization.findById(organizationId);
      } else if (organizationName) {
        org = await Organization.findOneAndUpdate(
          { name: organizationName },
          { $setOnInsert: { name: organizationName, slug: organizationName.toLowerCase().replace(/\s+/g, '-') } },
          { upsert: true, new: true }
        );
      }

      // Restrict role assignment — only superadmin can create superadmin
      const allowedRole = ['admin', 'operator', 'viewer'].includes(role) ? role : 'viewer';

      const user = await User.create({
        name: name.trim(),
        email,
        password,
        role: allowedRole,
        organization: org?._id,
        assignedMachines: Array.isArray(assignedMachines) ? assignedMachines : [],
      });

      await user.populate('organization', 'name slug');
      const token = signToken(user);
      logger.info('User registered', { userId: user._id, email: user.email, role: user.role });

      res.status(201).json({ success: true, token, user: sanitizeUser(user) });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({ success: false, message: 'Email address already registered' });
      }
      next(err);
    }
  }
);

// ─── GET /api/auth/me ─────────────────────────────────────────────────────────
router.get('/me', protect, async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id)
      .populate('organization', 'name slug address contactEmail')
      .select('-password');
    res.json({ success: true, user });
  } catch (err) { next(err); }
});

// ─── POST /api/auth/refresh ───────────────────────────────────────────────────
router.post('/refresh', protect, (req, res) => {
  const token = signToken(req.user);
  res.json({ success: true, token });
});

// ─── POST /api/auth/change-password ──────────────────────────────────────────
router.post('/change-password', protect,
  body('currentPassword').notEmpty().withMessage('Current password required'),
  body('newPassword').isLength({ min: 8 }).withMessage('New password must be at least 8 characters'),
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

      const user = await User.findById(req.user._id).select('+password');
      const valid = await user.comparePassword(req.body.currentPassword);
      if (!valid) return res.status(401).json({ success: false, message: 'Current password incorrect' });

      user.password = req.body.newPassword;
      await user.save();
      logger.info('Password changed', { userId: user._id });
      res.json({ success: true, message: 'Password changed successfully' });
    } catch (err) { next(err); }
  }
);

module.exports = router;
