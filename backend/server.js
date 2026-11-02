// backend/server.js - Express backend with MongoDB Atlas integration and static frontend serving
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";

import connectDB from "./config/database.js";
import authRouter from "./routes/authRoutes.js";
import billsRouter from "./routes/bills.js";
import productsRouter from "./routes/products.js";
import shopProfileRouter from "./routes/shopProfile.js";
import countersRouter from "./routes/counters.js";
import settingsRouter from "./routes/settings.js";
import requireAuth from "./middleware/requireAuth.js";
import errorHandler from "./middleware/errorHandler.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load environment variables from backend/.env (or root fallback)
dotenv.config({ path: path.join(__dirname, ".env") });
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const frontendPath = path.resolve(__dirname, "..", "frontend");

// Connect to MongoDB Atlas
await connectDB();

// Security Headers (disabled strict CSP to allow Google Fonts, QR Code, and HTML2Canvas CDN libraries)
app.use(helmet({ contentSecurityPolicy: false }));

// Cookie Parser for HttpOnly authentication cookies
app.use(cookieParser());

// Global CORS Middleware with credentials enabled
app.use(
  cors({
    origin: true,
    credentials: true
  })
);

app.use(express.json({ limit: "15mb" })); // allows shop logo uploads
app.use(express.urlencoded({ extended: true, limit: "15mb" }));

// Public Authentication Routes
app.use("/api/auth", authRouter);

// Public Health Check Endpoint
app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    app: "DRIFT Billing & Cash Memo",
    timestamp: new Date().toISOString()
  });
});

// Protected Business API Routes (Strictly requires valid JWT session)
app.use("/api/bills", requireAuth, billsRouter);
app.use("/api/products", requireAuth, productsRouter);
app.use("/api/shop-profile", requireAuth, shopProfileRouter);
app.use("/api/counters", requireAuth, countersRouter);
app.use("/api/settings", requireAuth, settingsRouter);

// Serve frontend static assets (HTML, CSS, JS, Assets)
app.use(express.static(frontendPath));

// Send index.html for root or unknown non-API routes (Express 5 compatible)
app.use((req, res, next) => {
  if (req.method === "GET" && !req.path.startsWith("/api")) {
    return res.sendFile(path.join(frontendPath, "index.html"));
  }
  next();
});

// Global Error Handler
app.use(errorHandler);

// Start Server
app.listen(PORT, () => {
  console.log(`🚀 DRIFT Billing server running at: http://localhost:${PORT}`);
});

export default app;
