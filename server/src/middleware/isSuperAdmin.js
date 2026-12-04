// Only the Super Admin can use platform APIs
function isSuperAdmin(req, res, next) {
  if (!req.user || !req.user.isSuperAdmin) {
    return res.status(403).json({ success: false, message: 'Only Super Admin allowed' });
  }
  next();
}

module.exports = isSuperAdmin;