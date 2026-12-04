// Usage in routes: checkPermission('customers', 'create')
function checkPermission(area, action) {
  return (req, res, next) => {
    const role = req.role;

    // Admin role can do everything
    if (role.isAdmin) return next();

    // Permissions may come as text from some databases: make sure it's an object
    let perms = role.permissions || {};
    if (typeof perms === 'string') perms = JSON.parse(perms);

    const allowed = Array.isArray(perms[area]) && perms[area].includes(action);
    if (!allowed) {
      return res.status(403).json({
        success: false,
        message: `You don't have permission to ${action} ${area}`,
      });
    }
    next();
  };
}

module.exports = checkPermission;