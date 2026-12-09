// frontend/js/gstPrint.js - Professional A4 GST Tax Invoice Print & PDF Engine

import { $, esc, DEFAULT_LOGO_URL } from "./ui.js";
import { rupee } from "./billing.js";
import { state } from "./state.js";

const GST_PRINT_CONTAINER_ID = "gstPrintPages";

function fmtNum(n) {
  return Number(n || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function fmtQty(q) {
  const v = Number(q || 0);
  return Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/\.?0+$/, "");
}

export function getGstPdfFilename(invoiceNo = "DRAFT") {
  const safe = String(invoiceNo || "DRAFT").replace(/[\/\\:*?"<>|]+/g, "_");
  return `DRIFT_${safe}.pdf`;
}

function buildGstHeaderHTML(inv, isContinued = false, pageNum = 1, totalPages = 1) {
  const seller = inv.sellerSnapshot || {};
  const buyer = inv.buyerSnapshot || {};
  const logoSrc = state.shop?.logo || DEFAULT_LOGO_URL;
  const isDraft = (inv.lifecycleStatus || "Draft") === "Draft";
  const isCancelled = inv.lifecycleStatus === "Cancelled";
  const docTitle = inv.documentType || "Tax Invoice";

  if (isContinued) {
    return `
      <div class="gp-cont-head">
        <div>
          <strong>${esc(seller.legalName || seller.tradeName || "DRIFT")}</strong>
          <span> • ${esc(docTitle.toUpperCase())} (CONTINUED)</span>
        </div>
        <div class="gp-cont-meta">
          <span>Invoice No.: <b>${esc(inv.invoiceNo)}</b></span>
          <span>Date: <b>${esc(inv.invoiceDate)}</b></span>
          <span class="gp-pg-badge">Page ${pageNum} of ${totalPages}</span>
        </div>
      </div>
    `;
  }

  return `
    <header class="gp-head">
      <div class="gp-head-left">
        <div class="gp-logo"><img src="${logoSrc}" alt="DRIFT Logo"></div>
        <div>
          <div class="gp-seller-name">${esc(seller.legalName || seller.tradeName || "DRIFT")}</div>
          ${seller.tradeName && seller.tradeName !== seller.legalName ? `<div class="gp-trade">Trade Name: ${esc(seller.tradeName)}</div>` : ""}
          <div class="gp-addr">${esc(seller.address || "")}</div>
          <div class="gp-seller-meta">
            <span>GSTIN: <b>${esc(seller.gstin || "Unregistered")}</b></span>
            <span>State: <b>${esc(seller.state || "")} (${esc(seller.stateCode || "—")})</b></span>
            <span>Reg: <b>${esc(seller.registrationType || "Regular")}</b></span>
          </div>
        </div>
      </div>
      <div class="gp-head-right">
        <div class="gp-doc-title">${esc(docTitle.toUpperCase())}</div>
        ${isDraft ? `<div class="gp-draft-badge">DRAFT PREVIEW</div>` : ""}
        ${isCancelled ? `<div class="gp-cancel-badge">CANCELLED</div>` : ""}
        <div class="gp-inv-meta">
          <div><span>Invoice No.</span><b>${esc(inv.invoiceNo || "DRAFT")}</b></div>
          <div><span>Date</span><b>${esc(inv.invoiceDate || "")}</b></div>
          <div><span>Financial Year</span><b>${esc(inv.financialYear || "")}</b></div>
          <div><span>Reverse Charge</span><b>${inv.reverseCharge ? "Yes (RCM)" : "No"}</b></div>
        </div>
      </div>
    </header>

    <section class="gp-parties">
      <div class="gp-party-box">
        <div class="gp-box-lbl">BILLED TO (BUYER)</div>
        <div class="gp-party-name">${esc(buyer.name || "Walk-in Customer")}${buyer.businessName ? ` (${esc(buyer.businessName)})` : ""}</div>
        <div class="gp-party-line">${esc(buyer.billingAddress || "—")}</div>
        <div class="gp-party-meta">
          <span>Phone: <b>${esc(buyer.phone || "—")}</b></span>
          <span>GSTIN: <b>${esc(buyer.gstin || "Unregistered")}</b></span>
          <span>Reg: <b>${esc(buyer.registrationType || "Unregistered")}</b></span>
        </div>
      </div>
      <div class="gp-party-box">
        <div class="gp-box-lbl">DELIVERY / PLACE OF SUPPLY</div>
        <div class="gp-party-line"><b>Shipping Address:</b> ${esc(buyer.shippingAddress || buyer.billingAddress || "Same as billing")}</div>
        <div class="gp-party-meta">
          <span>Place of Supply: <b>${esc(inv.placeOfSupplyState || buyer.state || "—")} (${esc(inv.placeOfSupplyCode || "—")})</b></span>
          <span>Supply Type: <b>${inv.supplyNature === "inter" ? "Interstate (IGST)" : "Intra-state (CGST+SGST)"}</b></span>
          <span>Terms: <b>${esc(inv.paymentTerms || "Due on Receipt")}</b></span>
        </div>
      </div>
    </section>
  `;
}

function buildGstItemsTableHTML(items) {
  return `
    <table class="gp-it">
      <thead>
        <tr>
          <th class="c" style="width:24px">SL</th>
          <th>Description of Goods / Services</th>
          <th style="width:62px">HSN/SAC</th>
          <th class="r" style="width:46px">Qty</th>
          <th class="r" style="width:60px">Rate</th>
          <th class="r" style="width:46px">Disc</th>
          <th class="r" style="width:66px">Taxable</th>
          <th class="r" style="width:36px">GST%</th>
          <th class="r" style="width:54px">CGST</th>
          <th class="r" style="width:54px">SGST</th>
          <th class="r" style="width:54px">IGST</th>
          <th class="r" style="width:68px">Total</th>
        </tr>
      </thead>
      <tbody>
        ${items
          .map(
            it => `
          <tr>
            <td class="c">${it.sl}</td>
            <td class="gp-desc">${esc(it.name)}</td>
            <td>${esc(it.hsnCode || "—")}</td>
            <td class="r">${fmtQty(it.qty)} ${esc(it.unit || "PCS")}</td>
            <td class="r">${fmtNum(it.unitPrice)}</td>
            <td class="r">${it.discountValue ? (it.discountUnit === "%" ? `${it.discountValue}%` : fmtNum(it.discountValue)) : "—"}</td>
            <td class="r">${fmtNum(it.taxableValue)}</td>
            <td class="r">${it.gstRate}%</td>
            <td class="r">${fmtNum(it.cgstAmount)}</td>
            <td class="r">${fmtNum(it.sgstAmount)}</td>
            <td class="r">${fmtNum(it.igstAmount)}</td>
            <td class="r"><b>${fmtNum(it.lineTotal)}</b></td>
          </tr>`
          )
          .join("")}
      </tbody>
    </table>
  `;
}

function buildRateSummaryAndTotalsHTML(inv) {
  const rateRows = inv.taxRateSnapshot || [];
  const pays = inv.payments || [];
  const upi = (state.shop?.upi || "").trim();
  const showQr = Boolean(upi && inv.dueAmount > 0.004 && window.QRCode);

  return `
    <section class="gp-bottom">
      <div class="gp-bot-left">
        <div class="gp-subhead">TAX-RATE-WISE SUMMARY</div>
        <table class="gp-rate-tbl">
          <thead>
            <tr>
              <th>Rate / Category</th>
              <th class="r">Taxable</th>
              <th class="r">CGST</th>
              <th class="r">SGST</th>
              <th class="r">IGST</th>
              <th class="r">Total Tax</th>
            </tr>
          </thead>
          <tbody>
            ${
              rateRows.length
                ? rateRows
                    .map(
                      r => `<tr>
                        <td>${r.gstRate}% (${esc(r.taxCategory)})</td>
                        <td class="r">${fmtNum(r.taxableValue)}</td>
                        <td class="r">${fmtNum(r.cgstAmount)}</td>
                        <td class="r">${fmtNum(r.sgstAmount)}</td>
                        <td class="r">${fmtNum(r.igstAmount)}</td>
                        <td class="r"><b>${fmtNum(r.totalTax)}</b></td>
                      </tr>`
                    )
                    .join("")
                : `<tr><td colspan="6" class="c">No tax breakdown</td></tr>`
            }
          </tbody>
        </table>

        <div class="gp-pay-box">
          <div class="gp-subhead">PAYMENT DETAILS</div>
          <div class="gp-pay-line">
            <span>Status: <b>${esc(inv.paymentStatus || "Due")}</b></span>
            <span>Paid: <b>${rupee(inv.paidAmount)}</b></span>
            <span>Balance Due: <b>${rupee(inv.dueAmount)}</b></span>
          </div>
          ${
            pays.length
              ? `<div class="gp-pay-hist">${pays
                  .map(p => `${esc(p.date || "")} • ${rupee(p.amt)} (${esc(p.mode)})`)
                  .join(" | ")}</div>`
              : ""
          }
          ${
            showQr
              ? `<div class="gp-qr-wrap">
                  <div class="gp-qr-img" data-gp-qr="${esc(`upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(state.shop?.name || "DRIFT")}&am=${Number(inv.dueAmount).toFixed(2)}&cu=INR&tn=${encodeURIComponent(inv.invoiceNo || "GST")}`)}"></div>
                  <div class="gp-qr-txt">
                    <b>Payment QR Code (UPI)</b>
                    <small>Scan to pay ${rupee(inv.dueAmount)}. This is a UPI payment QR code, not a government e-Invoice IRN QR.</small>
                  </div>
                </div>`
              : ""
          }
        </div>
      </div>

      <div class="gp-bot-right">
        <div class="gp-subhead">INVOICE SUMMARY</div>
        <div class="gp-sum-row"><span>Subtotal</span><b>${rupee(inv.subtotal)}</b></div>
        ${inv.discountTotal > 0 ? `<div class="gp-sum-row"><span>Discount</span><b>− ${rupee(inv.discountTotal)}</b></div>` : ""}
        <div class="gp-sum-row"><span>Taxable Value</span><b>${rupee(inv.taxableValue)}</b></div>
        ${inv.cgstTotal > 0 ? `<div class="gp-sum-row"><span>CGST</span><b>${rupee(inv.cgstTotal)}</b></div>` : ""}
        ${inv.sgstTotal > 0 ? `<div class="gp-sum-row"><span>SGST</span><b>${rupee(inv.sgstTotal)}</b></div>` : ""}
        ${inv.igstTotal > 0 ? `<div class="gp-sum-row"><span>IGST</span><b>${rupee(inv.igstTotal)}</b></div>` : ""}
        <div class="gp-sum-row"><span>Total GST</span><b>${rupee(inv.totalGst)}</b></div>
        ${inv.additionalCharges > 0 ? `<div class="gp-sum-row"><span>Additional Charges</span><b>${rupee(inv.additionalCharges)}</b></div>` : ""}
        <div class="gp-sum-row"><span>Round-Off</span><b>${rupee(inv.roundOff)}</b></div>
        <div class="gp-grand"><span>GRAND TOTAL</span><b>${rupee(inv.grandTotal)}</b></div>
        <div class="gp-words"><b>Amount in Words:</b> ${esc(inv.amountInWords || "")}</div>
      </div>
    </section>

    <footer class="gp-footer">
      <div class="gp-decl">
        ${state.shop?.upi ? `<div><b>UPI / Bank Payment:</b> UPI ID ${esc(state.shop.upi)}</div>` : ""}
        <div><b>Declaration:</b> We declare that this invoice shows the actual price of the goods/services described and that all particulars are true and correct.</div>
      </div>
      <div class="gp-sign">
        <div class="gp-sign-for">For ${esc(inv.sellerSnapshot?.legalName || inv.sellerSnapshot?.tradeName || "DRIFT")}</div>
        <div class="gp-sign-line">Authorized Signatory</div>
      </div>
    </footer>
  `;
}

function hydrateQrCodes(root) {
  root.querySelectorAll("[data-gp-qr]").forEach(el => {
    const url = el.getAttribute("data-gp-qr");
    if (url && window.QRCode) {
      el.innerHTML = "";
      new QRCode(el, { text: url, width: 54, height: 54, correctLevel: QRCode.CorrectLevel.M });
    }
  });
}

function measureSafeA4Height() {
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;left:-9999px;top:0;width:194mm;height:276mm;visibility:hidden;pointer-events:none;";
  document.body.appendChild(probe);
  const h = probe.getBoundingClientRect().height;
  probe.remove();
  return h || 1040;
}

export function buildGstInvoiceDOM(inv) {
  const safeH = measureSafeA4Height();
  const items = inv.items || [];

  // Measure full single page first
  const host = document.createElement("div");
  host.className = "gp-measure-host";
  host.style.cssText = "position:fixed;left:-9999px;top:0;width:194mm;visibility:hidden;pointer-events:none;";

  const fullPage = document.createElement("div");
  fullPage.className = "gst-print-page";
  fullPage.innerHTML =
    buildGstHeaderHTML(inv, false) +
    buildGstItemsTableHTML(items) +
    buildRateSummaryAndTotalsHTML(inv);
  host.appendChild(fullPage);
  document.body.appendChild(host);

  const fullHeight = fullPage.getBoundingClientRect().height;
  if (fullHeight <= safeH || items.length <= 1) {
    host.remove();
    const wrap = document.createElement("div");
    wrap.appendChild(fullPage);
    hydrateQrCodes(wrap);
    return wrap;
  }

  // Multi-page pagination between complete item rows with repeated headers
  const rowHeights = [...fullPage.querySelectorAll("table.gp-it tbody tr")].map(
    tr => tr.getBoundingClientRect().height
  );
  const headerPlusTheadH =
    fullPage.querySelector(".gp-head").getBoundingClientRect().height +
    fullPage.querySelector(".gp-parties").getBoundingClientRect().height +
    fullPage.querySelector("table.gp-it thead").getBoundingClientRect().height +
    28;
  const footerSummaryH =
    fullPage.querySelector(".gp-bottom").getBoundingClientRect().height +
    fullPage.querySelector(".gp-footer").getBoundingClientRect().height +
    20;

  host.remove();

  // Chunk items across pages
  const chunks = [];
  let idx = 0;
  while (idx < items.length) {
    const isFirst = chunks.length === 0;
    const availH = safeH - (isFirst ? headerPlusTheadH : 75);
    let acc = 0;
    const pageItems = [];
    while (idx < items.length) {
      const rh = rowHeights[idx] || 22;
      if (pageItems.length > 0 && acc + rh > availH) break;
      pageItems.push(items[idx]);
      acc += rh;
      idx++;
    }
    chunks.push({ pageItems, usedH: acc });
  }

  // Check if summary/footer fits on the last page; if not, push an extra page for summary/footer
  const lastChunk = chunks[chunks.length - 1];
  const lastOverhead = chunks.length === 1 ? headerPlusTheadH : 75;
  const summaryFitsLast = lastOverhead + lastChunk.usedH + footerSummaryH <= safeH;
  const totalPages = summaryFitsLast ? chunks.length : chunks.length + 1;

  const wrap = document.createElement("div");
  chunks.forEach((c, pIdx) => {
    const pg = document.createElement("div");
    pg.className = `gst-print-page ${pIdx < totalPages - 1 ? "gst-page-break" : ""}`;
    pg.innerHTML =
      buildGstHeaderHTML(inv, pIdx > 0, pIdx + 1, totalPages) +
      buildGstItemsTableHTML(c.pageItems) +
      (pIdx === chunks.length - 1 && summaryFitsLast ? buildRateSummaryAndTotalsHTML(inv) : "");
    wrap.appendChild(pg);
  });

  if (!summaryFitsLast) {
    const pg = document.createElement("div");
    pg.className = "gst-print-page";
    pg.innerHTML =
      buildGstHeaderHTML(inv, true, totalPages, totalPages) +
      buildRateSummaryAndTotalsHTML(inv);
    wrap.appendChild(pg);
  }

  hydrateQrCodes(wrap);
  return wrap;
}

let prevTitle = "";

export function prepareGstPrint(inv) {
  cleanupGstPrint();
  const dom = buildGstInvoiceDOM(inv);
  dom.id = GST_PRINT_CONTAINER_ID;
  document.body.appendChild(dom);
  document.body.classList.add("has-gst-print");
  prevTitle = document.title;
  document.title = getGstPdfFilename(inv.invoiceNo || "DRAFT").replace(/\.pdf$/i, "");
}

export function cleanupGstPrint() {
  document.body.classList.remove("has-gst-print");
  const el = document.getElementById(GST_PRINT_CONTAINER_ID);
  if (el) el.remove();
  if (prevTitle) {
    document.title = prevTitle;
    prevTitle = "";
  }
}
