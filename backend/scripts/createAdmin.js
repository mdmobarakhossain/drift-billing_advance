// backend/scripts/createAdmin.js
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "..", ".env") });
dotenv.config();

import { initSheets } from "../config/sheetsDB.js";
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

  try {
    await initSheets();
    const existing = await User.findByUsername(username);
    const passwordHash = await User.hashPassword(password);

    if (existing) {
      console.log(`ℹ️ User "${username}" already exists. Updating password and ensuring Admin role...`);
      await User.updateById(existing.id, {
        passwordHash,
        role: "Admin",
        isActive: true
      });
      console.log(`✅ Admin account "${username}" updated successfully in Google Sheets!`);
    } else {
      const newAdmin = await User.create({
        username,
        passwordHash,
        role: "Admin",
        isActive: true
      });
      console.log(`✅ Admin account "${newAdmin.username}" created successfully in Google Sheets with role: ${newAdmin.role}!`);
    }
    process.exit(0);
  } catch (err) {
    console.error("❌ Failed to create admin account:", err.message);
    process.exit(1);
  }
}

createAdmin();
