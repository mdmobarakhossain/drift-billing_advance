// backend/routes/authRoutes.js
import express from "express";
import rateLimit from "express-rate-limit";
import { login, logout, getMe } from "../controllers/authController.js";
import requireAuth from "../middleware/requireAuth.js";

const router = express.Router();

// Rate limiter for login endpoint to block automated brute-force attacks
const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes window
  max: 10, // max 10 failed/successful attempts per IP per 15 minutes
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many login attempts. Please try again after 15 minutes."
  }
});

router.post("/login", loginRateLimiter, login);
router.post("/logout", logout);
router.get("/me", requireAuth, getMe);

export default router;

