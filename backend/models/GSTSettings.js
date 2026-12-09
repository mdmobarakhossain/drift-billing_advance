// backend/models/GSTSettings.js
import { listRows, upsertRow } from "../config/sheetsDB.js";

const SHEET = "GST_Settings";

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export const STATE_CODE_REGEX = /^[0-9]{2}$/;
export const REGISTRATION_TYPES = ["Regular", "Composition", "Unregistered"];
export const PRICE_TYPES = ["exclusive", "inclusive"];
export const ROUND_OFF_MODES = ["nearest", "up", "down", "none"];

export const DEFAULT_GST_SETTINGS = {
  gstEnabled: false,
  legalName: "",
  tradeName: "DRIFT",
  gstin: "",
  registrationType: "Regular",
  businessAddress: "Jodthbhim, Newtown, Baligari, West Bengal - 700160",
  state: "West Bengal",
  stateCode: "19",
  defaultGstRateId: "",
  defaultPriceType: "exclusive",
  gstInvoicePrefix: "GST",
  financialYear: "26-27",
  defaultPaymentTerms: "Due on Receipt",
  roundOffMode: "nearest"
};

function parseSettingValue(val) {
  if (val === undefined || val === null || val === "") return null;
  if (typeof val !== "string") return val;
  if (val === "true") return true;
  if (val === "false") return false;
  try {
    return JSON.parse(val);
  } catch {
    return val;
  }
}

export function validateGSTSettings(input = {}) {
  const errors = [];
  const merged = { ...DEFAULT_GST_SETTINGS, ...input };

  merged.gstEnabled = Boolean(merged.gstEnabled);
  merged.legalName = String(merged.legalName || "").trim();
  merged.tradeName = String(merged.tradeName || "").trim();
  merged.gstin = String(merged.gstin || "").trim().toUpperCase();
  merged.registrationType = String(merged.registrationType || "Regular").trim();
  merged.businessAddress = String(merged.businessAddress || "").trim();
  merged.state = String(merged.state || "").trim();
  merged.stateCode = String(merged.stateCode || "").trim().padStart(2, "0");
  merged.defaultGstRateId = String(merged.defaultGstRateId || "").trim();
  merged.defaultPriceType = String(merged.defaultPriceType || "exclusive").toLowerCase();
  merged.gstInvoicePrefix = String(merged.gstInvoicePrefix || "GST")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "");
  merged.financialYear = String(merged.financialYear || "26-27").trim();
  merged.defaultPaymentTerms = String(merged.defaultPaymentTerms || "").trim();
  merged.roundOffMode = String(merged.roundOffMode || "nearest").toLowerCase();

  if (!REGISTRATION_TYPES.includes(merged.registrationType)) {
    errors.push(`Registration type must be one of: ${REGISTRATION_TYPES.join(", ")}`);
  }
  if (!PRICE_TYPES.includes(merged.defaultPriceType)) {
    errors.push("Default price type must be 'exclusive' or 'inclusive'");
  }
  if (!ROUND_OFF_MODES.includes(merged.roundOffMode)) {
    errors.push(`Round-off mode must be one of: ${ROUND_OFF_MODES.join(", ")}`);
  }
  if (merged.gstin && !GSTIN_REGEX.test(merged.gstin)) {
    errors.push("Invalid 15-character Indian GSTIN format (e.g., 19ABCDE1234F1Z5)");
  }
  if (merged.stateCode && !STATE_CODE_REGEX.test(merged.stateCode)) {
    errors.push("State code must be a 2-digit number (e.g., 19)");
  }
  if (merged.gstin && merged.stateCode && merged.gstin.slice(0, 2) !== merged.stateCode) {
    errors.push(`GSTIN state prefix (${merged.gstin.slice(0, 2)}) must match State Code (${merged.stateCode})`);
  }
  if (!merged.gstInvoicePrefix || merged.gstInvoicePrefix.length > 12) {
    errors.push("GST invoice prefix must be 1 to 12 alphanumeric characters");
  }
  if (!/^[0-9]{2}-[0-9]{2}$/.test(merged.financialYear)) {
    errors.push("Financial year must be in YY-YY format (e.g., 26-27)");
  }
  if (merged.gstEnabled && merged.registrationType !== "Unregistered") {
    if (!merged.legalName) errors.push("Legal business name is required when GST billing is enabled");
    if (!merged.gstin) errors.push("GSTIN is required when GST billing is enabled for Regular/Composition");
    if (!merged.state || !merged.stateCode) errors.push("Business state and state code are required");
  }

  return { valid: errors.length === 0, errors, data: merged };
}

export const GSTSettings = {
  async getAll() {
    const rows = await listRows(SHEET);
    const map = {};
    for (const r of rows) {
      if (r.Setting_Key) {
        map[String(r.Setting_Key)] = parseSettingValue(r.Setting_Value);
      }
    }

    // Initialize defaults once without overwriting any existing keys
    if (rows.length === 0) {
      await this.saveAll(DEFAULT_GST_SETTINGS, "system");
      return { ...DEFAULT_GST_SETTINGS };
    }

    return { ...DEFAULT_GST_SETTINGS, ...map };
  },

  async saveAll(settingsObj, updatedBy = "admin") {
    const existingRows = await listRows(SHEET);
    const existingKeys = new Set(existingRows.map(r => String(r.Setting_Key)));
    const now = new Date().toISOString();

    for (const [key, value] of Object.entries(settingsObj)) {
      if (!(key in DEFAULT_GST_SETTINGS)) continue;
      await upsertRow(SHEET, "Setting_Key", key, {
        Setting_Key: key,
        Setting_Value: typeof value === "string" ? value : JSON.stringify(value),
        Updated_At: now,
        Updated_By: updatedBy
      });
      existingKeys.add(key);
    }

    return this.getAll();
  }
};

export default GSTSettings;
