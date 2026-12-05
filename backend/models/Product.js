// backend/models/Product.js
import crypto from "node:crypto";
import { listRows, insertRow, updateRow, deleteRow } from "../config/sheetsDB.js";

const SHEET = "Products";

function fromSheetRow(row) {
  if (!row) return null;
  const id = String(row.id || "");
  const rawStock = row.stock;
  const stock =
    rawStock === "" || rawStock === null || rawStock === undefined ? null : Number(rawStock);

  return {
    _id: id,
    id,
    name: String(row.name || "").trim(),
    price: Number(row.price) || 0,
    cost: Number(row.cost) || 0,
    stock: Number.isNaN(stock) ? null : stock,
    min: row.min === "" || row.min === null || row.min === undefined ? 3 : Number(row.min),
    createdAt: row.createdAt || "",
    updatedAt: row.updatedAt || ""
  };
}

function toSheetRow(data, existing = null) {
  const now = new Date().toISOString();
  const id = existing?.id || data.id || crypto.randomUUID();
  const rawStock = data.stock !== undefined ? data.stock : existing?.stock;
  const stock = rawStock === null || rawStock === "" || rawStock === undefined ? "" : Number(rawStock);

  return {
    id,
    name: String(data.name ?? existing?.name ?? "").trim(),
    price: Number(data.price ?? existing?.price ?? 0),
    cost: Number(data.cost ?? existing?.cost ?? 0),
    stock,
    min:
      data.min === null || data.min === "" || data.min === undefined
        ? existing?.min ?? 3
        : Number(data.min),
    createdAt: existing?.createdAt || now,
    updatedAt: now
  };
}

export const Product = {
  async findAll() {
    const rows = await listRows(SHEET);
    return rows
      .map(fromSheetRow)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  },

  async findById(id) {
    const rows = await listRows(SHEET);
    const match = rows.find(r => String(r.id) === String(id));
    return fromSheetRow(match);
  },

  async create(data) {
    if (!data.name || !String(data.name).trim()) {
      throw new Error("Product name is required");
    }
    const row = toSheetRow(data);
    await insertRow(SHEET, row);
    return fromSheetRow(row);
  },

  async updateById(id, data) {
    const existing = await this.findById(id);
    if (!existing) return null;
    const row = toSheetRow(data, existing);
    await updateRow(SHEET, "id", existing.id, row);
    return fromSheetRow(row);
  },

  async adjustStockByName(nameKey, diff) {
    const rows = await listRows(SHEET);
    const match = rows.find(
      r => String(r.name || "").trim().toLowerCase() === nameKey && r.stock !== "" && r.stock !== null && r.stock !== undefined
    );
    if (!match) return null;
    const current = fromSheetRow(match);
    if (current.stock === null) return null;
    const updatedRow = toSheetRow({ stock: current.stock + diff }, current);
    await updateRow(SHEET, "id", current.id, updatedRow);
    return fromSheetRow(updatedRow);
  },

  async deleteById(id) {
    const existing = await this.findById(id);
    if (!existing) return null;
    await deleteRow(SHEET, "id", existing.id);
    return existing;
  }
};

export default Product;
