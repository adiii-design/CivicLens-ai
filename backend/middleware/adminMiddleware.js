/**
 * Restricts route access to users with the 'admin' role.
 * Must be used after authMiddleware.protect.
 */
const requireAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Administrator privileges are required for this action.',
    });
  }
  next();
};

module.exports = { requireAdmin };
