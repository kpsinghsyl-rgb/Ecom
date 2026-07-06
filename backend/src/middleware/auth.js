// backend/src/middleware/auth.js
'use strict';
const jwt = require('jsonwebtoken');
const { User } = require('../models');

// ─── Token verification helper ────────────────────────────────────────────────
const verifyToken = (token) => {
  return new Promise((resolve, reject) => {
    jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] }, (err, decoded) => {
      if (err) reject(err);
      else resolve(decoded);
    });
  });
};

// ─── protect — verify JWT and attach user to req ─────────────────────────────
exports.protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    const token = authHeader.slice(7);
    if (!token) return res.status(401).json({ success: false, message: 'No token provided' });

    let decoded;
    try {
      decoded = await verifyToken(token);
    } catch (err) {
      const msg = err.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token';
      return res.status(401).json({ success: false, message: msg });
    }

    const user = await User.findById(decoded.id)
      .select('-password')
      .populate('organization', 'name slug')
      .lean();

    if (!user) return res.status(401).json({ success: false, message: 'User no longer exists' });
    if (!user.isActive) return res.status(403).json({ success: false, message: 'Account deactivated. Contact your administrator.' });

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
};

// ─── authorize — role-based access control ────────────────────────────────────
exports.authorize = (...roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Authentication required' });
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: `Access denied. Required role(s): ${roles.join(', ')}. Your role: ${req.user.role}`,
    });
  }
  next();
};

// ─── canAccessMachine — machine-level access check ───────────────────────────
exports.canAccessMachine = (req, res, next) => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Authentication required' });
  if (req.user.role === 'superadmin' || req.user.role === 'admin') return next();

  const machineId = req.params.machineId || req.query.machineId || req.body.machineId;
  if (!machineId) return next(); // no specific machine — handled by listing filters

  if (Array.isArray(req.user.assignedMachines) && req.user.assignedMachines.includes(machineId)) {
    return next();
  }
  return res.status(403).json({
    success: false,
    message: `Access denied to machine ${machineId}`,
  });
};

// ─── requireOwnerOrAdmin — user can only edit their own record unless admin ───
exports.requireOwnerOrAdmin = (req, res, next) => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Authentication required' });
  if (['superadmin', 'admin'].includes(req.user.role)) return next();
  if (String(req.user._id) === String(req.params.id)) return next();
  return res.status(403).json({ success: false, message: 'Access denied' });
};
