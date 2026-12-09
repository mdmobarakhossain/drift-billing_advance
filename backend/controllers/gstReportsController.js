// backend/controllers/gstReportsController.js
import Bill from "../models/Bill.js";
import GSTInvoice from "../models/GSTInvoice.js";
import Purchase from "../models/Purchase.js";
import { toPaise, fromPaise } from "../services/gstEngine.js";

function toISODate(tsOrStr) {
  if (!tsOrStr) return "";
  if (typeof tsOrStr === "string" && /^\d{4}-\d{2}-\d{2}/.test(tsOrStr)) {
    return tsOrStr.slice(0, 10);
  }
  const d = new Date(tsOrStr);
  return isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

export function resolveDateRange(range = "month", from = "", to = "") {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);

  if (range === "custom") {
    return { from: from || "1970-01-01", to: to || "2999-12-31" };
  }
  if (range === "today") {
    return { from: today, to: today };
  }
  if (range === "week") {
    const d = new Date(now);
    const day = d.getDay();
    const diff = day === 0 ? 6 : day - 1; // Monday start
    d.setDate(d.getDate() - diff);
    return { from: d.toISOString().slice(0, 10), to: today };
  }
  if (range === "month") {
    return { from: `${today.slice(0, 7)}-01`, to: today };
  }
  if (range === "fy") {
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    const startYear = m >= 4 ? y : y - 1;
    return { from: `${startYear}-04-01`, to: `${startYear + 1}-03-31` };
  }
  return { from: "1970-01-01", to: "2999-12-31" };
}

export function buildCombinedReports({ bills = [], gstInvoices = [], purchases = [], mode = "all", from = "1970-01-01", to = "2999-12-31" }) {
  const inRange = iso => !iso || (iso >= from && iso <= to);

  // Regular Bills (all historical bills are finalized sales)
  const regDocs = (mode === "gst" ? [] : bills)
    .map(b => {
      const isoDate = toISODate(b.ts) || toISODate(b.createdAt);
      const paid = Math.min(Number(b.total) || 0, Number(b.paid) || 0);
      const due = Math.max(0, Number(b.due) || 0);
      return {
        docType: "Regular Cash Memo",
        billingMode: "regular",
        invoiceNo: b.billNo,
        date: isoDate || b.date,
        customerName: b.customer?.name || "Walk-in Customer",
        customerPhone: b.customer?.phone || "",
        customerGstin: "",
        placeOfSupply: "",
        taxableValue: Math.max(0, (Number(b.total) || 0) - (Number(b.tax) || 0)),
        cgst: 0,
        sgst: 0,
        igst: 0,
        totalGst: Number(b.tax) || 0,
        grandTotal: Number(b.total) || 0,
        paidAmount: paid,
        dueAmount: due,
        paymentStatus: due > 0.004 ? (paid > 0 ? "Partial" : "Due") : "Paid",
        lifecycleStatus: "Finalized",
        items: b.items || []
      };
    })
    .filter(d => inRange(toISODate(d.date)));

  // GST Invoices: exclude Draft & Cancelled from Sales/Tax Liability totals!
  const allGstInRange = (mode === "regular" ? [] : gstInvoices).filter(g =>
    inRange(toISODate(g.invoiceDate || g.createdAt))
  );
  const finalizedGst = allGstInRange.filter(g => g.lifecycleStatus === "Finalized");

  const gstDocs = finalizedGst.map(g => ({
    docType: g.documentType || "Tax Invoice",
    billingMode: "gst",
    invoiceNo: g.invoiceNo,
    date: g.invoiceDate,
    customerName: g.buyerSnapshot?.name || "Walk-in Customer",
    customerPhone: g.buyerSnapshot?.phone || "",
    customerGstin: g.buyerSnapshot?.gstin || "",
    placeOfSupply: g.placeOfSupplyState ? `${g.placeOfSupplyState} (${g.placeOfSupplyCode})` : g.placeOfSupplyCode || "",
    taxableValue: Number(g.taxableValue) || 0,
    cgst: Number(g.cgstTotal) || 0,
    sgst: Number(g.sgstTotal) || 0,
    igst: Number(g.igstTotal) || 0,
    totalGst: Number(g.totalGst) || 0,
    grandTotal: Number(g.grandTotal) || 0,
    paidAmount: Number(g.paidAmount) || 0,
    dueAmount: Number(g.dueAmount) || 0,
    paymentStatus: g.paymentStatus || "Due",
    lifecycleStatus: g.lifecycleStatus,
    items: g.items || [],
    taxRateSnapshot: g.taxRateSnapshot || []
  }));

  const combinedSales = [...regDocs, ...gstDocs].sort((a, b) => String(b.date).localeCompare(String(a.date)));

  // Purchases in range
  const purInRange = purchases.filter(p => inRange(toISODate(p.invoiceDate || p.createdAt)));

  // Integer-paise aggregation for Summary
  let regSalesP = 0, gstSalesP = 0, taxableP = 0, cgstP = 0, sgstP = 0, igstP = 0, outGstP = 0, paidP = 0, dueP = 0;
  for (const d of regDocs) {
    regSalesP += toPaise(d.grandTotal);
    taxableP += toPaise(d.taxableValue);
    paidP += toPaise(d.paidAmount);
    dueP += toPaise(d.dueAmount);
  }
  for (const d of gstDocs) {
    gstSalesP += toPaise(d.grandTotal);
    taxableP += toPaise(d.taxableValue);
    cgstP += toPaise(d.cgst);
    sgstP += toPaise(d.sgst);
    igstP += toPaise(d.igst);
    outGstP += toPaise(d.totalGst);
    paidP += toPaise(d.paidAmount);
    dueP += toPaise(d.dueAmount);
  }

  let purTotalP = 0, purGstP = 0;
  for (const p of purInRange) {
    purTotalP += toPaise(p.grandTotal);
    purGstP += toPaise(p.totalGst);
  }

  // HSN-wise sales summary (from Finalized GST Invoices)
  const hsnMap = new Map();
  const rateMap = new Map();
  for (const g of finalizedGst) {
    for (const it of g.items || []) {
      const hsn = it.hsnCode || "UNSPECIFIED";
      if (!hsnMap.has(hsn)) {
        hsnMap.set(hsn, { hsnCode: hsn, description: it.name, qty: 0, taxableP: 0, cgstP: 0, sgstP: 0, igstP: 0, taxP: 0, totalP: 0 });
      }
      const h = hsnMap.get(hsn);
      h.qty += Number(it.qty) || 0;
      h.taxableP += toPaise(it.taxableValue);
      h.cgstP += toPaise(it.cgstAmount);
      h.sgstP += toPaise(it.sgstAmount);
      h.igstP += toPaise(it.igstAmount);
      h.taxP += toPaise(it.totalTax);
      h.totalP += toPaise(it.lineTotal);
    }
    for (const r of g.taxRateSnapshot || []) {
      const rk = `${r.gstRate}|${r.taxCategory}`;
      if (!rateMap.has(rk)) {
        rateMap.set(rk, { gstRate: r.gstRate, taxCategory: r.taxCategory, taxableP: 0, cgstP: 0, sgstP: 0, igstP: 0, taxP: 0, totalP: 0 });
      }
      const rm = rateMap.get(rk);
      rm.taxableP += toPaise(r.taxableValue);
      rm.cgstP += toPaise(r.cgstAmount);
      rm.sgstP += toPaise(r.sgstAmount);
      rm.igstP += toPaise(r.igstAmount);
      rm.taxP += toPaise(r.totalTax);
      rm.totalP += toPaise(r.totalAmount || (Number(r.taxableValue) + Number(r.totalTax)));
    }
  }

  // Customer-wise sales report (Combined)
  const custMap = new Map();
  for (const d of combinedSales) {
    const ck = `${d.customerName.toLowerCase()}|${d.customerPhone}`;
    if (!custMap.has(ck)) {
      custMap.set(ck, { name: d.customerName, phone: d.customerPhone, gstin: d.customerGstin, count: 0, totalP: 0, paidP: 0, dueP: 0 });
    }
    const cm = custMap.get(ck);
    if (d.customerGstin && !cm.gstin) cm.gstin = d.customerGstin;
    cm.count++;
    cm.totalP += toPaise(d.grandTotal);
    cm.paidP += toPaise(d.paidAmount);
    cm.dueP += toPaise(d.dueAmount);
  }

  // Supplier-wise purchase report
  const supMap = new Map();
  for (const p of purInRange) {
    const sk = p.supplierId || p.supplierSnapshot?.legalName || "Unknown";
    if (!supMap.has(sk)) {
      supMap.set(sk, { name: p.supplierSnapshot?.legalName || "Supplier", gstin: p.supplierSnapshot?.gstin || "", count: 0, taxableP: 0, gstP: 0, totalP: 0, dueP: 0 });
    }
    const sm = supMap.get(sk);
    sm.count++;
    sm.taxableP += toPaise(p.taxableValue);
    sm.gstP += toPaise(p.totalGst);
    sm.totalP += toPaise(p.grandTotal);
    sm.dueP += toPaise(p.dueAmount);
  }

  return {
    disclaimer: "Internal management report — not an official GST return (GSTR-1 / GSTR-3B). Verify with a qualified tax professional before filing.",
    filter: { mode, from, to },
    summary: {
      totalRegularSales: fromPaise(regSalesP),
      totalGstSales: fromPaise(gstSalesP),
      combinedSales: fromPaise(regSalesP + gstSalesP),
      totalTaxableSales: fromPaise(taxableP),
      totalOutputGst: fromPaise(outGstP),
      cgstTotal: fromPaise(cgstP),
      sgstTotal: fromPaise(sgstP),
      igstTotal: fromPaise(igstP),
      totalInvoices: combinedSales.length,
      regularCount: regDocs.length,
      gstCount: gstDocs.length,
      draftOrCancelledGstCount: allGstInRange.length - finalizedGst.length,
      totalPaymentsReceived: fromPaise(paidP),
      outstandingPayments: fromPaise(dueP),
      purchaseTotal: fromPaise(purTotalP),
      recordedPurchaseGst: fromPaise(purGstP)
    },
    reports: {
      regularSales: regDocs,
      gstSales: gstDocs,
      combinedSales,
      taxBreakdown: {
        cgst: fromPaise(cgstP),
        sgst: fromPaise(sgstP),
        igst: fromPaise(igstP),
        totalOutputGst: fromPaise(outGstP),
        recordedPurchaseGst: fromPaise(purGstP)
      },
      hsnSummary: [...hsnMap.values()].map(h => ({
        hsnCode: h.hsnCode,
        description: h.description,
        qty: h.qty,
        taxableValue: fromPaise(h.taxableP),
        cgst: fromPaise(h.cgstP),
        sgst: fromPaise(h.sgstP),
        igst: fromPaise(h.igstP),
        totalTax: fromPaise(h.taxP),
        totalValue: fromPaise(h.totalP)
      })),
      rateSummary: [...rateMap.values()].sort((a, b) => a.gstRate - b.gstRate).map(r => ({
        gstRate: r.gstRate,
        taxCategory: r.taxCategory,
        taxableValue: fromPaise(r.taxableP),
        cgst: fromPaise(r.cgstP),
        sgst: fromPaise(r.sgstP),
        igst: fromPaise(r.igstP),
        totalTax: fromPaise(r.taxP),
        totalAmount: fromPaise(r.totalP)
      })),
      customerSales: [...custMap.values()].map(c => ({
        name: c.name,
        phone: c.phone,
        gstin: c.gstin,
        invoiceCount: c.count,
        totalSales: fromPaise(c.totalP),
        paidAmount: fromPaise(c.paidP),
        dueAmount: fromPaise(c.dueP)
      })),
      supplierPurchases: [...supMap.values()].map(s => ({
        name: s.name,
        gstin: s.gstin,
        invoiceCount: s.count,
        taxableValue: fromPaise(s.taxableP),
        totalGst: fromPaise(s.gstP),
        totalAmount: fromPaise(s.totalP),
        dueAmount: fromPaise(s.dueP)
      })),
      purchaseGst: purInRange.map(p => ({
        purchaseNo: p.purchaseNo,
        supplierInvoiceNo: p.supplierInvoiceNo,
        supplierName: p.supplierSnapshot?.legalName || "",
        supplierGstin: p.supplierSnapshot?.gstin || "",
        invoiceDate: p.invoiceDate,
        taxableValue: p.taxableValue,
        cgst: p.cgstTotal,
        sgst: p.sgstTotal,
        igst: p.igstTotal,
        totalGst: p.totalGst,
        grandTotal: p.grandTotal,
        itcEligibility: p.itcEligibility
      })),
      outstanding: combinedSales.filter(d => d.dueAmount > 0.004)
    }
  };
}

// GET /api/gst/reports
export async function getGstReports(req, res, next) {
  try {
    const { mode = "all", range = "month", from = "", to = "" } = req.query;
    const bounds = resolveDateRange(range, from, to);

    const [bills, gstInvoices, purchases] = await Promise.all([
      mode === "gst" ? Promise.resolve([]) : Bill.findAll(),
      mode === "regular" ? Promise.resolve([]) : GSTInvoice.findAll().catch(() => []),
      Purchase.findAll().catch(() => [])
    ]);

    const data = buildCombinedReports({
      bills,
      gstInvoices,
      purchases,
      mode,
      from: bounds.from,
      to: bounds.to
    });

    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}
