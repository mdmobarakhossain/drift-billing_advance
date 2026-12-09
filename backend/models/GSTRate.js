// backend/models/GSTRate.js
import crypto from "node:crypto";
import { listRows, insertRow, updateRow } from "../config/sheetsDB.js";

const SHEET = "GST_Rates";

export const TAX_CATEGORIES = ["Taxable", "Exempt", "Nil", "Zero", "Non-GST"];

const ILLUSTRATIVE_PRESETS = [
  {
    Rate_Name: "0% Exempt",
    Total_GST_Rate: 0,
    CGST_Rate: 0,
    SGST_Rate: 0,
    IGST_Rate: 0,
    Tax_Category: "Exempt",
    Effective_From: "2026-04-01",
    Effective_To: "",
    Is_Active: true
  },
  {
    Rate_Name: "5% GST",
    Total_GST_Rate: 5,
    CGST_Rate: 2.5,
    SGST_Rate: 2.5,
    IGST_Rate: 5,
    Tax_Category: "Taxable",
    Effective_From: "2026-04-01",
    Effective_To: "",
    Is_Active: true
  },
  {
    Rate_Name: "18% GST",
    Total_GST_Rate: 18,
    CGST_Rate: 9,
    SGST_Rate: 9,
    IGST_Rate: 18,
    Tax_Category: "Taxable",
    Effective_From: "2026-04-01",
    Effective_To: "",
    Is_Active: true
  },
  {
    Rate_Name: "40% GST (Verify Before Production)",
    Total_GST_Rate: 40,
    CGST_Rate: 20,
    SGST_Rate: 20,
    IGST_Rate: 40,
    Tax_Category: "Taxable",
    Effective_From: "2026-04-01",
    Effective_To: "",
    Is_Active: true
  }
];

function toBool(val) {
  return val === true || val === "true" || val === "TRUE";
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function fromSheetRow(row) {
  if (!row) return null;
  return {
    id: String(row.Rate_ID || ""),
    name: String(row.Rate_Name || ""),
    totalRate: Number(row.Total_GST_Rate) || 0,
    cgstRate: Number(row.CGST_Rate) || 0,
    sgstRate: Number(row.SGST_Rate) || 0,
    igstRate: Number(row.IGST_Rate) || 0,
    taxCategory: String(row.Tax_Category || "Taxable"),
    effectiveFrom: String(row.Effective_From || ""),
    effectiveTo: String(row.Effective_To || ""),
    isActive: row.Is_Active === "" || row.Is_Active === undefined ? true : toBool(row.Is_Active),
    createdAt: String(row.Created_At || ""),
    updatedAt: String(row.Updated_At || "")
  };
}

export function validateGSTRate(input = {}) {
  const errors = [];
  const name = String(input.name ?? input.Rate_Name ?? "").trim();
  const totalRate = Number(input.totalRate ?? input.Total_GST_Rate);
  const cgstRate = Number(input.cgstRate ?? input.CGST_Rate);
  const sgstRate = Number(input.sgstRate ?? input.SGST_Rate);
  const igstRate = Number(input.igstRate ?? input.IGST_Rate);
  const taxCategory = String(input.taxCategory ?? input.Tax_Category ?? "Taxable").trim();
  const effectiveFrom = String(input.effectiveFrom ?? input.Effective_From ?? "").trim();
  const effectiveTo = String(input.effectiveTo ?? input.Effective_To ?? "").trim();
  const isActive = input.isActive !== undefined ? Boolean(input.isActive) : true;

  if (!name) errors.push("Rate name is required");
  if (!TAX_CATEGORIES.includes(taxCategory)) {
    errors.push(`Tax category must be one of: ${TAX_CATEGORIES.join(", ")}`);
  }

  for (const [label, val] of [
    ["Total GST rate", totalRate],
    ["CGST rate", cgstRate],
    ["SGST rate", sgstRate],
    ["IGST rate", igstRate]
  ]) {
    if (!Number.isFinite(val) || val < 0 || val > 100) {
      errors.push(`${label} must be a number between 0 and 100`);
    }
  }

  if (errors.length === 0) {
    const tCents = Math.round(totalRate * 100);
    const cCents = Math.round(cgstRate * 100);
    const sCents = Math.round(sgstRate * 100);
    const iCents = Math.round(igstRate * 100);

    if (taxCategory === "Taxable") {
      if (cCents + sCents !== tCents) {
        errors.push(`Invalid tax combination: CGST (${cgstRate}%) + SGST (${sgstRate}%) must equal Total GST (${totalRate}%)`);
      }
      if (iCents !== tCents) {
        errors.push(`Invalid tax combination: IGST (${igstRate}%) must equal Total GST (${totalRate}%)`);
      }
      if (cCents !== sCents) {
        errors.push(`Invalid ordinary supply split: CGST (${cgstRate}%) must equal SGST (${sgstRate}%)`);
      }
    } else {
      if (tCents !== 0 || cCents !== 0 || sCents !== 0 || iCents !== 0) {
        errors.push(`${taxCategory} supplies must have 0% Total GST, CGST, SGST, and IGST`);
      }
    }
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveFrom)) {
    errors.push("Effective_From date is required in YYYY-MM-DD format");
  }
  if (effectiveTo && !/^\d{4}-\d{2}-\d{2}$/.test(effectiveTo)) {
    errors.push("Effective_To date must be in YYYY-MM-DD format");
  }
  if (effectiveFrom && effectiveTo && effectiveTo < effectiveFrom) {
    errors.push("Effective_To date cannot be earlier than Effective_From date");
  }

  return {
    valid: errors.length === 0,
    errors,
    data: {
      name,
      totalRate,
      cgstRate,
      sgstRate,
      igstRate,
      taxCategory,
      effectiveFrom,
      effectiveTo,
      isActive
    }
  };
}

export const GSTRate = {
  async findAll() {
    let rows = await listRows(SHEET);
    if (rows.length === 0) {
      const now = new Date().toISOString();
      for (const preset of ILLUSTRATIVE_PRESETS) {
        await insertRow(SHEET, {
          Rate_ID: crypto.randomUUID(),
          ...preset,
          Created_At: now,
          Updated_At: now
        });
      }
      rows = await listRows(SHEET, { bypassCache: true });
    }
    return rows.map(fromSheetRow).sort((a, b) => a.totalRate - b.totalRate);
  },

  async findById(id) {
    const rows = await listRows(SHEET);
    const match = rows.find(r => String(r.Rate_ID) === String(id));
    return fromSheetRow(match);
  },

  async create(input) {
    const check = validateGSTRate(input);
    if (!check.valid) {
      const err = new Error(check.errors.join("; "));
      err.statusCode = 400;
      throw err;
    }

    const now = new Date().toISOString();
    const row = {
      Rate_ID: crypto.randomUUID(),
      Rate_Name: check.data.name,
      Total_GST_Rate: check.data.totalRate,
      CGST_Rate: check.data.cgstRate,
      SGST_Rate: check.data.sgstRate,
      IGST_Rate: check.data.igstRate,
      Tax_Category: check.data.taxCategory,
      Effective_From: check.data.effectiveFrom,
      Effective_To: check.data.effectiveTo,
      Is_Active: check.data.isActive,
      Created_At: now,
      Updated_At: now
    };

    await insertRow(SHEET, row);
    return fromSheetRow(row);
  },

  async updateFuturePreset(id, input) {
    const existing = await this.findById(id);
    if (!existing) {
      const err = new Error("GST rate preset not found");
      err.statusCode = 404;
      throw err;
    }

    const today = todayISO();
    if (existing.effectiveFrom <= today) {
      const err = new Error(
        `Cannot edit an active or past rate preset (Effective_From: ${existing.effectiveFrom}). Only future-effective presets (> ${today}) can be edited; deactivate this preset and create a new future-effective rate instead.`
      );
      err.statusCode = 409;
      throw err;
    }

    const check = validateGSTRate({
      name: input.name ?? existing.name,
      totalRate: input.totalRate ?? existing.totalRate,
      cgstRate: input.cgstRate ?? existing.cgstRate,
      sgstRate: input.sgstRate ?? existing.sgstRate,
      igstRate: input.igstRate ?? existing.igstRate,
      taxCategory: input.taxCategory ?? existing.taxCategory,
      effectiveFrom: input.effectiveFrom ?? existing.effectiveFrom,
      effectiveTo: input.effectiveTo ?? existing.effectiveTo,
      isActive: input.isActive !== undefined ? input.isActive : existing.isActive
    });

    if (!check.valid) {
      const err = new Error(check.errors.join("; "));
      err.statusCode = 400;
      throw err;
    }

    if (check.data.effectiveFrom <= today) {
      const err = new Error(`Updated Effective_From must remain in the future (> ${today})`);
      err.statusCode = 400;
      throw err;
    }

    const now = new Date().toISOString();
    const updatedRow = {
      Rate_ID: existing.id,
      Rate_Name: check.data.name,
      Total_GST_Rate: check.data.totalRate,
      CGST_Rate: check.data.cgstRate,
      SGST_Rate: check.data.sgstRate,
      IGST_Rate: check.data.igstRate,
      Tax_Category: check.data.taxCategory,
      Effective_From: check.data.effectiveFrom,
      Effective_To: check.data.effectiveTo,
      Is_Active: check.data.isActive,
      Created_At: existing.createdAt,
      Updated_At: now
    };

    await updateRow(SHEET, "Rate_ID", existing.id, updatedRow);
    return fromSheetRow(updatedRow);
  },

  async setActive(id, isActive) {
    const existing = await this.findById(id);
    if (!existing) {
      const err = new Error("GST rate preset not found");
      err.statusCode = 404;
      throw err;
    }

    const now = new Date().toISOString();
    const updatedRow = {
      Rate_ID: existing.id,
      Is_Active: Boolean(isActive),
      Updated_At: now
    };
    await updateRow(SHEET, "Rate_ID", existing.id, updatedRow);
    return { ...existing, isActive: Boolean(isActive), updatedAt: now };
  }
};

export default GSTRate;
