// backend/models/ShopProfile.js
import { listRows, upsertRow } from "../config/sheetsDB.js";

const SHEET = "ShopProfile";
const DEFAULT_ID = "default";

const DEFAULTS = {
  id: DEFAULT_ID,
  name: "DRIFT",
  code: "DRF",
  tagline: "Car Accessories • Premium Quality • Style Your Ride",
  address: "Jodthbhim, Newtown, Baligari, West Bengal - 700160",
  phone: "+91 81588 66716",
  email: "",
  gstin: "",
  upi: "",
  brand: "#ff4d2e",
  logo: "",
  notes:
    "Thank you for shopping with Drift!\nGoods once sold are subject to store policy.\nWarranty, if any, is as per the manufacturer's terms.\nPlease keep this bill for future reference.",
  thanks: "Thank you • Drive safe • Visit again"
};

function fromSheetRow(row) {
  if (!row) return null;
  const rawPhone = String(row.phone ?? DEFAULTS.phone);
  const phone = rawPhone.startsWith("#") ? DEFAULTS.phone : rawPhone;
  return {
    id: String(row.id || DEFAULT_ID),
    name: String(row.name || DEFAULTS.name),
    code: String(row.code || DEFAULTS.code),
    tagline: String(row.tagline ?? DEFAULTS.tagline),
    address: String(row.address ?? DEFAULTS.address),
    phone,
    email: String(row.email ?? ""),
    gstin: String(row.gstin ?? ""),
    upi: String(row.upi ?? ""),
    brand: String(row.brand || DEFAULTS.brand),
    logo: String(row.logo ?? ""),
    notes: String(row.notes ?? DEFAULTS.notes),
    thanks: String(row.thanks ?? DEFAULTS.thanks),
    createdAt: row.createdAt || "",
    updatedAt: row.updatedAt || ""
  };
}

export const ShopProfile = {
  async get() {
    const rows = await listRows(SHEET);
    if (rows.length > 0) {
      // Auto-heal #ERROR! phone cell caused by unescaped '+' in Google Sheets
      if (String(rows[0].phone || "").startsWith("#")) {
        return this.save({ phone: DEFAULTS.phone });
      }
      return fromSheetRow(rows[0]);
    }
    return this.save(DEFAULTS);
  },

  async save(updateData = {}) {
    const rows = await listRows(SHEET);
    const existing = rows.length > 0 ? fromSheetRow(rows[0]) : null;
    const now = new Date().toISOString();
    const id = existing?.id || DEFAULT_ID;

    const row = {
      id,
      name: String(updateData.name ?? existing?.name ?? DEFAULTS.name).trim(),
      code: String(updateData.code ?? existing?.code ?? DEFAULTS.code).trim().toUpperCase(),
      tagline: String(updateData.tagline ?? existing?.tagline ?? DEFAULTS.tagline),
      address: String(updateData.address ?? existing?.address ?? DEFAULTS.address),
      phone: String(updateData.phone ?? existing?.phone ?? DEFAULTS.phone),
      email: String(updateData.email ?? existing?.email ?? ""),
      gstin: String(updateData.gstin ?? existing?.gstin ?? ""),
      upi: String(updateData.upi ?? existing?.upi ?? ""),
      brand: String(updateData.brand ?? existing?.brand ?? DEFAULTS.brand),
      logo: String(updateData.logo ?? existing?.logo ?? ""),
      notes: String(updateData.notes ?? existing?.notes ?? DEFAULTS.notes),
      thanks: String(updateData.thanks ?? existing?.thanks ?? DEFAULTS.thanks),
      createdAt: existing?.createdAt || now,
      updatedAt: now
    };

    await upsertRow(SHEET, "id", id, row);
    return fromSheetRow(row);
  }
};

export default ShopProfile;
