// frontend/js/gstReportsUI.js - Phase 7 Combined Dashboard, 10 GST Reports & Filtered CSV Export

import { $, esc, toast } from "./ui.js";
import { rupee } from "./billing.js";
import { apiGetGstReports, downloadFile, stamp } from "./store.js";
import { state } from "./state.js";

let repMode = "all";
let repRange = "month";
let lastReportData = null;

function renderSummary(s = {}) {
  if ($("rsReg")) $("rsReg").textContent = rupee(s.totalRegularSales);
  if ($("rsGst")) $("rsGst").textContent = rupee(s.totalGstSales);
  if ($("rsComb")) $("rsComb").textContent = rupee(s.combinedSales);
  if ($("rsTaxable")) $("rsTaxable").textContent = rupee(s.totalTaxableSales);
  if ($("rsOutGst")) $("rsOutGst").textContent = rupee(s.totalOutputGst);
  if ($("rsTaxSplit")) $("rsTaxSplit").textContent = `${rupee(s.cgstTotal)} / ${rupee(s.sgstTotal)} / ${rupee(s.igstTotal)}`;
  if ($("rsCount")) $("rsCount").textContent = `${s.totalInvoices || 0} (Reg: ${s.regularCount || 0}, GST: ${s.gstCount || 0})`;
  if ($("rsPaid")) $("rsPaid").textContent = rupee(s.totalPaymentsReceived);
  if ($("rsDue")) $("rsDue").textContent = rupee(s.outstandingPayments);
  if ($("rsPurTot")) $("rsPurTot").textContent = rupee(s.purchaseTotal);
  if ($("rsPurGst")) $("rsPurGst").textContent = rupee(s.recordedPurchaseGst);
}

function renderActiveReportTable() {
  const thead = $("repThead");
  const tbody = $("repTbody");
  if (!thead || !tbody || !lastReportData) return;

  const key = $("repSelect")?.value || "combinedSales";
  const r = lastReportData.reports || {};

  if (key === "combinedSales" || key === "regularSales" || key === "gstSales" || key === "outstanding") {
    const rows = r[key] || [];
    thead.innerHTML = `<tr><th>Type</th><th>Invoice No.</th><th>Date</th><th>Customer / GSTIN</th><th>Place of Supply</th><th class="r">Taxable</th><th class="r">CGST</th><th class="r">SGST</th><th class="r">IGST</th><th class="r">Total GST</th><th class="r">Grand Total</th><th>Status</th></tr>`;
    tbody.innerHTML = rows.length
      ? rows
          .map(
            d => `<tr>
              <td>${esc(d.docType)}</td>
              <td><b>${esc(d.invoiceNo)}</b></td>
              <td>${esc(d.date)}</td>
              <td>${esc(d.customerName)}${d.customerGstin ? `<div style="font-size:11px;color:var(--muted)">${esc(d.customerGstin)}</div>` : ""}</td>
              <td>${esc(d.placeOfSupply || "—")}</td>
              <td class="r">${rupee(d.taxableValue)}</td>
              <td class="r">${rupee(d.cgst)}</td>
              <td class="r">${rupee(d.sgst)}</td>
              <td class="r">${rupee(d.igst)}</td>
              <td class="r">${rupee(d.totalGst)}</td>
              <td class="r"><b>${rupee(d.grandTotal)}</b></td>
              <td>${esc(d.paymentStatus)}${d.dueAmount > 0.004 ? ` (${rupee(d.dueAmount)})` : ""}</td>
            </tr>`
          )
          .join("")
      : `<tr><td colspan="12" style="text-align:center;color:var(--muted);padding:16px">No records in selected filter range.</td></tr>`;
    return;
  }

  if (key === "taxBreakdown") {
    const tb = r.taxBreakdown || {};
    thead.innerHTML = `<tr><th>Tax Component</th><th class="r">Amount</th><th>Notes</th></tr>`;
    tbody.innerHTML = `
      <tr><td><b>Output CGST</b></td><td class="r">${rupee(tb.cgst)}</td><td>Intra-state central GST on finalized sales</td></tr>
      <tr><td><b>Output SGST</b></td><td class="r">${rupee(tb.sgst)}</td><td>Intra-state state GST on finalized sales</td></tr>
      <tr><td><b>Output IGST</b></td><td class="r">${rupee(tb.igst)}</td><td>Interstate GST on finalized sales</td></tr>
      <tr><td><b>Total Output GST Liability</b></td><td class="r"><b>${rupee(tb.totalOutputGst)}</b></td><td>Total tax collected on finalized GST sales</td></tr>
      <tr><td><b>Recorded Purchase GST</b></td><td class="r"><b>${rupee(tb.recordedPurchaseGst)}</b></td><td>Shown for reference only; verify ITC eligibility separately</td></tr>
    `;
    return;
  }

  if (key === "hsnSummary") {
    const rows = r.hsnSummary || [];
    thead.innerHTML = `<tr><th>HSN/SAC</th><th>Description</th><th class="r">Qty</th><th class="r">Taxable</th><th class="r">CGST</th><th class="r">SGST</th><th class="r">IGST</th><th class="r">Total Tax</th><th class="r">Total Value</th></tr>`;
    tbody.innerHTML = rows.length
      ? rows
          .map(
            h => `<tr>
              <td><b>${esc(h.hsnCode)}</b></td>
              <td>${esc(h.description)}</td>
              <td class="r">${h.qty}</td>
              <td class="r">${rupee(h.taxableValue)}</td>
              <td class="r">${rupee(h.cgst)}</td>
              <td class="r">${rupee(h.sgst)}</td>
              <td class="r">${rupee(h.igst)}</td>
              <td class="r">${rupee(h.totalTax)}</td>
              <td class="r"><b>${rupee(h.totalValue)}</b></td>
            </tr>`
          )
          .join("")
      : `<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:16px">No finalized GST HSN items in selected range.</td></tr>`;
    return;
  }

  if (key === "rateSummary") {
    const rows = r.rateSummary || [];
    thead.innerHTML = `<tr><th>GST Rate</th><th>Category</th><th class="r">Taxable</th><th class="r">CGST</th><th class="r">SGST</th><th class="r">IGST</th><th class="r">Total Tax</th><th class="r">Total Amount</th></tr>`;
    tbody.innerHTML = rows.length
      ? rows
          .map(
            x => `<tr>
              <td><b>${x.gstRate}%</b></td>
              <td>${esc(x.taxCategory)}</td>
              <td class="r">${rupee(x.taxableValue)}</td>
              <td class="r">${rupee(x.cgst)}</td>
              <td class="r">${rupee(x.sgst)}</td>
              <td class="r">${rupee(x.igst)}</td>
              <td class="r">${rupee(x.totalTax)}</td>
              <td class="r"><b>${rupee(x.totalAmount)}</b></td>
            </tr>`
          )
          .join("")
      : `<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:16px">No finalized GST rate data in selected range.</td></tr>`;
    return;
  }

  if (key === "customerSales") {
    const rows = r.customerSales || [];
    thead.innerHTML = `<tr><th>Customer</th><th>Phone</th><th>GSTIN</th><th class="r">Invoices</th><th class="r">Total Sales</th><th class="r">Paid</th><th class="r">Outstanding</th></tr>`;
    tbody.innerHTML = rows.length
      ? rows
          .map(
            c => `<tr>
              <td><b>${esc(c.name)}</b></td>
              <td>${esc(c.phone || "—")}</td>
              <td>${esc(c.gstin || "—")}</td>
              <td class="r">${c.invoiceCount}</td>
              <td class="r"><b>${rupee(c.totalSales)}</b></td>
              <td class="r">${rupee(c.paidAmount)}</td>
              <td class="r">${c.dueAmount > 0.004 ? `<b style="color:var(--danger)">${rupee(c.dueAmount)}</b>` : "₹0.00"}</td>
            </tr>`
          )
          .join("")
      : `<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:16px">No customer sales in selected range.</td></tr>`;
    return;
  }

  if (key === "supplierPurchases") {
    const rows = r.supplierPurchases || [];
    thead.innerHTML = `<tr><th>Supplier</th><th>GSTIN</th><th class="r">Invoices</th><th class="r">Taxable</th><th class="r">Total GST</th><th class="r">Total Amount</th><th class="r">Due</th></tr>`;
    tbody.innerHTML = rows.length
      ? rows
          .map(
            s => `<tr>
              <td><b>${esc(s.name)}</b></td>
              <td>${esc(s.gstin || "—")}</td>
              <td class="r">${s.invoiceCount}</td>
              <td class="r">${rupee(s.taxableValue)}</td>
              <td class="r">${rupee(s.totalGst)}</td>
              <td class="r"><b>${rupee(s.totalAmount)}</b></td>
              <td class="r">${rupee(s.dueAmount)}</td>
            </tr>`
          )
          .join("")
      : `<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:16px">No supplier purchases in selected range.</td></tr>`;
    return;
  }

  if (key === "purchaseGst") {
    const rows = r.purchaseGst || [];
    thead.innerHTML = `<tr><th>Purchase No.</th><th>Supplier Inv</th><th>Supplier / GSTIN</th><th>Date</th><th class="r">Taxable</th><th class="r">CGST</th><th class="r">SGST</th><th class="r">IGST</th><th class="r">Total GST</th><th class="r">Total</th><th>ITC Status</th></tr>`;
    tbody.innerHTML = rows.length
      ? rows
          .map(
            p => `<tr>
              <td><b>${esc(p.purchaseNo)}</b></td>
              <td>${esc(p.supplierInvoiceNo)}</td>
              <td>${esc(p.supplierName)}${p.supplierGstin ? `<div style="font-size:11px;color:var(--muted)">${esc(p.supplierGstin)}</div>` : ""}</td>
              <td>${esc(p.invoiceDate)}</td>
              <td class="r">${rupee(p.taxableValue)}</td>
              <td class="r">${rupee(p.cgst)}</td>
              <td class="r">${rupee(p.sgst)}</td>
              <td class="r">${rupee(p.igst)}</td>
              <td class="r">${rupee(p.totalGst)}</td>
              <td class="r"><b>${rupee(p.grandTotal)}</b></td>
              <td>${esc(p.itcEligibility)}</td>
            </tr>`
          )
          .join("")
      : `<tr><td colspan="11" style="text-align:center;color:var(--muted);padding:16px">No purchase GST records in selected range.</td></tr>`;
  }
}

export async function refreshReportsDashboard() {
  try {
    const params = { mode: repMode, range: repRange };
    if (repRange === "custom") {
      if ($("repFrom")?.value) params.from = $("repFrom").value;
      if ($("repTo")?.value) params.to = $("repTo").value;
    }
    const res = await apiGetGstReports(params);
    if (res?.data) {
      lastReportData = res.data;
      if ($("repDisclaimer") && res.data.disclaimer) {
        $("repDisclaimer").textContent = res.data.disclaimer;
      }
      renderSummary(res.data.summary);
      renderActiveReportTable();
    }
  } catch (err) {
    toast(err.message || "Could not load reports");
  }
}

export function exportFilteredReportCSV() {
  if (!lastReportData) {
    toast("Load reports first");
    return;
  }
  const rows = lastReportData.reports?.combinedSales || [];
  const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const headers = [
    "Document Type",
    "Invoice Number",
    "Date",
    "Customer Name",
    "Customer GSTIN",
    "Place of Supply",
    "Taxable Value",
    "CGST",
    "SGST",
    "IGST",
    "Total GST",
    "Grand Total",
    "Payment Status"
  ];
  const csvRows = rows.map(d =>
    [
      d.docType,
      d.invoiceNo,
      d.date,
      d.customerName,
      d.customerGstin,
      d.placeOfSupply,
      d.taxableValue,
      d.cgst,
      d.sgst,
      d.igst,
      d.totalGst,
      d.grandTotal,
      d.paymentStatus
    ]
      .map(q)
      .join(",")
  );

  downloadFile(
    `drift-report-${repMode}-${repRange}-${stamp()}.csv`,
    "\uFEFF" + [headers.map(q).join(","), ...csvRows].join("\r\n"),
    "text/csv;charset=utf-8"
  );
  toast(`Exported ${rows.length} record(s) to CSV`);
}

export function initGstReportsUI() {
  $("repModeSeg")?.addEventListener("click", e => {
    const b = e.target.closest("[data-rmode]");
    if (!b) return;
    repMode = b.dataset.rmode;
    document.querySelectorAll("#repModeSeg button").forEach(x => x.classList.toggle("on", x === b));
    refreshReportsDashboard();
  });

  $("repRangeSeg")?.addEventListener("click", e => {
    const b = e.target.closest("[data-rrange]");
    if (!b) return;
    repRange = b.dataset.rrange;
    document.querySelectorAll("#repRangeSeg button").forEach(x => x.classList.toggle("on", x === b));
    if ($("repCustomDates")) $("repCustomDates").hidden = repRange !== "custom";
    if (repRange !== "custom") refreshReportsDashboard();
  });

  ["repFrom", "repTo"].forEach(id => $(id)?.addEventListener("change", refreshReportsDashboard));
  $("repSelect")?.addEventListener("change", renderActiveReportTable);
  $("repRefreshBtn")?.addEventListener("click", refreshReportsDashboard);
  $("repExportCsvBtn")?.addEventListener("click", exportFilteredReportCSV);

  // Auto-refresh when invoices, regular bills, or purchases change
  const autoRefresh = () => {
    if (state.activeTab === "reports") refreshReportsDashboard();
  };
  state.on("bills:updated", autoRefresh);
  state.on("gst:invoices_updated", autoRefresh);
  state.on("purchases:updated", autoRefresh);
}
