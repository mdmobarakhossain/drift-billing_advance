// backend/middleware/requireRole.js

/**
 * Role-based authorization middleware
 * Usage: requireRole("Admin") or requireRole("Admin", "Cashier")
 */
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required."
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: You do not have permission to perform this action."
      });
    }

    next();
  };
}

export default requireRole;

