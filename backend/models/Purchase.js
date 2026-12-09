// backend/models/Purchase.js
import crypto from "node:crypto";
import { listRows, insertRow, updateRow } from "../config/sheetsDB.js";
import Supplier from "./Supplier.js";
import Counter from "./Counter.js";
import GSTSettings from "./GSTSettings.js";
import { calculateGstInvoice } from "../services/gstEngine.js";

const SHEET = "Purchases";
const ITEMS_SHEET = "Purchase_Items";
export const ITC_STATUSES = ["Under Review", "Eligible", "Partial", "Ineligible"];
export const PURCHASE_PAYMENT_STATUSES = ["Paid", "Partial", "Due"];

function safeParse(val, fallback) {
  if (!val) return fallback;
  if (typeof val === "object") return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

function fromPurchaseRow(row, items = []) {
  if (!row) return null;
  return {
    id: String(row.Purchase_ID || ""),
    purchaseNo: String(row.Purchase_No || ""),
    supplierId: String(row.Supplier_ID || ""),
    supplierSnapshot: safeParse(row.Supplier_Snapshot, {}),
    supplierInvoiceNo: String(row.Supplier_Invoice_No || ""),
    invoiceDate: String(row.Invoice_Date || ""),
    placeOfSupplyState: String(row.Place_Of_Supply_State || ""),
    placeOfSupplyCode: String(row.Place_Of_Supply_Code || ""),
    supplyNature: String(row.Supply_Nature || "intra"),
    taxableValue: Number(row.Taxable_Value) || 0,
    cgstTotal: Number(row.CGST_Total) || 0,
    sgstTotal: Number(row.SGST_Total) || 0,
    igstTotal: Number(row.IGST_Total) || 0,
    totalGst: Number(row.Total_GST) || 0,
    roundOff: Number(row.Round_Off) || 0,
    grandTotal: Number(row.Grand_Total) || 0,
    paymentStatus: String(row.Payment_Status || "Due"),
    paidAmount: Number(row.Paid_Amount) || 0,
    dueAmount: Number(row.Due_Amount) || 0,
    payments: safeParse(row.Payments, []),
    itcEligibility: String(row.ITC_Eligibility || "Under Review"),
    notes: String(row.Notes || ""),
    items,
    createdAt: String(row.Created_At || ""),
    updatedAt: String(row.Updated_At || ""),
    createdBy: String(row.Created_By || "")
  };
}

function fromItemRow(row) {
  return {
    id: String(row.Item_ID || ""),
    purchaseId: String(row.Purchase_ID || ""),
    sl: Number(row.SL) || 0,
    productId: String(row.Product_ID || ""),
    name: String(row.Product_Name || ""),
    hsnCode: String(row.HSN_Code || ""),
    qty: Number(row.Quantity) || 0,
    unit: String(row.Unit || "PCS"),
    purchasePrice: Number(row.Purchase_Price) || 0,
    discountValue: Number(row.Discount_Value) || 0,
    discountUnit: String(row.Discount_Unit || "₹"),
    gstRate: Number(row.GST_Rate) || 0,
    cgstAmount: Number(row.CGST_Amount) || 0,
    sgstAmount: Number(row.SGST_Amount) || 0,
    igstAmount: Number(row.IGST_Amount) || 0,
    taxableValue: Number(row.Taxable_Value) || 0,
    lineTotal: Number(row.Line_Total) || 0
  };
}

export const Purchase = {
  async findAll() {
    const [pRows, iRows] = await Promise.all([listRows(SHEET), listRows(ITEMS_SHEET)]);
    const itemsByPurchase = new Map();
    for (const ir of iRows) {
      const item = fromItemRow(ir);
      if (!itemsByPurchase.has(item.purchaseId)) itemsByPurchase.set(item.purchaseId, []);
      itemsByPurchase.get(item.purchaseId).push(item);
    }
    return pRows
      .map(r => {
        const items = (itemsByPurchase.get(String(r.Purchase_ID)) || []).sort((a, b) => a.sl - b.sl);
        return fromPurchaseRow(r, items);
      })
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  },

  async findById(id) {
    const all = await this.findAll();
    return all.find(p => p.id === id) || null;
  },

  async create(input, createdBy = "admin") {
    const {
      supplierId,
      supplierInvoiceNo,
      invoiceDate,
      placeOfSupplyState,
      placeOfSupplyCode,
      pricingMode = "exclusive",
      items = [],
      paymentStatus = "Paid",
      paidAmount,
      payments = [],
      itcEligibility = "Under Review",
      notes = ""
    } = input || {};

    if (!supplierId) {
      const err = new Error("Supplier is required");
      err.statusCode = 400;
      throw err;
    }
    const cleanSupInvNo = String(supplierInvoiceNo || "").trim();
    if (!cleanSupInvNo) {
      const err = new Error("Supplier invoice number is required");
      err.statusCode = 400;
      throw err;
    }
    if (!Array.isArray(items) || items.length === 0) {
      const err = new Error("At least one purchased product is required");
      err.statusCode = 400;
      throw err;
    }
    if (!ITC_STATUSES.includes(itcEligibility)) {
      const err = new Error(`ITC eligibility must be one of: ${ITC_STATUSES.join(", ")}`);
      err.statusCode = 400;
      throw err;
    }

    const supplier = await Supplier.findById(supplierId);
    if (!supplier) {
      const err = new Error("Selected supplier not found");
      err.statusCode = 404;
      throw err;
    }

    // Duplicate (Supplier_ID, Supplier_Invoice_No) check
    const existingPurchases = await listRows(SHEET);
    const dup = existingPurchases.find(
      p =>
        String(p.Supplier_ID) === supplier.id &&
        String(p.Supplier_Invoice_No || "").trim().toLowerCase() === cleanSupInvNo.toLowerCase()
    );
    if (dup) {
      const err = new Error(`Purchase invoice ${cleanSupInvNo} for ${supplier.legalName} already exists`);
      err.statusCode = 409;
      throw err;
    }

    // Load buyer's (our shop's) GST state code to determine intra vs interstate purchase
    let buyerStateCode = "19";
    try {
      const gs = await GSTSettings.getAll();
      if (gs?.stateCode) buyerStateCode = gs.stateCode;
    } catch {}

    const posCode = String(placeOfSupplyCode || buyerStateCode).trim().padStart(2, "0");
    const supStateCode = String(supplier.stateCode || posCode).trim().padStart(2, "0");

    // Recompute all GST values using centralized gstEngine (never trust client totals)
    const calc = calculateGstInvoice({
      items: items.map(it => ({
        name: it.name,
        hsnCode: it.hsnCode,
        unit: it.unit || "PCS",
        qty: Number(it.qty) || 0,
        unitPrice: Number(it.purchasePrice ?? it.unitPrice) || 0,
        discountValue: Number(it.discountValue) || 0,
        discountUnit: it.discountUnit === "%" ? "%" : "₹",
        gstRate: Number(it.gstRate) || 0,
        taxCategory: it.taxCategory || (Number(it.gstRate) === 0 ? "Exempt" : "Taxable")
      })),
      pricingMode,
      sellerStateCode: supStateCode,
      placeOfSupplyCode: posCode,
      roundOffMode: "nearest"
    });

    if (!calc.valid) {
      const err = new Error(calc.errors.join("; "));
      err.statusCode = 400;
      throw err;
    }

    const grandTotal = calc.totals.grandTotal;
    let paid = 0;
    if (paymentStatus === "Paid") {
      paid = paidAmount !== undefined ? Math.min(grandTotal, Math.max(0, Number(paidAmount) || grandTotal)) : grandTotal;
    } else if (paymentStatus === "Partial") {
      paid = Math.min(grandTotal, Math.max(0, Number(paidAmount) || 0));
    }
    const due = Math.max(0, Math.round((grandTotal - paid) * 100) / 100);
    const resolvedStatus = due <= 0.004 ? "Paid" : paid > 0 ? "Partial" : "Due";

    const counter = await Counter.increment("purchase", "PUR");
    const purchaseNo = `PUR-${String(counter.seq).padStart(5, "0")}`;
    const purchaseId = crypto.randomUUID();
    const now = new Date().toISOString();

    const supplierSnapshot = {
      id: supplier.id,
      legalName: supplier.legalName,
      tradeName: supplier.tradeName,
      gstin: supplier.gstin,
      phone: supplier.phone,
      address: supplier.address,
      state: supplier.state,
      stateCode: supplier.stateCode
    };

    const purchaseRow = {
      Purchase_ID: purchaseId,
      Purchase_No: purchaseNo,
      Supplier_ID: supplier.id,
      Supplier_Snapshot: JSON.stringify(supplierSnapshot),
      Supplier_Invoice_No: cleanSupInvNo,
      Invoice_Date: String(invoiceDate || now.slice(0, 10)),
      Place_Of_Supply_State: String(placeOfSupplyState || supplier.state || ""),
      Place_Of_Supply_Code: posCode,
      Supply_Nature: calc.supplyNature,
      Taxable_Value: calc.totals.taxableValue,
      CGST_Total: calc.totals.cgstTotal,
      SGST_Total: calc.totals.sgstTotal,
      IGST_Total: calc.totals.igstTotal,
      Total_GST: calc.totals.totalTax,
      Round_Off: calc.totals.roundOff,
      Grand_Total: grandTotal,
      Payment_Status: resolvedStatus,
      Paid_Amount: paid,
      Due_Amount: due,
      Payments: JSON.stringify(
        payments.length
          ? payments
          : paid > 0
            ? [{ amt: paid, mode: input.paymentMode || "Cash", ts: Date.now(), date: now.slice(0, 10) }]
            : []
      ),
      ITC_Eligibility: itcEligibility,
      Notes: String(notes || "").trim(),
      Created_At: now,
      Updated_At: now,
      Created_By: createdBy
    };

    await insertRow(SHEET, purchaseRow);

    const savedItems = [];
    for (let i = 0; i < calc.lines.length; i++) {
      const line = calc.lines[i];
      const src = items[i] || {};
      const itemRow = {
        Item_ID: crypto.randomUUID(),
        Purchase_ID: purchaseId,
        SL: line.sl,
        Product_ID: String(src.productId || ""),
        Product_Name: line.name,
        HSN_Code: line.hsnCode,
        Quantity: line.qty,
        Unit: line.unit,
        Purchase_Price: line.unitPrice,
        Discount_Value: Number(src.discountValue) || 0,
        Discount_Unit: src.discountUnit === "%" ? "%" : "₹",
        GST_Rate: line.gstRate,
        CGST_Amount: line.cgstAmount,
        SGST_Amount: line.sgstAmount,
        IGST_Amount: line.igstAmount,
        Taxable_Value: line.taxableValue,
        Line_Total: line.lineTotal
      };
      await insertRow(ITEMS_SHEET, itemRow);
      savedItems.push(fromItemRow(itemRow));
    }

    return fromPurchaseRow(purchaseRow, savedItems);
  }
};

export default Purchase;
