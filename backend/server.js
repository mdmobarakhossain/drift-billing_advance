// backend/server.js - Express backend with MongoDB Atlas integration and static frontend serving
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";

import { initSheets } from "./config/sheetsDB.js";
import authRouter from "./routes/authRoutes.js";
import billsRouter from "./routes/bills.js";
import productsRouter from "./routes/products.js";
import shopProfileRouter from "./routes/shopProfile.js";
import countersRouter from "./routes/counters.js";
import settingsRouter from "./routes/settings.js";
import gstRouter from "./routes/gstRoutes.js";
import gstInvoicesRouter from "./routes/gstInvoicesRoutes.js";
import { customersRouter, suppliersRouter } from "./routes/partiesRoutes.js";
import purchasesRouter from "./routes/purchasesRoutes.js";
import requireAuth from "./middleware/requireAuth.js";
import errorHandler from "./middleware/errorHandler.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load environment variables from backend/.env (or root fallback)
dotenv.config({ path: path.join(__dirname, ".env") });
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const frontendPath = path.resolve(__dirname, "..", "frontend");

// Trust Render / reverse-proxy headers (X-Forwarded-For, X-Forwarded-Proto)
// Required for express-rate-limit and secure HttpOnly cookies in production
app.set("trust proxy", 1);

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
app.use("/api/gst", requireAuth, gstRouter);
app.use("/api/gst/invoices", requireAuth, gstInvoicesRouter);
app.use("/api/customers", requireAuth, customersRouter);
app.use("/api/suppliers", requireAuth, suppliersRouter);
app.use("/api/purchases", requireAuth, purchasesRouter);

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
async function startServer() {
  const requiredEnv = ["GOOGLE_SHEETS_WEBAPP_URL", "GOOGLE_SHEETS_SECRET", "JWT_SECRET"];
  const missingEnv = requiredEnv.filter(k => !process.env[k]);
  if (missingEnv.length) {
    console.error(`❌ Missing required environment variables: ${missingEnv.join(", ")}`);
    process.exit(1);
  }

  try {
    await initSheets();
  } catch (err) {
    console.warn("⚠️ Initial Google Sheets check failed (will retry on requests):", err.message);
  }

  const server = app.listen(PORT, () => {
    console.log(`🚀 DRIFT Billing server running at: http://localhost:${PORT}`);
  });
  server.on("error", err => {
    if (err.code === "EADDRINUSE") {
      console.error(`❌ Port ${PORT} is already in use. Close the existing server or change PORT in backend/.env.`);
    } else {
      console.error("❌ Server error:", err);
    }
    process.exit(1);
  });
}

startServer();

export default app;
