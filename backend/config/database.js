// backend/config/database.js
import mongoose from "mongoose";
import dns from "node:dns";

// Configure reliable DNS servers (Google & Cloudflare) to prevent querySrv ECONNREFUSED
// when local router/ISP DNS fails to resolve MongoDB Atlas SRV records
try {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
} catch (e) {
  // Ignore in environments where setting custom DNS servers is restricted
}

/**
 * Connect to MongoDB Atlas
 */
export async function connectDB() {
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.DATABASE_NAME || "drift_billing";

  if (!uri || uri.includes("<DB_USERNAME>") || uri.includes("<DB_PASSWORD>")) {
    console.warn("⚠️ Warning: MONGODB_URI contains placeholder credentials or is not set in .env.");
    console.warn("Please update your .env file with your MongoDB Atlas credentials.");
    return false;
  }

  try {
    const conn = await mongoose.connect(uri, {
      dbName: dbName,
      serverSelectionTimeoutMS: 8000,
      autoIndex: true
    });

    // Safely sanitize host info without exposing credentials
    const host = conn.connection.host;
    console.log(`✅ MongoDB Atlas Connected: ${host} | Database: ${dbName}`);
    return true;
  } catch (error) {
    console.error("❌ MongoDB Atlas Connection Error:", error.message);
    return false;
  }
}

export default connectDB;

