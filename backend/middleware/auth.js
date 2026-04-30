const jwt = require('jsonwebtoken');
const User     = require('../models/User');
const Pharmacy = require('../models/Pharmacy');
const Rider    = require('../models/Rider');

// ─── Generate JWT Token ───────────────────────────────────────────────────────
const generateToken = (id, role) =>
  jwt.sign({ id, role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });

// ─── Protect Middleware ───────────────────────────────────────────────────────
// Usage: protect()           → any authenticated user
//        protect(['admin'])  → admin only
//        protect(['pharmacy', 'admin']) → pharmacy or admin
const protect = (roles = []) => async (req, res, next) => {
  try {
    // 1. Extract token
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Access denied. No token provided.' });
    }
    const token = authHeader.split(' ')[1];

    // 2. Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // 3. Load user based on role
    let user = null;
    if (decoded.role === 'patient' || decoded.role === 'admin') {
      user = await User.findById(decoded.id);
    } else if (decoded.role === 'pharmacy') {
      user = await Pharmacy.findById(decoded.id);
      if (user && user.status === 'unverified') {
        return res.status(403).json({
          success: false,
          message: 'Your pharmacy has not been approved by the admin.',
        });
      }
      if (user && user.status === 'rejected') {
        return res.status(403).json({
          success: false,
          message: 'Your pharmacy registration was rejected.',
        });
      }
    } else if (decoded.role === 'rider') {
      user = await Rider.findById(decoded.id);
      if (user) {
        const employmentType = user.employmentType || 'pharmacy';
        if (employmentType === 'independent' && user.isApproved !== true) {
          return res.status(403).json({
            success: false,
            message: 'Your independent rider account is pending admin approval.',
          });
        }
      }
    }

    if (!user) {
      return res.status(401).json({ success: false, message: 'User no longer exists.' });
    }

    // 4. Check role permission
    if (roles.length > 0 && !roles.includes(decoded.role)) {
      return res.status(403).json({ success: false, message: 'Access forbidden. Insufficient permissions.' });
    }

    // 5. Attach to request
    req.user = user;
    req.user.role = decoded.role;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: 'Token has expired. Please login again.' });
    }
    return res.status(401).json({ success: false, message: 'Invalid token.' });
  }
};

module.exports = { protect, generateToken };
