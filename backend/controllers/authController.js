// backend/controllers/authController.js
import jwt from "jsonwebtoken";
import User from "../models/User.js";

const COOKIE_NAME = process.env.COOKIE_NAME || "drift_auth_token";

// Standard cookie options for HttpOnly auth cookie
function getAuthCookieOptions() {
  const isProduction = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    maxAge: 8 * 60 * 60 * 1000, // 8 hours in milliseconds
    path: "/"
  };
}

/**
 * POST /api/auth/login
 * Validates credentials and issues HttpOnly JWT cookie
 */
export async function login(req, res, next) {
  try {
    const { username, password } = req.body || {};

    // 1. Validate required fields
    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: "Username and password are required."
      });
    }

    const cleanUsername = String(username).trim().toLowerCase();

    // 2. Query user from MongoDB
    const user = await User.findOne({ username: cleanUsername });

    // 3. Generic authentication check (prevents username enumeration)
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid username or password."
      });
    }

    // 4. Verify password
    const isPasswordValid = await user.comparePassword(String(password));
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Invalid username or password."
      });
    }

    // 5. Check if user is active
    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: "Account has been deactivated. Please contact your administrator."
      });
    }

    // 6. Generate signed JWT with minimal identity payload
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      console.error("❌ CRITICAL: JWT_SECRET environment variable is missing.");
      return res.status(500).json({ success: false, message: "Authentication service misconfigured." });
    }

    const token = jwt.sign(
      {
        id: user._id.toString(),
        role: user.role
      },
      jwtSecret,
      {
        expiresIn: process.env.JWT_EXPIRES_IN || "8h"
      }
    );

    // 7. Store JWT in secure HttpOnly cookie
    res.cookie(COOKIE_NAME, token, getAuthCookieOptions());

    // 8. Return user profile without any sensitive fields
    res.status(200).json({
      success: true,
      message: "Signed in successfully.",
      data: {
        id: user._id.toString(),
        username: user.username,
        role: user.role
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/auth/logout
 * Clears HttpOnly authentication cookie
 */
export async function logout(req, res, next) {
  try {
    const isProduction = process.env.NODE_ENV === "production";
    res.clearCookie(COOKIE_NAME, {
      httpOnly: true,
      secure: isProduction,
      sameSite: "lax",
      path: "/"
    });

    res.status(200).json({
      success: true,
      message: "Logged out successfully."
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/auth/me
 * Returns the currently authenticated user's profile
 */
export async function getMe(req, res, next) {
  try {
    // req.user was attached by requireAuth middleware
    res.status(200).json({
      success: true,
      data: req.user
    });
  } catch (error) {
    next(error);
  }
}

