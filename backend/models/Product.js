// backend/models/Product.js
import crypto from "node:crypto";
import { listRows, insertRow, updateRow, deleteRow } from "../config/sheetsDB.js";

const SHEET = "Products";
export const HSN_REGEX = /^[0-9]{4}([0-9]{2}([0-9]{2})?)?$/; // 4, 6, or 8 digits
export const PRODUCT_TAX_CATEGORIES = ["Taxable", "Exempt", "Nil", "Zero", "Non-GST"];
export const PRODUCT_PRICE_TYPES = ["exclusive", "inclusive"];
export const PRODUCT_UNITS = ["PCS", "NOS", "SET", "PAIR", "BOX", "KG", "LTR", "MTR"];

function toBool(val) {
  return val === true || val === "true" || val === "TRUE";
}

function optNumber(val) {
  if (val === "" || val === null || val === undefined) return null;
  const n = Number(val);
  return Number.isNaN(n) ? null : n;
}

function fromSheetRow(row) {
  if (!row) return null;
  const id = String(row.id || "");
  const cost = Number(row.cost) || 0;
  const purchasePriceRaw = optNumber(row.Purchase_Price);
  const purchasePrice = purchasePriceRaw !== null ? purchasePriceRaw : cost;
  const gstConfigured = toBool(row.GST_Configured);
  const gstRateRaw = optNumber(row.GST_Rate);

  return {
    _id: id,
    id,
    name: String(row.name || "").trim(),
    price: Number(row.price) || 0,
    cost,
    purchasePrice,
    stock: optNumber(row.stock),
    min: row.min === "" || row.min === null || row.min === undefined ? 3 : Number(row.min),
    sku: String(row.sku || "").trim(),
    unit: String(row.unit || "PCS").trim() || "PCS",
    hsnCode: String(row.HSN_Code || "").trim(),
    gstRateId: String(row.GST_Rate_ID || "").trim(),
    gstRate: gstRateRaw !== null ? gstRateRaw : 0,
    gstPriceType: String(row.GST_Price_Type || "").trim(),
    gstSellingPriceOverride: optNumber(row.GST_Selling_Price_Override),
    taxCategory: String(row.Tax_Category || "").trim(),
    gstConfigured,
    gstUpdatedAt: String(row.GST_Updated_At || ""),
    createdAt: row.createdAt || "",
    updatedAt: row.updatedAt || ""
  };
}

export function validateProductPayload(input = {}, existing = null, availableRates = []) {
  const errors = [];

  const name = String(input.name ?? existing?.name ?? "").trim();
  if (!name) errors.push("Product name is required");

  const price = Number(input.price ?? existing?.price ?? 0);
  if (!Number.isFinite(price) || price < 0) {
    errors.push("Selling price must be a valid non-negative number");
  }

  const costInput = input.cost !== undefined ? Number(input.cost) : existing?.cost ?? 0;
  const purchaseInput =
    input.purchasePrice !== undefined
      ? Number(input.purchasePrice)
      : input.cost !== undefined
        ? Number(input.cost)
        : existing?.purchasePrice ?? costInput;

  if (!Number.isFinite(costInput) || costInput < 0) {
    errors.push("Cost price must be a valid non-negative number");
  }
  if (!Number.isFinite(purchaseInput) || purchaseInput < 0) {
    errors.push("Purchase price must be a valid non-negative number");
  }

  const stockRaw = input.stock !== undefined ? input.stock : existing?.stock;
  const stock = stockRaw === null || stockRaw === "" || stockRaw === undefined ? null : Number(stockRaw);
  if (stock !== null && (!Number.isFinite(stock) || stock < 0)) {
    errors.push("Stock quantity must be blank or non-negative");
  }

  const minRaw = input.min !== undefined ? input.min : existing?.min;
  const min = minRaw === null || minRaw === "" || minRaw === undefined ? 3 : Number(minRaw);
  if (!Number.isFinite(min) || min < 0) {
    errors.push("Low-stock threshold must be a non-negative number");
  }

  const sku = String(input.sku ?? existing?.sku ?? "").trim().toUpperCase();
  const unit = String(input.unit ?? existing?.unit ?? "PCS").trim().toUpperCase() || "PCS";
  const hsnCode = String(input.hsnCode ?? existing?.hsnCode ?? "").trim();

  if (hsnCode && !HSN_REGEX.test(hsnCode)) {
    errors.push("HSN/SAC code must be 4, 6, or 8 digits (e.g., 8708 or 87089900)");
  }

  const gstSellingPriceOverrideRaw =
    input.gstSellingPriceOverride !== undefined
      ? input.gstSellingPriceOverride
      : existing?.gstSellingPriceOverride;
  const gstSellingPriceOverride =
    gstSellingPriceOverrideRaw === null ||
    gstSellingPriceOverrideRaw === "" ||
    gstSellingPriceOverrideRaw === undefined
      ? null
      : Number(gstSellingPriceOverrideRaw);

  if (
    gstSellingPriceOverride !== null &&
    (!Number.isFinite(gstSellingPriceOverride) || gstSellingPriceOverride < 0)
  ) {
    errors.push("GST selling price override must be a valid non-negative number");
  }

  let gstRateId = String(input.gstRateId ?? existing?.gstRateId ?? "").trim();
  let gstRate = Number(input.gstRate ?? existing?.gstRate ?? 0);
  let taxCategory = String(input.taxCategory ?? existing?.taxCategory ?? "").trim();
  let gstPriceType = String(input.gstPriceType ?? existing?.gstPriceType ?? "").trim().toLowerCase();

  // If a GST Rate Preset ID is referenced, validate and sync from preset
  if (gstRateId && Array.isArray(availableRates) && availableRates.length > 0) {
    const preset = availableRates.find(r => r.id === gstRateId);
    if (!preset) {
      errors.push(`Referenced GST rate preset (${gstRateId}) was not found`);
    } else {
      gstRate = Number(preset.totalRate);
      if (!taxCategory) taxCategory = preset.taxCategory;
      if (taxCategory !== preset.taxCategory) {
        errors.push(`Tax category (${taxCategory}) does not match selected preset category (${preset.taxCategory})`);
      }
    }
  }

  const hasAnyGstConfig = Boolean(gstRateId || taxCategory || gstPriceType);

  if (hasAnyGstConfig) {
    if (!taxCategory || !PRODUCT_TAX_CATEGORIES.includes(taxCategory)) {
      errors.push(`Tax category must be one of: ${PRODUCT_TAX_CATEGORIES.join(", ")}`);
    }
    if (!gstPriceType || !PRODUCT_PRICE_TYPES.includes(gstPriceType)) {
      errors.push("GST price type must be 'exclusive' or 'inclusive'");
    }
    if (!Number.isFinite(gstRate) || gstRate < 0 || gstRate > 100) {
      errors.push("GST rate must be between 0 and 100");
    }
    if (taxCategory && taxCategory !== "Taxable" && Math.round(gstRate * 100) !== 0) {
      errors.push(`${taxCategory} products must have 0% GST rate`);
    }
  }

  const gstConfigured = Boolean(
    hasAnyGstConfig &&
      errors.length === 0 &&
      PRODUCT_TAX_CATEGORIES.includes(taxCategory) &&
      PRODUCT_PRICE_TYPES.includes(gstPriceType)
  );

  return {
    valid: errors.length === 0,
    errors,
    data: {
      name,
      price,
      cost: costInput,
      purchasePrice: purchaseInput,
      stock,
      min,
      sku,
      unit,
      hsnCode,
      gstRateId,
      gstRate: hasAnyGstConfig ? gstRate : 0,
      gstPriceType,
      gstSellingPriceOverride,
      taxCategory,
      gstConfigured
    }
  };
}

function toSheetRow(validatedData, existing = null) {
  const now = new Date().toISOString();
  const id = existing?.id || validatedData.id || crypto.randomUUID();
  const gstChanged =
    !existing ||
    validatedData.hsnCode !== existing.hsnCode ||
    validatedData.gstRateId !== existing.gstRateId ||
    validatedData.gstRate !== existing.gstRate ||
    validatedData.gstPriceType !== existing.gstPriceType ||
    validatedData.gstSellingPriceOverride !== existing.gstSellingPriceOverride ||
    validatedData.taxCategory !== existing.taxCategory ||
    validatedData.gstConfigured !== existing.gstConfigured;

  return {
    id,
    name: validatedData.name,
    price: validatedData.price,
    cost: validatedData.cost,
    stock: validatedData.stock === null ? "" : validatedData.stock,
    min: validatedData.min,
    sku: validatedData.sku || "",
    unit: validatedData.unit || "PCS",
    HSN_Code: validatedData.hsnCode || "",
    Purchase_Price: validatedData.purchasePrice,
    GST_Rate_ID: validatedData.gstRateId || "",
    GST_Rate: validatedData.gstConfigured ? validatedData.gstRate : "",
    GST_Price_Type: validatedData.gstPriceType || "",
    GST_Selling_Price_Override:
      validatedData.gstSellingPriceOverride === null ? "" : validatedData.gstSellingPriceOverride,
    Tax_Category: validatedData.taxCategory || "",
    GST_Configured: validatedData.gstConfigured,
    GST_Updated_At: gstChanged && validatedData.gstConfigured ? now : existing?.gstUpdatedAt || "",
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

  async create(data, availableRates = []) {
    const check = validateProductPayload(data, null, availableRates);
    if (!check.valid) {
      const err = new Error(check.errors.join("; "));
      err.statusCode = 400;
      throw err;
    }
    const row = toSheetRow({ ...check.data, id: data.id });
    await insertRow(SHEET, row);
    return fromSheetRow(row);
  },

  async updateById(id, data, availableRates = []) {
    const existing = await this.findById(id);
    if (!existing) return null;
    const check = validateProductPayload(data, existing, availableRates);
    if (!check.valid) {
      const err = new Error(check.errors.join("; "));
      err.statusCode = 400;
      throw err;
    }
    const row = toSheetRow(check.data, existing);
    await updateRow(SHEET, "id", existing.id, row);
    return fromSheetRow(row);
  },

  async adjustStockByName(nameKey, diff) {
    const rows = await listRows(SHEET);
    const match = rows.find(
      r =>
        String(r.name || "").trim().toLowerCase() === nameKey &&
        r.stock !== "" &&
        r.stock !== null &&
        r.stock !== undefined
    );
    if (!match) return null;
    const current = fromSheetRow(match);
    if (current.stock === null) return null;
    const newStock = current.stock + diff;
    const now = new Date().toISOString();
    await updateRow(SHEET, "id", current.id, { stock: newStock, updatedAt: now });
    return { ...current, stock: newStock, updatedAt: now };
  },

  async deleteById(id) {
    const existing = await this.findById(id);
    if (!existing) return null;
    await deleteRow(SHEET, "id", existing.id);
    return existing;
  }
};

export default Product;
