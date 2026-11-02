// backend/middleware/requireAuth.js
import jwt from "jsonwebtoken";
import User from "../models/User.js";

const COOKIE_NAME = process.env.COOKIE_NAME || "drift_auth_token";

/**
 * Authentication verification middleware
 * Extracts JWT from HttpOnly cookie or Authorization header
 */
export async function requireAuth(req, res, next) {
  try {
    // 1. Extract token from HttpOnly cookie or Authorization Bearer header
    let token = req.cookies?.[COOKIE_NAME];
    if (!token && req.headers.authorization?.startsWith("Bearer ")) {
      token = req.headers.authorization.split(" ")[1];
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Authentication required. Please sign in."
      });
    }

    // 2. Verify token signature and expiration
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      console.error("❌ CRITICAL: JWT_SECRET is not configured in backend environment variables.");
      return res.status(500).json({ success: false, message: "Server authentication configuration error" });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, jwtSecret);
    } catch (jwtErr) {
      if (jwtErr.name === "TokenExpiredError") {
        return res.status(401).json({
          success: false,
          code: "TOKEN_EXPIRED",
          message: "Session expired. Please sign in again."
        });
      }
      return res.status(401).json({
        success: false,
        code: "INVALID_TOKEN",
        message: "Invalid authentication token. Please sign in again."
      });
    }

    // 3. Verify user still exists in database and is active
    const user = await User.findById(decoded.id).lean();
    if (!user) {
      return res.status(401).json({
        success: false,
        code: "USER_NOT_FOUND",
        message: "User account no longer exists."
      });
    }

    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        code: "ACCOUNT_DISABLED",
        message: "Account has been deactivated. Please contact your administrator."
      });
    }

    // 4. Attach verified user identity to request (never trust client-supplied identity)
    req.user = {
      id: user._id.toString(),
      username: user.username,
      role: user.role
    };

    next();
  } catch (error) {
    next(error);
  }
}

export default requireAuth;

