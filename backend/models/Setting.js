// backend/models/Setting.js
import { listRows, upsertRow } from "../config/sheetsDB.js";

const SHEET = "Settings";

function parseValue(val) {
  if (val === undefined || val === null || val === "") return null;
  if (typeof val !== "string") return val;
  try {
    return JSON.parse(val);
  } catch {
    return val;
  }
}

export const Setting = {
  async getAllMap() {
    const rows = await listRows(SHEET);
    const map = {};
    for (const row of rows) {
      if (row.key) {
        map[String(row.key)] = parseValue(row.value);
      }
    }
    return map;
  },

  async set(key, value) {
    const rows = await listRows(SHEET);
    const existing = rows.find(r => String(r.key) === String(key));
    const now = new Date().toISOString();
    const row = {
      key: String(key),
      value: JSON.stringify(value),
      createdAt: existing?.createdAt || now,
      updatedAt: now
    };
    await upsertRow(SHEET, "key", String(key), row);
    return { key: String(key), value };
  }
};

export default Setting;
