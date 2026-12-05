// backend/models/User.js
import crypto from "node:crypto";
import bcrypt from "bcrypt";
import { listRows, insertRow, updateRow } from "../config/sheetsDB.js";

const SHEET = "Users";
const USERNAME_REGEX = /^[a-zA-Z0-9_.-]+$/;

function toBool(val) {
  return val === true || val === "true" || val === "TRUE";
}

function fromSheetRow(row) {
  if (!row) return null;
  const id = String(row.id || "");
  return {
    _id: id,
    id,
    username: String(row.username || "").trim().toLowerCase(),
    passwordHash: String(row.passwordHash || ""),
    role: row.role === "Cashier" ? "Cashier" : "Admin",
    isActive: row.isActive === "" || row.isActive === undefined ? true : toBool(row.isActive),
    createdAt: row.createdAt || "",
    updatedAt: row.updatedAt || ""
  };
}

export const User = {
  async findByUsername(username) {
    const clean = String(username || "").trim().toLowerCase();
    if (!clean) return null;
    const rows = await listRows(SHEET, { bypassCache: true });
    const match = rows.find(r => String(r.username || "").trim().toLowerCase() === clean);
    return fromSheetRow(match);
  },

  async findById(id) {
    const rows = await listRows(SHEET);
    const match = rows.find(r => String(r.id) === String(id));
    return fromSheetRow(match);
  },

  async create({ username, passwordHash, role = "Admin", isActive = true }) {
    const clean = String(username || "").trim().toLowerCase();
    if (clean.length < 3 || clean.length > 40 || !USERNAME_REGEX.test(clean)) {
      throw new Error("Invalid username format (3-40 alphanumeric, _, ., - characters)");
    }

    const existing = await this.findByUsername(clean);
    if (existing) {
      throw new Error(`User "${clean}" already exists`);
    }

    const now = new Date().toISOString();
    const row = {
      id: crypto.randomUUID(),
      username: clean,
      passwordHash,
      role: role === "Cashier" ? "Cashier" : "Admin",
      isActive: Boolean(isActive),
      createdAt: now,
      updatedAt: now
    };

    await insertRow(SHEET, row);
    return fromSheetRow(row);
  },

  async updateById(id, updates) {
    const existing = await this.findById(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const row = {
      id: existing.id,
      username: existing.username,
      passwordHash: updates.passwordHash ?? existing.passwordHash,
      role: updates.role ?? existing.role,
      isActive: updates.isActive !== undefined ? Boolean(updates.isActive) : existing.isActive,
      createdAt: existing.createdAt || now,
      updatedAt: now
    };

    await updateRow(SHEET, "id", existing.id, row);
    return fromSheetRow(row);
  },

  async comparePassword(candidatePassword, passwordHash) {
    if (!candidatePassword || !passwordHash) return false;
    return bcrypt.compare(candidatePassword, passwordHash);
  },

  async hashPassword(plainPassword) {
    if (!plainPassword || typeof plainPassword !== "string") {
      throw new Error("Password must be a non-empty string");
    }
    const saltRounds = 12;
    return bcrypt.hash(plainPassword, saltRounds);
  }
};

export default User;
