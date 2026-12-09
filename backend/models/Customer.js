// backend/models/Customer.js
import crypto from "node:crypto";
import { listRows, insertRow, updateRow } from "../config/sheetsDB.js";
import { GSTIN_REGEX, STATE_CODE_REGEX } from "./GSTSettings.js";

const SHEET = "Customers";
const REG_TYPES = ["Unregistered", "Regular", "Composition"];
const PIN_REGEX = /^[0-9]{6}$/;

function toBool(val) {
  return val === true || val === "true" || val === "TRUE";
}

function fromSheetRow(row) {
  if (!row) return null;
  return {
    id: String(row.Customer_ID || ""),
    name: String(row.Customer_Name || "").trim(),
    businessName: String(row.Business_Name || "").trim(),
    phone: String(row.Phone || "").trim(),
    email: String(row.Email || "").trim(),
    carNo: String(row.Car_Number || "").trim().toUpperCase(),
    gstin: String(row.GSTIN || "").trim().toUpperCase(),
    registrationType: String(row.Registration_Type || "Unregistered"),
    billingAddress: String(row.Billing_Address || "").trim(),
    shippingAddress: String(row.Shipping_Address || "").trim(),
    state: String(row.State || "").trim(),
    stateCode: String(row.State_Code || "").trim(),
    pinCode: String(row.PIN_Code || "").trim(),
    notes: String(row.Notes || "").trim(),
    isActive: row.Is_Active === "" || row.Is_Active === undefined ? true : toBool(row.Is_Active),
    createdAt: String(row.Created_At || ""),
    updatedAt: String(row.Updated_At || "")
  };
}

export function validateCustomer(input = {}, existing = null) {
  const errors = [];
  const name = String(input.name ?? existing?.name ?? "").trim();
  const businessName = String(input.businessName ?? existing?.businessName ?? "").trim();
  const phone = String(input.phone ?? existing?.phone ?? "").trim();
  const email = String(input.email ?? existing?.email ?? "").trim();
  const carNo = String(input.carNo ?? existing?.carNo ?? "").trim().toUpperCase();
  const gstin = String(input.gstin ?? existing?.gstin ?? "").trim().toUpperCase();
  const registrationType = String(input.registrationType ?? existing?.registrationType ?? "Unregistered").trim();
  const billingAddress = String(input.billingAddress ?? existing?.billingAddress ?? "").trim();
  const shippingAddress = String(input.shippingAddress ?? existing?.shippingAddress ?? "").trim();
  const state = String(input.state ?? existing?.state ?? "").trim();
  const stateCodeRaw = String(input.stateCode ?? existing?.stateCode ?? "").trim();
  const stateCode = stateCodeRaw ? stateCodeRaw.padStart(2, "0") : "";
  const pinCode = String(input.pinCode ?? existing?.pinCode ?? "").trim();
  const notes = String(input.notes ?? existing?.notes ?? "").trim();
  const isActive = input.isActive !== undefined ? Boolean(input.isActive) : existing?.isActive ?? true;

  if (!name) errors.push("Customer name is required");
  if (!REG_TYPES.includes(registrationType)) {
    errors.push(`Registration type must be one of: ${REG_TYPES.join(", ")}`);
  }
  if (gstin && !GSTIN_REGEX.test(gstin)) {
    errors.push("Invalid 15-character Indian GSTIN format (structure checked; not government-verified)");
  }
  if (stateCode && !STATE_CODE_REGEX.test(stateCode)) {
    errors.push("State code must be 2 digits");
  }
  if (gstin && stateCode && gstin.slice(0, 2) !== stateCode) {
    errors.push(`GSTIN state prefix (${gstin.slice(0, 2)}) must match State Code (${stateCode})`);
  }
  if (pinCode && !PIN_REGEX.test(pinCode)) {
    errors.push("PIN code must be 6 digits");
  }

  return {
    valid: errors.length === 0,
    errors,
    data: {
      name,
      businessName,
      phone,
      email,
      carNo,
      gstin,
      registrationType,
      billingAddress,
      shippingAddress,
      state,
      stateCode,
      pinCode,
      notes,
      isActive
    }
  };
}

export const Customer = {
  async findAll() {
    const rows = await listRows(SHEET);
    return rows.map(fromSheetRow).sort((a, b) => a.name.localeCompare(b.name));
  },

  async findById(id) {
    const rows = await listRows(SHEET);
    const match = rows.find(r => String(r.Customer_ID) === String(id));
    return fromSheetRow(match);
  },

  async create(input) {
    const check = validateCustomer(input);
    if (!check.valid) {
      const err = new Error(check.errors.join("; "));
      err.statusCode = 400;
      throw err;
    }

    const existingList = await this.findAll();
    if (check.data.gstin && existingList.some(c => c.gstin === check.data.gstin)) {
      const err = new Error(`A customer with GSTIN ${check.data.gstin} already exists`);
      err.statusCode = 409;
      throw err;
    }
    if (check.data.phone && existingList.some(c => c.phone === check.data.phone && c.name.toLowerCase() === check.data.name.toLowerCase())) {
      const err = new Error(`Customer "${check.data.name}" with phone ${check.data.phone} already exists`);
      err.statusCode = 409;
      throw err;
    }

    const now = new Date().toISOString();
    const row = {
      Customer_ID: crypto.randomUUID(),
      Customer_Name: check.data.name,
      Business_Name: check.data.businessName,
      Phone: check.data.phone,
      Email: check.data.email,
      Car_Number: check.data.carNo,
      GSTIN: check.data.gstin,
      Registration_Type: check.data.registrationType,
      Billing_Address: check.data.billingAddress,
      Shipping_Address: check.data.shippingAddress,
      State: check.data.state,
      State_Code: check.data.stateCode,
      PIN_Code: check.data.pinCode,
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

    const check = validateCustomer(input, existing);
    if (!check.valid) {
      const err = new Error(check.errors.join("; "));
      err.statusCode = 400;
      throw err;
    }

    if (check.data.gstin) {
      const existingList = await this.findAll();
      if (existingList.some(c => c.id !== id && c.gstin === check.data.gstin)) {
        const err = new Error(`Another customer with GSTIN ${check.data.gstin} already exists`);
        err.statusCode = 409;
        throw err;
      }
    }

    const now = new Date().toISOString();
    const row = {
      Customer_ID: existing.id,
      Customer_Name: check.data.name,
      Business_Name: check.data.businessName,
      Phone: check.data.phone,
      Email: check.data.email,
      Car_Number: check.data.carNo,
      GSTIN: check.data.gstin,
      Registration_Type: check.data.registrationType,
      Billing_Address: check.data.billingAddress,
      Shipping_Address: check.data.shippingAddress,
      State: check.data.state,
      State_Code: check.data.stateCode,
      PIN_Code: check.data.pinCode,
      Notes: check.data.notes,
      Is_Active: check.data.isActive,
      Created_At: existing.createdAt,
      Updated_At: now
    };

    await updateRow(SHEET, "Customer_ID", existing.id, row);
    return fromSheetRow(row);
  }
};

export default Customer;
