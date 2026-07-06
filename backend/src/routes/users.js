// backend/src/routes/users.js
'use strict';
const express = require('express');
const router  = express.Router();
const { body, validationResult } = require('express-validator');
const { User } = require('../models');
const { protect, authorize, requireOwnerOrAdmin } = require('../middleware/auth');

// GET /api/users — list users (admin sees own org; superadmin sees all)
router.get('/', protect, authorize('superadmin', 'admin'), async (req, res, next) => {
  try {
    const { role, search, page = 1, limit = 50, includeInactive } = req.query;
    const q = {};

    // Org-scoped: admin only sees their own org's users
    if (req.user.role === 'admin' && req.user.organization) {
      q.organization = req.user.organization._id || req.user.organization;
    }
    if (!includeInactive || includeInactive === 'false') q.isActive = true;
    if (role) q.role = role;
    if (search) {
      q.$or = [
        { name:  { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ];
    }

    const total = await User.countDocuments(q);
    const users = await User.find(q)
      .select('-password')
      .populate('organization', 'name slug')
      .sort({ name: 1 })
      .skip((page - 1) * limit)
      .limit(+limit);

    res.json({ success: true, data: users, total, page: +page, pages: Math.ceil(total / limit) });
  } catch (err) { next(err); }
});

// GET /api/users/:id
router.get('/:id', protect, requireOwnerOrAdmin, async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id).select('-password').populate('organization', 'name slug');
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    res.json({ success: true, data: user });
  } catch (err) { next(err); }
});

// PUT /api/users/:id — update profile / role / machines (org scoped)
router.put('/:id', protect, requireOwnerOrAdmin,
  body('email').optional().isEmail().normalizeEmail(),
  body('name').optional().trim().notEmpty(),
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

      // Prevent privilege escalation — only superadmin can set superadmin role
      if (req.body.role === 'superadmin' && req.user.role !== 'superadmin') {
        return res.status(403).json({ success: false, message: 'Cannot assign superadmin role' });
      }

      // Non-superadmin cannot change role to one higher than their own
      const roleHierarchy = { viewer: 0, operator: 1, admin: 2, superadmin: 3 };
      if (req.body.role && req.user.role !== 'superadmin') {
        if ((roleHierarchy[req.body.role] || 0) >= (roleHierarchy[req.user.role] || 0)) {
          return res.status(403).json({ success: false, message: 'Cannot assign a role equal or higher than your own' });
        }
      }

      // Strip password from update payload — use /change-password endpoint
      const { password, ...updateData } = req.body;

      const user = await User.findByIdAndUpdate(
        req.params.id,
        { $set: updateData },
        { new: true, runValidators: true }
      ).select('-password').populate('organization', 'name slug');

      if (!user) return res.status(404).json({ success: false, message: 'User not found' });
      logger.info('User updated', { updatedBy: req.user._id, userId: req.params.id });
      res.json({ success: true, data: user });
    } catch (err) {
      if (err.code === 11000) return res.status(409).json({ success: false, message: 'Email already in use' });
      next(err);
    }
  }
);

// DELETE /api/users/:id — soft delete (deactivate)
router.delete('/:id', protect, authorize('superadmin', 'admin'), async (req, res, next) => {
  try {
    if (String(req.params.id) === String(req.user._id)) {
      return res.status(400).json({ success: false, message: 'Cannot deactivate your own account' });
    }
    const user = await User.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true }).select('-password');
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    logger.info('User deactivated', { deactivatedBy: req.user._id, userId: req.params.id });
    res.json({ success: true, message: 'User deactivated successfully', data: user });
  } catch (err) { next(err); }
});

// PATCH /api/users/:id/machines — update assigned machines
router.patch('/:id/machines', protect, authorize('superadmin', 'admin'),
  body('machineIds').isArray().withMessage('machineIds must be an array'),
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

      const user = await User.findByIdAndUpdate(
        req.params.id,
        { assignedMachines: req.body.machineIds },
        { new: true }
      ).select('-password');
      if (!user) return res.status(404).json({ success: false, message: 'User not found' });
      res.json({ success: true, data: user });
    } catch (err) { next(err); }
  }
);

module.exports = router;
