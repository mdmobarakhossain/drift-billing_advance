// backend/models/GSTInvoice.js
import crypto from "node:crypto";
import { listRows, insertRow, batchInsertRows, updateRow, deleteRow } from "../config/sheetsDB.js";
import GSTSettings from "./GSTSettings.js";
import GSTRate from "./GSTRate.js";
import Counter, { formatGstInvoiceNo } from "./Counter.js";
import Product, { HSN_REGEX } from "./Product.js";
import Customer from "./Customer.js";
import { calculateGstInvoice, amountInWords, toPaise, fromPaise } from "../services/gstEngine.js";

const SHEET = "GST_Invoices";
const ITEMS_SHEET = "GST_Invoice_Items";

function safeParse(val, fallback) {
  if (!val) return fallback;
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

function fromInvoiceRow(row, items = []) {
  if (!row) return null;
  return {
    id: String(row.Invoice_ID || ""),
    invoiceNo: String(row.Invoice_No || ""),
    idempotencyKey: String(row.Idempotency_Key || ""),
    lifecycleStatus: String(row.Lifecycle_Status || "Draft"),
    documentType: String(row.Document_Type || "Tax Invoice"),
    billingMode: String(row.Billing_Mode || "gst"),
    invoiceDate: String(row.Invoice_Date || ""),
    financialYear: String(row.Financial_Year || "26-27"),
    paymentTerms: String(row.Payment_Terms || ""),
    reverseCharge: toBool(row.Reverse_Charge),
    placeOfSupplyState: String(row.Place_Of_Supply_State || ""),
    placeOfSupplyCode: String(row.Place_Of_Supply_Code || ""),
    supplyNature: String(row.Supply_Nature || "intra"),
    pricingMode: String(row.Pricing_Mode || "exclusive"),
    roundOffMode: String(row.Round_Off_Mode || "nearest"),
    sellerSnapshot: safeParse(row.Seller_Snapshot, {}),
    buyerSnapshot: safeParse(row.Buyer_Snapshot, {}),
    customerId: String(row.Customer_ID || ""),
    subtotal: Number(row.Subtotal) || 0,
    discountTotal: Number(row.Discount_Total) || 0,
    taxableValue: Number(row.Taxable_Value) || 0,
    cgstTotal: Number(row.CGST_Total) || 0,
    sgstTotal: Number(row.SGST_Total) || 0,
    igstTotal: Number(row.IGST_Total) || 0,
    totalGst: Number(row.Total_GST) || 0,
    additionalCharges: Number(row.Additional_Charges) || 0,
    roundOff: Number(row.Round_Off) || 0,
    grandTotal: Number(row.Grand_Total) || 0,
    amountInWords: String(row.Amount_In_Words || ""),
    paymentStatus: String(row.Payment_Status || "Due"),
    paidAmount: Number(row.Paid_Amount) || 0,
    dueAmount: Number(row.Due_Amount) || 0,
    payments: safeParse(row.Payments, []),
    overrideAudit: safeParse(row.Override_Audit, []),
    taxRateSnapshot: safeParse(row.Tax_Rate_Snapshot, []),
    reviewRequired: toBool(row.Review_Required),
    reviewReason: String(row.Review_Reason || ""),
    notes: String(row.Notes || ""),
    finalizedAt: String(row.Finalized_At || ""),
    cancelledAt: String(row.Cancelled_At || ""),
    cancelReason: String(row.Cancel_Reason || ""),
    createdAt: String(row.Created_At || ""),
    updatedAt: String(row.Updated_At || ""),
    createdBy: String(row.Created_By || ""),
    items
  };
}

function fromItemRow(row) {
  return {
    id: String(row.Item_ID || ""),
    invoiceId: String(row.Invoice_ID || ""),
    sl: Number(row.SL) || 0,
    productId: String(row.Product_ID || ""),
    name: String(row.Product_Name || ""),
    hsnCode: String(row.HSN_Code || ""),
    qty: Number(row.Quantity) || 0,
    unit: String(row.Unit || "PCS"),
    unitPrice: Number(row.Unit_Price) || 0,
    priceType: String(row.Price_Type || "exclusive"),
    discountValue: Number(row.Discount_Value) || 0,
    discountUnit: String(row.Discount_Unit || "₹"),
    gstRateId: String(row.GST_Rate_ID || ""),
    gstRate: Number(row.GST_Rate) || 0,
    taxCategory: String(row.Tax_Category || "Taxable"),
    taxableValue: Number(row.Taxable_Value) || 0,
    cgstRate: Number(row.CGST_Rate) || 0,
    cgstAmount: Number(row.CGST_Amount) || 0,
    sgstRate: Number(row.SGST_Rate) || 0,
    sgstAmount: Number(row.SGST_Amount) || 0,
    igstRate: Number(row.IGST_Rate) || 0,
    igstAmount: Number(row.IGST_Amount) || 0,
    totalTax: Number(row.Total_Tax) || 0,
    lineTotal: Number(row.Line_Total) || 0,
    rateOverridden: toBool(row.Rate_Overridden),
    productSnapshot: safeParse(row.Product_Snapshot, {})
  };
}

function normalizePayments(rawPays = [], grandTotal = 0, documentId, documentType) {
  let paidPaise = 0;
  const gtPaise = toPaise(grandTotal);
  const seenKeys = new Set();
  const list = [];

  for (const p of Array.isArray(rawPays) ? rawPays : []) {
    const amt = Number(p.amt) || 0;
    if (amt <= 0) continue;
    const key = p.paymentKey || `${p.ts || ""}_${p.mode || "Cash"}_${amt}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const amtPaise = toPaise(amt);
    paidPaise += amtPaise;
    list.push({
      paymentKey: key,
      documentId,
      documentType,
      billingMode: "gst",
      amt: fromPaise(amtPaise),
      mode: String(p.mode || "Cash"),
      kind: String(p.kind || (paidPaise < gtPaise ? "Advance" : "Payment")),
      ts: Number(p.ts) || Date.now(),
      date: String(p.date || new Date().toISOString().slice(0, 10)),
      time: String(p.time || "")
    });
  }

  const duePaise = Math.max(0, gtPaise - paidPaise);
  const paymentStatus = duePaise === 0 && gtPaise >= 0 ? "Paid" : paidPaise > 0 ? "Partial" : "Due";
  return {
    payments: list,
    paidAmount: fromPaise(paidPaise),
    dueAmount: fromPaise(duePaise),
    paymentStatus
  };
}

async function writeItemsBatched(itemRows) {
  try {
    await batchInsertRows(ITEMS_SHEET, itemRows);
  } catch (err) {
    if (!String(err.message || "").includes("Unknown action")) throw err;
    for (const row of itemRows) {
      await insertRow(ITEMS_SHEET, row);
    }
  }
}

export const GSTInvoice = {
  async findAll() {
    const [invRows, itemRows] = await Promise.all([listRows(SHEET), listRows(ITEMS_SHEET)]);
    const byInv = new Map();
    for (const r of itemRows) {
      const it = fromItemRow(r);
      if (!byInv.has(it.invoiceId)) byInv.set(it.invoiceId, []);
      byInv.get(it.invoiceId).push(it);
    }
    return invRows
      .map(r => fromInvoiceRow(r, (byInv.get(String(r.Invoice_ID)) || []).sort((a, b) => a.sl - b.sl)))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  },

  async findById(id) {
    const all = await this.findAll();
    return all.find(inv => inv.id === id || inv.invoiceNo === id) || null;
  },

  async save(input = {}, { existingId = null, finalize = false, username = "admin" } = {}) {
    const idempotencyKey = String(input.idempotencyKey || "").trim();

    // Idempotency check to prevent duplicate invoices on retries
    if (!existingId && idempotencyKey) {
      const allRows = await listRows(SHEET, { bypassCache: true });
      const dup = allRows.find(r => String(r.Idempotency_Key || "") === idempotencyKey);
      if (dup) {
        return { invoice: await this.findById(String(dup.Invoice_ID)), deduplicated: true };
      }
    }

    let existing = null;
    if (existingId) {
      existing = await this.findById(existingId);
      if (!existing) {
        const err = new Error("GST invoice not found");
        err.statusCode = 404;
        throw err;
      }
      if (existing.lifecycleStatus === "Finalized") {
        const err = new Error(
          `GST Invoice ${existing.invoiceNo} is already Finalized and immutable. Corrections require a Credit/Debit Note or authorized Cancellation.`
        );
        err.statusCode = 409;
        throw err;
      }
      if (existing.lifecycleStatus === "Cancelled") {
        const err = new Error(`GST Invoice ${existing.invoiceNo} is Cancelled and cannot be edited.`);
        err.statusCode = 409;
        throw err;
      }
    }

    const [gstSettings, gstRates, allProducts, allCustomers] = await Promise.all([
      GSTSettings.getAll(),
      GSTRate.findAll(),
      Product.findAll(),
      Customer.findAll().catch(() => [])
    ]);

    const items = Array.isArray(input.items) ? input.items : [];
    if (items.length === 0) {
      const err = new Error("At least one item is required for a GST invoice");
      err.statusCode = 400;
      throw err;
    }

    // Finalization compliance gates
    if (finalize) {
      if (!gstSettings.gstEnabled) {
        const err = new Error("GST Billing Mode is disabled in GST Settings. Enable it before finalizing a GST invoice.");
        err.statusCode = 400;
        throw err;
      }
      if (gstSettings.registrationType !== "Unregistered" && !gstSettings.gstin) {
        const err = new Error("Seller GSTIN is required in GST Settings before finalizing.");
        err.statusCode = 400;
        throw err;
      }
      if (!gstSettings.stateCode) {
        const err = new Error("Seller State Code is required in GST Settings before finalizing.");
        err.statusCode = 400;
        throw err;
      }
    }

    const posCode = String(input.placeOfSupplyCode || gstSettings.stateCode || "").trim().padStart(2, "0");
    if (finalize && !/^[0-9]{2}$/.test(posCode)) {
      const err = new Error("Valid 2-digit Place of Supply State Code is required to finalize");
      err.statusCode = 400;
      throw err;
    }

    const documentType = String(
      input.documentType ||
        (gstSettings.registrationType === "Composition" ? "Bill of Supply" : "Tax Invoice")
    );
    const invoiceDate = String(input.invoiceDate || new Date().toISOString().slice(0, 10));
    const financialYear = String(input.financialYear || gstSettings.financialYear || "26-27");
    const pricingMode = input.pricingMode === "inclusive" ? "inclusive" : "exclusive";
    const roundOffMode = String(input.roundOffMode || gstSettings.roundOffMode || "nearest");

    const overrideAudit = [];
    const preparedLines = [];

    for (let i = 0; i < items.length; i++) {
      const raw = items[i] || {};
      const prod =
        (raw.productId && allProducts.find(p => p.id === raw.productId)) ||
        allProducts.find(p => p.name.toLowerCase() === String(raw.name || "").trim().toLowerCase()) ||
        null;

      const hsnCode = String(raw.hsnCode ?? prod?.hsnCode ?? "").trim();
      if (finalize && prod?.gstConfigured && hsnCode && !HSN_REGEX.test(hsnCode)) {
        const err = new Error(`Row ${i + 1}: Invalid HSN/SAC format (${hsnCode})`);
        err.statusCode = 400;
        throw err;
      }
      if (finalize && !hsnCode && String(raw.taxCategory || prod?.taxCategory || "Taxable") === "Taxable") {
        const err = new Error(`Row ${i + 1}: HSN/SAC code is required to finalize taxable item "${raw.name || prod?.name}"`);
        err.statusCode = 400;
        throw err;
      }

      const gstRate = Number(raw.gstRate ?? (prod?.gstConfigured ? prod.gstRate : 0));
      const taxCategory = String(raw.taxCategory || prod?.taxCategory || (gstRate === 0 ? "Exempt" : "Taxable"));
      const rateOverridden = Boolean(prod?.gstConfigured && Math.round(gstRate * 100) !== Math.round(prod.gstRate * 100));

      if (rateOverridden) {
        if (!raw.overrideConfirmed) {
          const err = new Error(
            `Row ${i + 1}: Rate override on "${prod.name}" (${prod.gstRate}% -> ${gstRate}%) requires explicit confirmation.`
          );
          err.statusCode = 400;
          throw err;
        }
        overrideAudit.push({
          sl: i + 1,
          productId: prod.id,
          productName: prod.name,
          originalRate: prod.gstRate,
          overriddenRate: gstRate,
          reason: String(raw.overrideReason || "Authorized invoice-level override"),
          by: username,
          at: new Date().toISOString()
        });
      }

      preparedLines.push({
        productId: prod?.id || "",
        name: String(raw.name || prod?.name || `Item ${i + 1}`).trim(),
        hsnCode,
        unit: String(raw.unit || prod?.unit || "PCS").trim(),
        qty: Number(raw.qty) || 0,
        unitPrice: Number(raw.unitPrice ?? raw.rate ?? 0),
        pricingMode: raw.priceType || raw.pricingMode || pricingMode,
        discountValue: Number(raw.discountValue) || 0,
        discountUnit: raw.discountUnit === "%" ? "%" : "₹",
        gstRateId: raw.gstRateId || prod?.gstRateId || "",
        gstRate,
        taxCategory,
        rateOverridden,
        productSnapshot: prod
          ? {
              id: prod.id,
              name: prod.name,
              sku: prod.sku,
              hsnCode: prod.hsnCode,
              gstRate: prod.gstRate,
              price: prod.price
            }
          : {}
      });
    }

    // Authoritative server-side GST calculation
    const calc = calculateGstInvoice(
      {
        items: preparedLines,
        pricingMode,
        sellerStateCode: gstSettings.stateCode,
        placeOfSupplyCode: posCode,
        invoiceDiscount: input.invoiceDiscount || { value: 0, unit: "₹" },
        roundOffMode: "none", // apply additionalCharges before round-off
        invoiceDate,
        transactionType: input.reverseCharge ? "rcm" : "regular"
      },
      { gstRates, allowInactiveRates: false }
    );

    if (!calc.valid) {
      const err = new Error(calc.errors.join("; "));
      err.statusCode = 400;
      throw err;
    }

    const additionalCharges = Math.max(0, Number(input.additionalCharges) || 0);
    const addPaise = toPaise(additionalCharges);
    const preRoundPaise = toPaise(calc.totals.rawTotal) + addPaise;

    let grandTotalPaise = preRoundPaise;
    if (roundOffMode === "nearest") grandTotalPaise = Math.round(preRoundPaise / 100) * 100;
    else if (roundOffMode === "up") grandTotalPaise = Math.ceil(preRoundPaise / 100) * 100;
    else if (roundOffMode === "down") grandTotalPaise = Math.floor(preRoundPaise / 100) * 100;

    const roundOffPaise = grandTotalPaise - preRoundPaise;
    const grandTotal = fromPaise(grandTotalPaise);

    // Snapshots (Seller & Buyer)
    const sellerSnapshot = {
      legalName: gstSettings.legalName || gstSettings.tradeName || "DRIFT",
      tradeName: gstSettings.tradeName || "DRIFT",
      gstin: gstSettings.gstin || "",
      registrationType: gstSettings.registrationType || "Regular",
      address: gstSettings.businessAddress || "",
      state: gstSettings.state || "",
      stateCode: gstSettings.stateCode || ""
    };

    const customerId = String(input.customerId || "").trim();
    const linkedCust = customerId ? allCustomers.find(c => c.id === customerId) : null;
    const buyer = input.buyer || {};
    const buyerSnapshot = {
      customerId: linkedCust?.id || customerId || "",
      name: String(buyer.name || linkedCust?.name || "Walk-in Customer").trim(),
      businessName: String(buyer.businessName || linkedCust?.businessName || "").trim(),
      phone: String(buyer.phone || linkedCust?.phone || "").trim(),
      carNo: String(buyer.carNo || linkedCust?.carNo || "").trim().toUpperCase(),
      gstin: String(buyer.gstin || linkedCust?.gstin || "").trim().toUpperCase(),
      registrationType: String(buyer.registrationType || linkedCust?.registrationType || "Unregistered"),
      billingAddress: String(buyer.billingAddress || linkedCust?.billingAddress || "").trim(),
      shippingAddress: String(buyer.shippingAddress || linkedCust?.shippingAddress || "").trim(),
      state: String(input.placeOfSupplyState || buyer.state || linkedCust?.state || "").trim(),
      stateCode: posCode
    };

    const invoiceId = existing?.id || crypto.randomUUID();
    const paySummary = normalizePayments(input.payments || [], grandTotal, invoiceId, documentType);

    // Assign final sequence number ONLY when finalizing
    let invoiceNo = existing?.invoiceNo || `DRAFT-${invoiceId.slice(0, 8).toUpperCase()}`;
    let finalizedAt = "";
    const now = new Date().toISOString();

    if (finalize) {
      const gstCounterName = `gst_${financialYear}`;
      const counter = await Counter.increment(gstCounterName, gstSettings.gstInvoicePrefix || "GST");
      invoiceNo = formatGstInvoiceNo(gstSettings.gstInvoicePrefix || "GST", financialYear, counter.seq);
      finalizedAt = now;
    }

    const invoiceRow = {
      Invoice_ID: invoiceId,
      Invoice_No: invoiceNo,
      Idempotency_Key: idempotencyKey || existing?.idempotencyKey || "",
      Lifecycle_Status: finalize ? "Finalized" : "Draft",
      Document_Type: documentType,
      Billing_Mode: "gst",
      Invoice_Date: invoiceDate,
      Financial_Year: financialYear,
      Payment_Terms: String(input.paymentTerms || gstSettings.defaultPaymentTerms || "Due on Receipt"),
      Reverse_Charge: Boolean(input.reverseCharge),
      Place_Of_Supply_State: String(input.placeOfSupplyState || buyerSnapshot.state || ""),
      Place_Of_Supply_Code: posCode,
      Supply_Nature: calc.supplyNature,
      Pricing_Mode: pricingMode,
      Round_Off_Mode: roundOffMode,
      Seller_Snapshot: JSON.stringify(sellerSnapshot),
      Buyer_Snapshot: JSON.stringify(buyerSnapshot),
      Customer_ID: buyerSnapshot.customerId,
      Subtotal: calc.totals.grossTotal,
      Discount_Total: calc.totals.discountTotal,
      Taxable_Value: calc.totals.taxableValue,
      CGST_Total: calc.totals.cgstTotal,
      SGST_Total: calc.totals.sgstTotal,
      IGST_Total: calc.totals.igstTotal,
      Total_GST: calc.totals.totalTax,
      Additional_Charges: additionalCharges,
      Round_Off: fromPaise(roundOffPaise),
      Grand_Total: grandTotal,
      Amount_In_Words: amountInWords(grandTotal),
      Payment_Status: paySummary.paymentStatus,
      Paid_Amount: paySummary.paidAmount,
      Due_Amount: paySummary.dueAmount,
      Payments: JSON.stringify(paySummary.payments),
      Override_Audit: JSON.stringify(overrideAudit),
      Tax_Rate_Snapshot: JSON.stringify(calc.rateSummary),
      Review_Required: calc.reviewRequired,
      Review_Reason: calc.flags.join("; "),
      Notes: String(input.notes || "").trim(),
      Finalized_At: finalizedAt,
      Cancelled_At: "",
      Cancel_Reason: "",
      Created_At: existing?.createdAt || now,
      Updated_At: now,
      Created_By: existing?.createdBy || username
    };

    const itemRows = calc.lines.map((line, i) => {
      const prep = preparedLines[i];
      return {
        Item_ID: crypto.randomUUID(),
        Invoice_ID: invoiceId,
        SL: line.sl,
        Product_ID: prep.productId,
        Product_Name: line.name,
        HSN_Code: line.hsnCode,
        Quantity: line.qty,
        Unit: line.unit,
        Unit_Price: line.unitPrice,
        Price_Type: line.pricingMode,
        Discount_Value: prep.discountValue,
        Discount_Unit: prep.discountUnit,
        GST_Rate_ID: prep.gstRateId,
        GST_Rate: line.gstRate,
        Tax_Category: line.taxCategory,
        Taxable_Value: line.taxableValue,
        CGST_Rate: line.cgstRate,
        CGST_Amount: line.cgstAmount,
        SGST_Rate: line.sgstRate,
        SGST_Amount: line.sgstAmount,
        IGST_Rate: line.igstRate,
        IGST_Amount: line.igstAmount,
        Total_Tax: line.totalTax,
        Line_Total: line.lineTotal,
        Rate_Overridden: prep.rateOverridden,
        Product_Snapshot: JSON.stringify(prep.productSnapshot)
      };
    });

    if (existing) {
      await deleteRow(ITEMS_SHEET, "Invoice_ID", existing.id).catch(() => {});
      await writeItemsBatched(itemRows);
      await updateRow(SHEET, "Invoice_ID", existing.id, invoiceRow);
    } else {
      await insertRow(SHEET, invoiceRow);
      try {
        await writeItemsBatched(itemRows);
      } catch (itemErr) {
        // Recover partial write by removing orphaned header row
        await deleteRow(SHEET, "Invoice_ID", invoiceId).catch(() => {});
        throw new Error(`Failed to save invoice items (rolled back cleanly): ${itemErr.message}`);
      }
    }

    // Adjust stock only after confirmed Finalized persistence
    if (finalize) {
      for (const line of calc.lines) {
        if (line.name && line.qty > 0) {
          await Product.adjustStockByName(line.name.toLowerCase(), -line.qty).catch(() => {});
        }
      }
    }

    return {
      invoice: fromInvoiceRow(invoiceRow, itemRows.map(fromItemRow)),
      deduplicated: false
    };
  },

  async recordPayment(id, paymentInput = {}) {
    const existing = await this.findById(id);
    if (!existing) {
      const err = new Error("GST invoice not found");
      err.statusCode = 404;
      throw err;
    }
    if (existing.lifecycleStatus === "Cancelled") {
      const err = new Error("Cannot record payment on a cancelled invoice");
      err.statusCode = 409;
      throw err;
    }

    const amt = Number(paymentInput.amt) || 0;
    if (amt <= 0) {
      const err = new Error("Payment amount must be greater than 0");
      err.statusCode = 400;
      throw err;
    }

    const merged = [...existing.payments, paymentInput];
    const paySummary = normalizePayments(merged, existing.grandTotal, existing.id, existing.documentType);
    const now = new Date().toISOString();

    await updateRow(SHEET, "Invoice_ID", existing.id, {
      Payment_Status: paySummary.paymentStatus,
      Paid_Amount: paySummary.paidAmount,
      Due_Amount: paySummary.dueAmount,
      Payments: JSON.stringify(paySummary.payments),
      Updated_At: now
    });

    return {
      ...existing,
      ...paySummary,
      updatedAt: now
    };
  },

  async cancel(id, reason = "") {
    const existing = await this.findById(id);
    if (!existing) {
      const err = new Error("GST invoice not found");
      err.statusCode = 404;
      throw err;
    }
    if (existing.lifecycleStatus === "Cancelled") {
      const err = new Error("Invoice is already cancelled");
      err.statusCode = 409;
      throw err;
    }
    if (!String(reason || "").trim()) {
      const err = new Error("Cancellation reason is required");
      err.statusCode = 400;
      throw err;
    }

    const wasFinalized = existing.lifecycleStatus === "Finalized";
    const now = new Date().toISOString();

    await updateRow(SHEET, "Invoice_ID", existing.id, {
      Lifecycle_Status: "Cancelled",
      Cancelled_At: now,
      Cancel_Reason: String(reason).trim(),
      Updated_At: now
    });

    if (wasFinalized) {
      for (const line of existing.items) {
        if (line.name && line.qty > 0) {
          await Product.adjustStockByName(line.name.toLowerCase(), line.qty).catch(() => {});
        }
      }
    }

    return {
      ...existing,
      lifecycleStatus: "Cancelled",
      cancelledAt: now,
      cancelReason: String(reason).trim(),
      updatedAt: now
    };
  }
};

export default GSTInvoice;
