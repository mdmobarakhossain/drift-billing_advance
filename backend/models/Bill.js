// backend/models/Bill.js
import crypto from "node:crypto";
import { listRows, insertRow, updateRow, deleteRow } from "../config/sheetsDB.js";

const SHEET = "Bills";

function safeParseJSON(val, fallback) {
  if (val === undefined || val === null || val === "") return fallback;
  if (typeof val === "object") return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

function toBool(val) {
  return val === true || val === "true" || val === "TRUE";
}

function fromSheetRow(row) {
  if (!row) return null;
  const id = String(row.id || "");
  return {
    _id: id,
    id,
    billNo: String(row.billNo || ""),
    date: String(row.date || ""),
    time: String(row.time || ""),
    ts: Number(row.ts) || Date.now(),
    customer: {
      name: String(row.customerName || "Walk-in Customer"),
      phone: String(row.customerPhone || ""),
      address: String(row.customerAddress || ""),
      carNo: String(row.customerCarNo || "")
    },
    items: safeParseJSON(row.items, []),
    subtotal: Number(row.subtotal) || 0,
    discount: Number(row.discount) || 0,
    offer: Number(row.offer) || 0,
    tax: Number(row.tax) || 0,
    total: Number(row.total) || 0,
    discountRaw: safeParseJSON(row.discountRaw, { v: 0, u: "₹" }),
    taxRaw: safeParseJSON(row.taxRaw, { v: 0, u: "₹" }),
    mode: String(row.mode || "Cash"),
    paid: Number(row.paid) || 0,
    due: Number(row.due) || 0,
    payments: safeParseJSON(row.payments, []),
    promise: String(row.promise || ""),
    hasCost: toBool(row.hasCost),
    cost: Number(row.cost) || 0,
    profit: Number(row.profit) || 0,
    createdAt: row.createdAt || "",
    updatedAt: row.updatedAt || ""
  };
}

function toSheetRow(billData, existing = null) {
  const now = new Date().toISOString();
  const id = existing?.id || billData.id || crypto.randomUUID();
  const customer = billData.customer || existing?.customer || {};

  return {
    id,
    billNo: String(billData.billNo ?? existing?.billNo ?? "").trim(),
    date:
      billData.date ??
      existing?.date ??
      new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
    time:
      billData.time ??
      existing?.time ??
      new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true }),
    ts: Number(billData.ts ?? existing?.ts ?? Date.now()),
    customerName: String(customer.name || "Walk-in Customer").trim(),
    customerPhone: String(customer.phone || "").trim(),
    customerAddress: String(customer.address || "").trim(),
    customerCarNo: String(customer.carNo || "").trim().toUpperCase(),
    items: JSON.stringify(billData.items ?? existing?.items ?? []),
    subtotal: Number(billData.subtotal ?? existing?.subtotal ?? 0),
    discount: Number(billData.discount ?? existing?.discount ?? 0),
    offer: Number(billData.offer ?? existing?.offer ?? 0),
    tax: Number(billData.tax ?? existing?.tax ?? 0),
    total: Number(billData.total ?? existing?.total ?? 0),
    discountRaw: JSON.stringify(billData.discountRaw ?? existing?.discountRaw ?? { v: 0, u: "₹" }),
    taxRaw: JSON.stringify(billData.taxRaw ?? existing?.taxRaw ?? { v: 0, u: "₹" }),
    mode: String(billData.mode ?? existing?.mode ?? "Cash"),
    paid: Number(billData.paid ?? existing?.paid ?? 0),
    due: Number(billData.due ?? existing?.due ?? 0),
    payments: JSON.stringify(billData.payments ?? existing?.payments ?? []),
    promise: String(billData.promise ?? existing?.promise ?? ""),
    hasCost: Boolean(billData.hasCost ?? existing?.hasCost ?? false),
    cost: Number(billData.cost ?? existing?.cost ?? 0),
    profit: Number(billData.profit ?? existing?.profit ?? 0),
    createdAt: existing?.createdAt || now,
    updatedAt: now
  };
}

export const Bill = {
  async findAll() {
    const rows = await listRows(SHEET);
    return rows.map(fromSheetRow).sort((a, b) => b.ts - a.ts);
  },

  async findByIdOrNo(idOrNo) {
    const rows = await listRows(SHEET);
    const match = rows.find(
      r => String(r.id) === String(idOrNo) || String(r.billNo) === String(idOrNo)
    );
    return fromSheetRow(match);
  },

  async create(billData) {
    if (!Array.isArray(billData.items) || billData.items.length === 0) {
      throw new Error("Bill must contain at least one item");
    }
    const row = toSheetRow(billData);
    await insertRow(SHEET, row);
    return fromSheetRow(row);
  },

  async updateByIdOrNo(idOrNo, updateData) {
    const existing = await this.findByIdOrNo(idOrNo);
    if (!existing) return null;
    const row = toSheetRow(updateData, existing);
    await updateRow(SHEET, "id", existing.id, row);
    return fromSheetRow(row);
  },

  async deleteByIdOrNo(idOrNo) {
    const existing = await this.findByIdOrNo(idOrNo);
    if (!existing) return null;
    await deleteRow(SHEET, "id", existing.id);
    return existing;
  }
};

export default Bill;
