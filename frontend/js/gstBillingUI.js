// frontend/js/gstBillingUI.js - Phase 5 Complete GST Invoice Form & Lifecycle Controller

import { $, esc, toast, makeSplit } from "./ui.js";
import { rupee, num, mkPay, sumPays } from "./billing.js";
import { state } from "./state.js";
import { auth } from "./auth.js";
import { INDIAN_STATES } from "./gstConfigUI.js";
import { calculateGstInvoice, amountInWords, toPaise, fromPaise } from "./gstEngine.js";
import { buildGstInvoiceDOM, prepareGstPrint, cleanupGstPrint, getGstPdfFilename } from "./gstPrint.js";

let currentInvoiceId = null;
let currentLoadedInvoice = null;
let currentLifecycle = "Draft";
let currentIdempotencyKey = "";
let giPayModeChoice = "full"; // "full" | "adv" | "due" | "split"
let lastGrandTotal = 0;

const giSplit = makeSplit(
  $("giSplitBox"),
  () => Math.max(0, lastGrandTotal),
  () => {
    if ($("giPaidInput")) $("giPaidInput").value = String(giSplit.sum() || 0);
    recalcGstInvoiceUI();
  },
  false
);

function generateIdempotencyKey() {
  return "gi_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 10);
}

function populatePosStates() {
  const sel = $("giPosState");
  if (!sel || sel.options.length > 0) return;
  sel.innerHTML = INDIAN_STATES.map(
    ([code, name]) => `<option value="${esc(name)}" data-code="${code}">${esc(name)} (${code})</option>`
  ).join("");
}

export function populateGstCustomerPicker() {
  const sel = $("giCustomerPick");
  if (!sel) return;
  const active = (state.customers || []).filter(c => c.isActive);
  sel.innerHTML =
    `<option value="">Select saved customer…</option>` +
    active
      .map(c => `<option value="${esc(c.id)}">${esc(c.name)}${c.gstin ? ` • ${esc(c.gstin)}` : ""}${c.phone ? ` (${esc(c.phone)})` : ""}</option>`)
      .join("");
}

export function refreshSellerSnapshotCard() {
  const gs = state.gstSettings || {};
  if ($("giSellerName")) $("giSellerName").textContent = gs.legalName || gs.tradeName || state.shop?.name || "DRIFT";
  if ($("giSellerGstin")) $("giSellerGstin").textContent = gs.gstin ? `GSTIN: ${gs.gstin}` : "GSTIN not set";
  if ($("giSellerAddr")) $("giSellerAddr").textContent = gs.businessAddress || state.shop?.address || "—";
  if ($("giSellerState")) $("giSellerState").textContent = `State: ${gs.state || "West Bengal"} (${gs.stateCode || "19"})`;
}

function makeGstItemRow(item = {}) {
  const tr = document.createElement("tr");
  tr.dataset.productId = item.productId || "";
  tr.dataset.prodGstRate = item.prodGstRate !== undefined ? String(item.prodGstRate) : "";
  tr.dataset.overrideConfirmed = item.overrideConfirmed ? "true" : "false";
  tr.dataset.overrideReason = item.overrideReason || "";

  const defaultPriceType = item.priceType || state.gstSettings?.defaultPriceType || "exclusive";
  const unitVal = String(item.unit || "PCS").trim().toUpperCase() || "PCS";
  const unitOpts = ["PCS", "SET", "PAIR", "MTR", "LTR", "JOB"];
  if (!unitOpts.includes(unitVal)) unitOpts.push(unitVal);
  const unitOptionsHtml = unitOpts
    .map(u => `<option value="${esc(u)}" ${u === unitVal ? "selected" : ""}>${esc(u)}</option>`)
    .join("");

  tr.innerHTML = `
    <td class="gi-sl">1</td>
    <td><input class="gi-name" list="prods" placeholder="Select or type product" value="${esc(item.name || "")}"></td>
    <td><input class="gi-hsn" maxlength="8" placeholder="HSN/SAC" value="${esc(item.hsnCode || "")}"></td>
    <td><input class="gi-qty" type="number" min="0" step="0.01" value="${item.qty ?? 1}"></td>
    <td><select class="gi-unit">${unitOptionsHtml}</select></td>
    <td><input class="gi-price" type="number" min="0" step="0.01" value="${item.unitPrice ?? ""}" placeholder="0"></td>
    <td>
      <select class="gi-ptype">
        <option value="exclusive" ${defaultPriceType === "exclusive" ? "selected" : ""}>Excl.</option>
        <option value="inclusive" ${defaultPriceType === "inclusive" ? "selected" : ""}>Incl.</option>
      </select>
    </td>
    <td>
      <div class="gc-inline">
        <input class="gi-disc" type="number" min="0" step="0.01" value="${item.discountValue ?? 0}">
        <select class="gi-disc-u">
          <option value="₹" ${item.discountUnit === "%" ? "" : "selected"}>₹</option>
          <option value="%" ${item.discountUnit === "%" ? "selected" : ""}>%</option>
        </select>
      </div>
    </td>
    <td><input class="gi-gst" type="number" min="0" max="100" step="0.01" value="${item.gstRate ?? 18}"></td>
    <td class="r gi-taxable">₹0.00</td>
    <td class="r gi-cgst">₹0.00</td>
    <td class="r gi-sgst">₹0.00</td>
    <td class="r gi-igst">₹0.00</td>
    <td class="r"><b class="gi-ltot">₹0.00</b></td>
    <td><button type="button" class="btn small danger gi-del">×</button></td>
  `;
  return tr;
}

function renumberRows() {
  [...document.querySelectorAll("#giRows tr")].forEach((tr, i) => {
    const sl = tr.querySelector(".gi-sl");
    if (sl) sl.textContent = String(i + 1);
  });
}

function collectGstLines() {
  return [...document.querySelectorAll("#giRows tr")].map(tr => ({
    tr,
    payload: {
      productId: tr.dataset.productId || "",
      name: tr.querySelector(".gi-name")?.value.trim() || "",
      hsnCode: tr.querySelector(".gi-hsn")?.value.trim() || "",
      qty: Number(tr.querySelector(".gi-qty")?.value || 0),
      unit: tr.querySelector(".gi-unit")?.value.trim() || "PCS",
      unitPrice: Number(tr.querySelector(".gi-price")?.value || 0),
      priceType: tr.querySelector(".gi-ptype")?.value || "exclusive",
      discountValue: Number(tr.querySelector(".gi-disc")?.value || 0),
      discountUnit: tr.querySelector(".gi-disc-u")?.value || "₹",
      gstRate: Number(tr.querySelector(".gi-gst")?.value || 0),
      taxCategory: Number(tr.querySelector(".gi-gst")?.value || 0) === 0 ? "Exempt" : "Taxable",
      overrideConfirmed: tr.dataset.overrideConfirmed === "true",
      overrideReason: tr.dataset.overrideReason || ""
    }
  }));
}

export function recalcGstInvoiceUI() {
  const rowPairs = collectGstLines();
  const gs = state.gstSettings || {};
  const sellerCode = String(gs.stateCode || "19").padStart(2, "0");
  const posCode = String($("giPosCode")?.value || sellerCode).padStart(2, "0");
  const pricingMode = $("giPricingMode")?.value || "exclusive";
  const roundOffMode = gs.roundOffMode || "nearest";

  if ($("giItemCount")) $("giItemCount").textContent = `${rowPairs.length} item${rowPairs.length === 1 ? "" : "s"}`;

  const res = calculateGstInvoice({
    items: rowPairs.map(r => r.payload),
    pricingMode,
    sellerStateCode: sellerCode,
    placeOfSupplyCode: posCode,
    invoiceDiscount: {
      value: Number($("giInvDisc")?.value || 0),
      unit: $("giInvDiscUnit")?.value || "₹"
    },
    roundOffMode: "none"
  });

  if (!res.valid) return;

  if ($("giSupplyBadge")) {
    $("giSupplyBadge").textContent =
      res.supplyNature === "inter" ? "Interstate (IGST)" : "Intra-state (CGST + SGST)";
  }

  rowPairs.forEach((pair, i) => {
    const l = res.lines[i];
    if (!l) return;
    pair.tr.querySelector(".gi-taxable").textContent = rupee(l.taxableValue);
    pair.tr.querySelector(".gi-cgst").textContent = rupee(l.cgstAmount);
    pair.tr.querySelector(".gi-sgst").textContent = rupee(l.sgstAmount);
    pair.tr.querySelector(".gi-igst").textContent = rupee(l.igstAmount);
    pair.tr.querySelector(".gi-ltot").textContent = rupee(l.lineTotal);
  });

  const addCharges = Math.max(0, Number($("giAddCharges")?.value || 0));
  const preRoundPaise = toPaise(res.totals.rawTotal) + toPaise(addCharges);
  let grandPaise = preRoundPaise;
  if (roundOffMode === "nearest") grandPaise = Math.round(preRoundPaise / 100) * 100;
  else if (roundOffMode === "up") grandPaise = Math.ceil(preRoundPaise / 100) * 100;
  else if (roundOffMode === "down") grandPaise = Math.floor(preRoundPaise / 100) * 100;

  const roundOff = fromPaise(grandPaise - preRoundPaise);
  const grandTotal = fromPaise(grandPaise);
  lastGrandTotal = grandTotal;

  if ($("giOutSub")) $("giOutSub").textContent = rupee(res.totals.grossTotal);
  if ($("giOutDisc")) $("giOutDisc").textContent = rupee(res.totals.discountTotal);
  if ($("giOutTaxable")) $("giOutTaxable").textContent = rupee(res.totals.taxableValue);
  if ($("giOutCgst")) $("giOutCgst").textContent = rupee(res.totals.cgstTotal);
  if ($("giOutSgst")) $("giOutSgst").textContent = rupee(res.totals.sgstTotal);
  if ($("giOutIgst")) $("giOutIgst").textContent = rupee(res.totals.igstTotal);
  if ($("giOutGst")) $("giOutGst").textContent = rupee(res.totals.totalTax);
  if ($("giOutRound")) $("giOutRound").textContent = rupee(roundOff);
  if ($("giOutGrand")) $("giOutGrand").textContent = rupee(grandTotal);
  if ($("giOutWords")) $("giOutWords").textContent = amountInWords(grandTotal);

  if (currentLifecycle === "Draft") {
    let paid = grandTotal;
    if (giPayModeChoice === "due") paid = 0;
    else if (giPayModeChoice === "adv" || giPayModeChoice === "split") {
      const raw = $("giPaidInput")?.value.trim();
      paid = raw === "" ? 0 : Math.min(grandTotal, Math.max(0, Number(raw) || 0));
    }
    const due = Math.max(0, Math.round((grandTotal - paid) * 100) / 100);
    if ($("giPayStatus")) $("giPayStatus").textContent = due <= 0.004 ? "Paid" : paid > 0 ? "Partial" : "Due";
    if ($("giDueOut")) $("giDueOut").textContent = rupee(due);
  }
}

function setFormReadOnly(locked) {
  const tab = $("tab-gst");
  if (!tab) return;
  tab.querySelectorAll("input, select, button.gi-del, #giAddRowBtn, #giSaveDraftBtn, #giFinalizeBtn").forEach(el => {
    if (el.id === "giInvNo") return;
    el.disabled = locked;
  });
  if ($("giRcvBox")) {
    $("giRcvBox").hidden = !(currentLifecycle === "Finalized" && num($("giDueOut")?.textContent) > 0.004);
  }
}

export function newGstInvoice() {
  const gs = state.gstSettings || {};
  currentInvoiceId = null;
  currentLoadedInvoice = null;
  currentLifecycle = "Draft";
  currentIdempotencyKey = generateIdempotencyKey();
  giPayModeChoice = "full";

  populatePosStates();
  populateGstCustomerPicker();
  refreshSellerSnapshotCard();

  if ($("giLifecyclePill")) $("giLifecyclePill").textContent = "NEW GST DRAFT";
  if ($("giTitle")) $("giTitle").textContent = "GST Tax Invoice";
  if ($("giInvNo")) $("giInvNo").value = "DRAFT (Auto on Finalize)";
  if ($("giDate")) $("giDate").value = new Date().toISOString().slice(0, 10);
  if ($("giFy")) $("giFy").value = gs.financialYear || "26-27";
  if ($("giDocType")) $("giDocType").value = gs.registrationType === "Composition" ? "Bill of Supply" : "Tax Invoice";
  if ($("giPosState")) $("giPosState").value = gs.state || "West Bengal";
  if ($("giPosCode")) $("giPosCode").value = gs.stateCode || "19";
  if ($("giPricingMode")) $("giPricingMode").value = gs.defaultPriceType || "exclusive";
  if ($("giPayTerms")) $("giPayTerms").value = gs.defaultPaymentTerms || "Due on Receipt";
  if ($("giReverseCharge")) $("giReverseCharge").checked = false;

  if ($("giCustomerPick")) $("giCustomerPick").value = "";
  ["giBuyerName", "giBuyerPhone", "giBuyerGstin", "giBuyerCar", "giBuyerBillAddr", "giBuyerShipAddr"].forEach(id => {
    if ($(id)) $(id).value = "";
  });
  if ($("giBuyerRegType")) $("giBuyerRegType").value = "Unregistered";
  if ($("giInvDisc")) $("giInvDisc").value = "0";
  if ($("giAddCharges")) $("giAddCharges").value = "0";
  if ($("giPaidInput")) $("giPaidInput").value = "";
  if ($("giPayHistory")) $("giPayHistory").innerHTML = "";
  if ($("giCancelInvBtn")) $("giCancelInvBtn").hidden = true;
  if ($("giBanner")) {
    $("giBanner").hidden = Boolean(gs.gstEnabled);
    $("giBanner").textContent = gs.gstEnabled
      ? ""
      : "GST Billing is currently disabled in GST Settings. You can save Drafts, or enable GST Billing in ⚙ GST Settings before finalizing.";
  }

  document.querySelectorAll("#giPayType button").forEach(b => b.classList.toggle("on", b.dataset.gpk === "full"));
  if ($("giSplitBox")) $("giSplitBox").hidden = true;
  if ($("giModeRow")) $("giModeRow").hidden = false;
  giSplit.reset();

  const tbody = $("giRows");
  if (tbody) {
    tbody.innerHTML = "";
    tbody.appendChild(makeGstItemRow({ qty: 1 }));
    renumberRows();
  }

  setFormReadOnly(false);
  recalcGstInvoiceUI();
}

export function loadGstInvoice(inv) {
  if (!inv) return;
  currentInvoiceId = inv.id;
  currentLoadedInvoice = inv;
  currentLifecycle = inv.lifecycleStatus || "Draft";
  currentIdempotencyKey = inv.idempotencyKey || generateIdempotencyKey();

  populatePosStates();
  populateGstCustomerPicker();
  refreshSellerSnapshotCard();

  if ($("giLifecyclePill")) $("giLifecyclePill").textContent = `GST INVOICE • ${currentLifecycle.toUpperCase()}`;
  if ($("giTitle")) $("giTitle").textContent = `${inv.documentType || "Tax Invoice"} • ${inv.invoiceNo}`;
  if ($("giInvNo")) $("giInvNo").value = inv.invoiceNo;
  if ($("giDate")) $("giDate").value = inv.invoiceDate || "";
  if ($("giFy")) $("giFy").value = inv.financialYear || "26-27";
  if ($("giDocType")) $("giDocType").value = inv.documentType || "Tax Invoice";
  if ($("giPosState")) $("giPosState").value = inv.placeOfSupplyState || "";
  if ($("giPosCode")) $("giPosCode").value = inv.placeOfSupplyCode || "";
  if ($("giPricingMode")) $("giPricingMode").value = inv.pricingMode || "exclusive";
  if ($("giPayTerms")) $("giPayTerms").value = inv.paymentTerms || "";
  if ($("giReverseCharge")) $("giReverseCharge").checked = Boolean(inv.reverseCharge);

  const b = inv.buyerSnapshot || {};
  if ($("giCustomerPick")) $("giCustomerPick").value = inv.customerId || "";
  if ($("giBuyerName")) $("giBuyerName").value = b.name || "";
  if ($("giBuyerPhone")) $("giBuyerPhone").value = b.phone || "";
  if ($("giBuyerGstin")) $("giBuyerGstin").value = b.gstin || "";
  if ($("giBuyerRegType")) $("giBuyerRegType").value = b.registrationType || "Unregistered";
  if ($("giBuyerCar")) $("giBuyerCar").value = b.carNo || "";
  if ($("giBuyerBillAddr")) $("giBuyerBillAddr").value = b.billingAddress || "";
  if ($("giBuyerShipAddr")) $("giBuyerShipAddr").value = b.shippingAddress || "";

  if ($("giAddCharges")) $("giAddCharges").value = String(inv.additionalCharges || 0);
  if ($("giPaidInput")) $("giPaidInput").value = String(inv.paidAmount || 0);
  if ($("giPayStatus")) $("giPayStatus").textContent = inv.paymentStatus || "Due";
  if ($("giDueOut")) $("giDueOut").textContent = rupee(inv.dueAmount || 0);

  if ($("giPayHistory")) {
    const pays = inv.payments || [];
    $("giPayHistory").innerHTML = pays.length
      ? `<div class="ph-t">Payment history</div>` +
        pays.map(p => `<div>${esc(p.date || "")} • ${esc(p.kind || "Payment")} ${rupee(p.amt)} (${esc(p.mode)})</div>`).join("")
      : "";
  }

  const tbody = $("giRows");
  if (tbody) {
    tbody.innerHTML = "";
    (inv.items || []).forEach(it => tbody.appendChild(makeGstItemRow(it)));
    renumberRows();
  }

  if ($("giCancelInvBtn")) {
    $("giCancelInvBtn").hidden = !(currentLifecycle === "Finalized" && (auth.user?.role || "Admin") === "Admin");
  }
  if ($("giBanner")) {
    const isLocked = currentLifecycle === "Finalized" || currentLifecycle === "Cancelled";
    $("giBanner").hidden = !isLocked;
    $("giBanner").textContent =
      currentLifecycle === "Finalized"
        ? "This GST invoice is Finalized and immutable. Tax values cannot be edited; corrections require a Credit/Debit Note or authorized Cancellation."
        : currentLifecycle === "Cancelled"
          ? `This GST invoice was Cancelled (${inv.cancelReason || "No reason"}).`
          : "";
  }

  recalcGstInvoiceUI();
  setFormReadOnly(currentLifecycle !== "Draft");
}

function buildPaymentsPayload() {
  if (giPayModeChoice === "due") return [];
  if (giPayModeChoice === "split") {
    const parts = giSplit.alloc(lastGrandTotal);
    const totalSum = sumPays(parts);
    const kind = totalSum < lastGrandTotal - 0.004 ? "Advance" : "Payment";
    return parts.map((p, idx) => ({
      ...mkPay(p.amt, p.mode, kind),
      paymentKey: `${currentIdempotencyKey}_split_${idx}_${p.mode}_${p.amt}`
    }));
  }
  const raw = $("giPaidInput")?.value.trim();
  const amt = raw === "" ? lastGrandTotal : Math.min(lastGrandTotal, Math.max(0, Number(raw) || 0));
  if (amt <= 0) return [];
  const kind = amt < lastGrandTotal - 0.004 ? "Advance" : "Payment";
  return [
    {
      ...mkPay(amt, $("giPayMode")?.value || "Cash", kind),
      paymentKey: `${currentIdempotencyKey}_pay_${amt}`
    }
  ];
}

async function submitGstInvoice(finalize) {
  const rowPairs = collectGstLines().filter(r => r.payload.name || r.payload.unitPrice > 0);
  if (!rowPairs.length) {
    toast("Add at least one item before saving");
    return;
  }

  const payload = {
    idempotencyKey: currentIdempotencyKey,
    documentType: $("giDocType")?.value || "Tax Invoice",
    invoiceDate: $("giDate")?.value || new Date().toISOString().slice(0, 10),
    financialYear: $("giFy")?.value.trim() || "26-27",
    paymentTerms: $("giPayTerms")?.value.trim() || "Due on Receipt",
    reverseCharge: Boolean($("giReverseCharge")?.checked),
    placeOfSupplyState: $("giPosState")?.value || "",
    placeOfSupplyCode: $("giPosCode")?.value.trim() || "",
    pricingMode: $("giPricingMode")?.value || "exclusive",
    customerId: $("giCustomerPick")?.value || "",
    buyer: {
      name: $("giBuyerName")?.value.trim() || "Walk-in Customer",
      phone: $("giBuyerPhone")?.value.trim() || "",
      gstin: $("giBuyerGstin")?.value.trim().toUpperCase() || "",
      registrationType: $("giBuyerRegType")?.value || "Unregistered",
      carNo: $("giBuyerCar")?.value.trim().toUpperCase() || "",
      billingAddress: $("giBuyerBillAddr")?.value.trim() || "",
      shippingAddress: $("giBuyerShipAddr")?.value.trim() || ""
    },
    invoiceDiscount: {
      value: Number($("giInvDisc")?.value || 0),
      unit: $("giInvDiscUnit")?.value || "₹"
    },
    additionalCharges: Number($("giAddCharges")?.value || 0),
    payments: buildPaymentsPayload(),
    items: rowPairs.map(r => r.payload)
  };

  try {
    $("giSaveDraftBtn").disabled = true;
    $("giFinalizeBtn").disabled = true;
    const saved = await state.saveGstInvoice(payload, currentInvoiceId, finalize);
    if (saved) {
      loadGstInvoice(saved);
      toast(finalize ? `Finalized GST Invoice ${saved.invoiceNo}` : `Saved Draft ${saved.invoiceNo}`);
    }
  } catch (err) {
    toast(err.message || "Could not save GST invoice");
  } finally {
    setFormReadOnly(currentLifecycle !== "Draft");
  }
}

export function getCurrentGstInvoiceForPrint() {
  // For finalized or cancelled invoices, ALWAYS use the saved historical snapshot without recalculating
  if (currentLoadedInvoice && currentLifecycle !== "Draft") {
    return currentLoadedInvoice;
  }

  // For Drafts, build a live Draft snapshot using gstEngine
  const gs = state.gstSettings || {};
  const rowPairs = collectGstLines().filter(r => r.payload.name || r.payload.unitPrice > 0);
  const sellerCode = String(gs.stateCode || "19").padStart(2, "0");
  const posCode = String($("giPosCode")?.value || sellerCode).padStart(2, "0");
  const pricingMode = $("giPricingMode")?.value || "exclusive";
  const roundOffMode = gs.roundOffMode || "nearest";

  const calc = calculateGstInvoice({
    items: rowPairs.map(r => r.payload),
    pricingMode,
    sellerStateCode: sellerCode,
    placeOfSupplyCode: posCode,
    invoiceDiscount: {
      value: Number($("giInvDisc")?.value || 0),
      unit: $("giInvDiscUnit")?.value || "₹"
    },
    roundOffMode: "none"
  });

  const addCharges = Math.max(0, Number($("giAddCharges")?.value || 0));
  const preRoundPaise = toPaise(calc.valid ? calc.totals.rawTotal : 0) + toPaise(addCharges);
  let grandPaise = preRoundPaise;
  if (roundOffMode === "nearest") grandPaise = Math.round(preRoundPaise / 100) * 100;
  else if (roundOffMode === "up") grandPaise = Math.ceil(preRoundPaise / 100) * 100;
  else if (roundOffMode === "down") grandPaise = Math.floor(preRoundPaise / 100) * 100;

  const grandTotal = fromPaise(grandPaise);
  const roundOff = fromPaise(grandPaise - preRoundPaise);
  const pays = buildPaymentsPayload();
  const paidAmount = sumPays(pays);
  const dueAmount = Math.max(0, Math.round((grandTotal - paidAmount) * 100) / 100);

  return {
    id: currentInvoiceId || "draft",
    invoiceNo: $("giInvNo")?.value || "DRAFT",
    lifecycleStatus: "Draft",
    documentType: $("giDocType")?.value || "Tax Invoice",
    invoiceDate: $("giDate")?.value || new Date().toISOString().slice(0, 10),
    financialYear: $("giFy")?.value || "26-27",
    paymentTerms: $("giPayTerms")?.value || "Due on Receipt",
    reverseCharge: Boolean($("giReverseCharge")?.checked),
    placeOfSupplyState: $("giPosState")?.value || "",
    placeOfSupplyCode: posCode,
    supplyNature: calc.valid ? calc.supplyNature : "intra",
    sellerSnapshot: {
      legalName: gs.legalName || gs.tradeName || state.shop?.name || "DRIFT",
      tradeName: gs.tradeName || "DRIFT",
      gstin: gs.gstin || "",
      registrationType: gs.registrationType || "Regular",
      address: gs.businessAddress || state.shop?.address || "",
      state: gs.state || "West Bengal",
      stateCode: sellerCode
    },
    buyerSnapshot: {
      name: $("giBuyerName")?.value.trim() || "Walk-in Customer",
      phone: $("giBuyerPhone")?.value.trim() || "",
      gstin: $("giBuyerGstin")?.value.trim().toUpperCase() || "",
      registrationType: $("giBuyerRegType")?.value || "Unregistered",
      billingAddress: $("giBuyerBillAddr")?.value.trim() || "",
      shippingAddress: $("giBuyerShipAddr")?.value.trim() || ""
    },
    items: calc.valid ? calc.lines : [],
    taxRateSnapshot: calc.valid ? calc.rateSummary : [],
    subtotal: calc.valid ? calc.totals.grossTotal : 0,
    discountTotal: calc.valid ? calc.totals.discountTotal : 0,
    taxableValue: calc.valid ? calc.totals.taxableValue : 0,
    cgstTotal: calc.valid ? calc.totals.cgstTotal : 0,
    sgstTotal: calc.valid ? calc.totals.sgstTotal : 0,
    igstTotal: calc.valid ? calc.totals.igstTotal : 0,
    totalGst: calc.valid ? calc.totals.totalTax : 0,
    additionalCharges: addCharges,
    roundOff,
    grandTotal,
    amountInWords: amountInWords(grandTotal),
    paymentStatus: dueAmount <= 0.004 ? "Paid" : paidAmount > 0 ? "Partial" : "Due",
    paidAmount,
    dueAmount,
    payments: pays
  };
}

export function initGstBillingUI() {
  populatePosStates();
  populateGstCustomerPicker();

  $("giPosState")?.addEventListener("change", e => {
    const code = e.target.selectedOptions?.[0]?.dataset?.code;
    if (code && $("giPosCode")) $("giPosCode").value = code;
    recalcGstInvoiceUI();
  });

  $("giCustomerPick")?.addEventListener("change", e => {
    const c = (state.customers || []).find(x => x.id === e.target.value);
    if (!c) return;
    $("giBuyerName").value = c.name || "";
    $("giBuyerPhone").value = c.phone || "";
    $("giBuyerGstin").value = c.gstin || "";
    $("giBuyerRegType").value = c.registrationType || "Unregistered";
    $("giBuyerCar").value = c.carNo || "";
    $("giBuyerBillAddr").value = c.billingAddress || "";
    $("giBuyerShipAddr").value = c.shippingAddress || "";
    if (c.state && $("giPosState")) $("giPosState").value = c.state;
    if (c.stateCode && $("giPosCode")) $("giPosCode").value = c.stateCode;
    recalcGstInvoiceUI();
  });

  $("giAddRowBtn")?.addEventListener("click", () => {
    $("giRows")?.appendChild(makeGstItemRow({ qty: 1 }));
    renumberRows();
    recalcGstInvoiceUI();
  });

  $("giRows")?.addEventListener("change", e => {
    const tr = e.target.closest("tr");
    if (!tr) return;

    if (e.target.classList.contains("gi-name")) {
      const p = (state.products || []).find(x => x.name.toLowerCase() === e.target.value.trim().toLowerCase());
      if (p) {
        tr.dataset.productId = p.id;
        tr.dataset.prodGstRate = p.gstConfigured ? String(p.gstRate) : "";
        tr.dataset.overrideConfirmed = "false";
        tr.querySelector(".gi-hsn").value = p.hsnCode || "";
        const unitSel = tr.querySelector(".gi-unit");
        const prodUnit = String(p.unit || "PCS").trim().toUpperCase() || "PCS";
        if (![...unitSel.options].some(o => o.value === prodUnit)) {
          unitSel.add(new Option(prodUnit, prodUnit));
        }
        unitSel.value = prodUnit;
        tr.querySelector(".gi-price").value = p.gstSellingPriceOverride != null ? p.gstSellingPriceOverride : p.price;
        if (p.gstConfigured) {
          tr.querySelector(".gi-ptype").value = p.gstPriceType || "exclusive";
          tr.querySelector(".gi-gst").value = String(p.gstRate);
        }
      }
    }

    if (e.target.classList.contains("gi-gst")) {
      const orig = tr.dataset.prodGstRate;
      const nextVal = Number(e.target.value);
      if (orig !== "" && Number(orig) !== nextVal) {
        const reason = prompt(`Product's configured GST rate is ${orig}%. Confirm overriding to ${nextVal}% on this invoice only by entering a reason:`);
        if (reason === null) {
          e.target.value = orig;
          tr.dataset.overrideConfirmed = "false";
          tr.dataset.overrideReason = "";
        } else {
          tr.dataset.overrideConfirmed = "true";
          tr.dataset.overrideReason = reason.trim() || "Authorized invoice override";
        }
      }
    }

    recalcGstInvoiceUI();
  });

  $("giRows")?.addEventListener("input", recalcGstInvoiceUI);
  $("giRows")?.addEventListener("click", e => {
    const del = e.target.closest(".gi-del");
    if (!del) return;
    if ($("giRows").children.length <= 1) return;
    del.closest("tr").remove();
    renumberRows();
    recalcGstInvoiceUI();
  });

  ["giPosCode", "giPricingMode", "giInvDisc", "giInvDiscUnit", "giAddCharges", "giPaidInput"].forEach(id => {
    $(id)?.addEventListener("input", recalcGstInvoiceUI);
    $(id)?.addEventListener("change", recalcGstInvoiceUI);
  });

  $("giPayType")?.addEventListener("click", e => {
    const b = e.target.closest("[data-gpk]");
    if (!b) return;
    giPayModeChoice = b.dataset.gpk;
    document.querySelectorAll("#giPayType button").forEach(x => x.classList.toggle("on", x === b));
    $("giSplitBox").hidden = giPayModeChoice !== "split";
    $("giModeRow").hidden = giPayModeChoice === "due" || giPayModeChoice === "split";
    if (giPayModeChoice === "full") $("giPaidInput").value = "";
    else if (giPayModeChoice === "due") $("giPaidInput").value = "0";
    else if (giPayModeChoice === "split") giSplit.reset();
    recalcGstInvoiceUI();
  });

  $("giNewBtn")?.addEventListener("click", newGstInvoice);
  $("giPreviewBtn")?.addEventListener("click", () => {
    const inv = getCurrentGstInvoiceForPrint();
    if (!inv.items || !inv.items.length) {
      toast("Add at least one item to preview");
      return;
    }
    const content = $("gstPrevContent");
    if (content) {
      content.innerHTML = "";
      content.appendChild(buildGstInvoiceDOM(inv));
    }
    if ($("gstPrevTitle")) {
      $("gstPrevTitle").textContent = `Preview — ${getGstPdfFilename(inv.invoiceNo)}`;
    }
    $("gstPrevDlg")?.showModal();
  });
  $("gstPrevCloseBtn")?.addEventListener("click", () => $("gstPrevDlg")?.close());
  $("gstPrevPrintBtn")?.addEventListener("click", () => {
    $("gstPrevDlg")?.close();
    window.print();
  });
  $("giPrintBtn")?.addEventListener("click", () => window.print());
  $("giDownloadPdfBtn")?.addEventListener("click", () => {
    const inv = getCurrentGstInvoiceForPrint();
    toast(`Choose "Save as PDF" (${getGstPdfFilename(inv.invoiceNo)})`);
    setTimeout(() => window.print(), 120);
  });
  $("giSaveDraftBtn")?.addEventListener("click", () => submitGstInvoice(false));
  $("giFinalizeBtn")?.addEventListener("click", () => {
    if (confirm("Finalize this GST invoice? Finalized invoices get an official GST number and cannot be edited.")) {
      submitGstInvoice(true);
    }
  });

  $("giRcvBtn")?.addEventListener("click", async () => {
    if (!currentInvoiceId) return;
    const amt = Number($("giRcvAmt")?.value || 0);
    if (amt <= 0) {
      toast("Enter a valid payment amount");
      return;
    }
    try {
      const updated = await state.recordGstInvoicePayment(currentInvoiceId, {
        ...mkPay(amt, $("giRcvMode")?.value || "Cash", "Payment"),
        paymentKey: `rcv_${Date.now()}_${amt}`
      });
      $("giRcvAmt").value = "";
      loadGstInvoice(updated);
      toast("Payment recorded");
    } catch (err) {
      toast(err.message || "Failed to record payment");
    }
  });

  $("giCancelInvBtn")?.addEventListener("click", async () => {
    if (!currentInvoiceId) return;
    const reason = prompt("Enter reason for cancelling this GST invoice:");
    if (!reason || !reason.trim()) return;
    try {
      const updated = await state.cancelGstInvoice(currentInvoiceId, reason.trim());
      loadGstInvoice(updated);
      toast("GST invoice cancelled");
    } catch (err) {
      toast(err.message || "Cancel failed");
    }
  });

  state.on("customers:updated", populateGstCustomerPicker);
  state.on("gst:settings_updated", refreshSellerSnapshotCard);

  newGstInvoice();
}
