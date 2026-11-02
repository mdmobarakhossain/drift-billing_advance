// backend/scripts/createAdmin.js
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "..", ".env") });
dotenv.config();

import connectDB from "../config/database.js";
import User from "../models/User.js";

async function createAdmin() {
  const username = (process.argv[2] || process.env.ADMIN_USERNAME || "").trim().toLowerCase();
  const password = process.argv[3] || process.env.ADMIN_PASSWORD;

  if (!username) {
    console.error("❌ Error: Admin username is required. Set ADMIN_USERNAME in .env or pass as argument: node createAdmin.js <username> <password>");
    process.exit(1);
  }

  if (!password || password.length < 8) {
    console.error("❌ Error: Admin password is required and must be at least 8 characters long.");
    process.exit(1);
  }

  const connected = await connectDB();
  if (!connected) {
    console.error("❌ Database connection failed. Cannot seed admin.");
    process.exit(1);
  }

  try {
    const existing = await User.findOne({ username });

    if (existing) {
      console.log(`ℹ️ User "${username}" already exists. Updating password and ensuring Admin role...`);
      existing.passwordHash = await User.hashPassword(password);
      existing.role = "Admin";
      existing.isActive = true;
      await existing.save();
      console.log(`✅ Admin account "${username}" updated successfully!`);
    } else {
      const passwordHash = await User.hashPassword(password);
      const newAdmin = await User.create({
        username,
        passwordHash,
        role: "Admin",
        isActive: true
      });
      console.log(`✅ Admin account "${newAdmin.username}" created successfully with role: ${newAdmin.role}!`);
    }
  } catch (err) {
    console.error("❌ Failed to create admin account:", err.message);
  } finally {
    await mongoose.disconnect();
    console.log("Database disconnected. Seed process complete.");
    process.exit(0);
  }
}

createAdmin();

