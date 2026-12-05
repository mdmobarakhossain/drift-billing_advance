// backend/models/Counter.js
import { listRows, upsertRow } from "../config/sheetsDB.js";

const SHEET = "Counters";

function fromSheetRow(row) {
  if (!row) return null;
  return {
    name: String(row.name || "bill"),
    seq: Number(row.seq) || 0,
    prefix: String(row.prefix || "DRF"),
    createdAt: row.createdAt || "",
    updatedAt: row.updatedAt || ""
  };
}

export const Counter = {
  async findByName(name = "bill") {
    const rows = await listRows(SHEET);
    const match = rows.find(r => String(r.name) === String(name));
    return fromSheetRow(match);
  },

  async setCounter(name = "bill", seq = 0, prefix = "DRF") {
    const existing = await this.findByName(name);
    const now = new Date().toISOString();
    const row = {
      name,
      seq: Number(seq) || 0,
      prefix: prefix || existing?.prefix || "DRF",
      createdAt: existing?.createdAt || now,
      updatedAt: now
    };
    await upsertRow(SHEET, "name", name, row);
    return fromSheetRow(row);
  },

  async increment(name = "bill", prefix = "DRF") {
    const rows = await listRows(SHEET, { bypassCache: true });
    const match = rows.find(r => String(r.name) === String(name));
    const existing = fromSheetRow(match);
    const nextSeq = (existing?.seq || 0) + 1;
    return this.setCounter(name, nextSeq, prefix || existing?.prefix || "DRF");
  },

  async ensureMinSeq(name = "bill", minSeq = 0, prefix = "DRF") {
    const existing = await this.findByName(name);
    if (!existing || existing.seq < minSeq) {
      return this.setCounter(name, minSeq, prefix || existing?.prefix || "DRF");
    }
    return existing;
  }
};

export default Counter;
