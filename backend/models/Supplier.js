// backend/models/Supplier.js
import crypto from "node:crypto";
import { listRows, insertRow, updateRow } from "../config/sheetsDB.js";
import { GSTIN_REGEX, STATE_CODE_REGEX } from "./GSTSettings.js";

const SHEET = "Suppliers";

function toBool(val) {
  return val === true || val === "true" || val === "TRUE";
}

function fromSheetRow(row) {
  if (!row) return null;
  return {
    id: String(row.Supplier_ID || ""),
    legalName: String(row.Legal_Name || "").trim(),
    tradeName: String(row.Trade_Name || "").trim(),
    contactPerson: String(row.Contact_Person || "").trim(),
    phone: String(row.Phone || "").trim(),
    email: String(row.Email || "").trim(),
    gstin: String(row.GSTIN || "").trim().toUpperCase(),
    address: String(row.Address || "").trim(),
    state: String(row.State || "").trim(),
    stateCode: String(row.State_Code || "").trim(),
    bankDetails: String(row.Bank_Details || "").trim(),
    notes: String(row.Notes || "").trim(),
    isActive: row.Is_Active === "" || row.Is_Active === undefined ? true : toBool(row.Is_Active),
    createdAt: String(row.Created_At || ""),
    updatedAt: String(row.Updated_At || "")
  };
}

export function validateSupplier(input = {}, existing = null) {
  const errors = [];
  const legalName = String(input.legalName ?? existing?.legalName ?? "").trim();
  const tradeName = String(input.tradeName ?? existing?.tradeName ?? "").trim();
  const contactPerson = String(input.contactPerson ?? existing?.contactPerson ?? "").trim();
  const phone = String(input.phone ?? existing?.phone ?? "").trim();
  const email = String(input.email ?? existing?.email ?? "").trim();
  const gstin = String(input.gstin ?? existing?.gstin ?? "").trim().toUpperCase();
  const address = String(input.address ?? existing?.address ?? "").trim();
  const state = String(input.state ?? existing?.state ?? "").trim();
  const stateCodeRaw = String(input.stateCode ?? existing?.stateCode ?? "").trim();
  const stateCode = stateCodeRaw ? stateCodeRaw.padStart(2, "0") : "";
  const bankDetails = String(input.bankDetails ?? existing?.bankDetails ?? "").trim();
  const notes = String(input.notes ?? existing?.notes ?? "").trim();
  const isActive = input.isActive !== undefined ? Boolean(input.isActive) : existing?.isActive ?? true;

  if (!legalName) errors.push("Supplier legal business name is required");
  if (gstin && !GSTIN_REGEX.test(gstin)) {
    errors.push("Invalid 15-character Indian GSTIN format");
  }
  if (stateCode && !STATE_CODE_REGEX.test(stateCode)) {
    errors.push("State code must be 2 digits");
  }
  if (gstin && stateCode && gstin.slice(0, 2) !== stateCode) {
    errors.push(`GSTIN state prefix (${gstin.slice(0, 2)}) must match State Code (${stateCode})`);
  }

  return {
    valid: errors.length === 0,
    errors,
    data: {
      legalName,
      tradeName,
      contactPerson,
      phone,
      email,
      gstin,
      address,
      state,
      stateCode,
      bankDetails,
      notes,
      isActive
    }
  };
}

export const Supplier = {
  async findAll() {
    const rows = await listRows(SHEET);
    return rows.map(fromSheetRow).sort((a, b) => a.legalName.localeCompare(b.legalName));
  },

  async findById(id) {
    const rows = await listRows(SHEET);
    const match = rows.find(r => String(r.Supplier_ID) === String(id));
    return fromSheetRow(match);
  },

  async create(input) {
    const check = validateSupplier(input);
    if (!check.valid) {
      const err = new Error(check.errors.join("; "));
      err.statusCode = 400;
      throw err;
    }

    const existingList = await this.findAll();
    if (check.data.gstin && existingList.some(s => s.gstin === check.data.gstin)) {
      const err = new Error(`A supplier with GSTIN ${check.data.gstin} already exists`);
      err.statusCode = 409;
      throw err;
    }

    const now = new Date().toISOString();
    const row = {
      Supplier_ID: crypto.randomUUID(),
      Legal_Name: check.data.legalName,
      Trade_Name: check.data.tradeName,
      Contact_Person: check.data.contactPerson,
      Phone: check.data.phone,
      Email: check.data.email,
      GSTIN: check.data.gstin,
      Address: check.data.address,
      State: check.data.state,
      State_Code: check.data.stateCode,
      Bank_Details: check.data.bankDetails,
      Notes: check.data.notes,
      Is_Active: check.data.isActive,
      Created_At: now,
      Updated_At: now
    };

    await insertRow(SHEET, row);
    return fromSheetRow(row);
  },

  async updateById(id, input) {
    const existing = await this.findById(id);
    if (!existing) return null;

    const check = validateSupplier(input, existing);
    if (!check.valid) {
      const err = new Error(check.errors.join("; "));
      err.statusCode = 400;
      throw err;
    }

    if (check.data.gstin) {
      const existingList = await this.findAll();
      if (existingList.some(s => s.id !== id && s.gstin === check.data.gstin)) {
        const err = new Error(`Another supplier with GSTIN ${check.data.gstin} already exists`);
        err.statusCode = 409;
        throw err;
      }
    }

    const now = new Date().toISOString();
    const row = {
      Supplier_ID: existing.id,
      Legal_Name: check.data.legalName,
      Trade_Name: check.data.tradeName,
      Contact_Person: check.data.contactPerson,
      Phone: check.data.phone,
      Email: check.data.email,
      GSTIN: check.data.gstin,
      Address: check.data.address,
      State: check.data.state,
      State_Code: check.data.stateCode,
      Bank_Details: check.data.bankDetails,
      Notes: check.data.notes,
      Is_Active: check.data.isActive,
      Created_At: existing.createdAt,
      Updated_At: now
    };

    await updateRow(SHEET, "Supplier_ID", existing.id, row);
    return fromSheetRow(row);
  }
};

export default Supplier;
