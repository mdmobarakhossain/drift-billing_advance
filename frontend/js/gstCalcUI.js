// frontend/js/gstCalcUI.js - Standalone GST Calculator UI

import { $, esc, toast } from "./ui.js";
import { rupee } from "./billing.js";
import { state } from "./state.js";
import { calculateGstInvoice } from "./gstEngine.js";

let gcMode = "single"; // "single" | "multi"
let gcPricing = "exclusive"; // "exclusive" | "inclusive"
let gcSupply = "intra"; // "intra" | "inter"
let lastResult = null;

function getRateOptionsHTML(selectedRate = 18) {
  const rates = (state.gstRates || []).filter(r => r.isActive);
  if (!rates.length) {
    return [0, 5, 12, 18, 28, 40]
      .map(v => `<option value="${v}" data-cat="${v === 0 ? "Exempt" : "Taxable"}" ${Number(selectedRate) === v ? "selected" : ""}>${v}% GST</option>`)
      .join("");
  }
  return rates
    .map(
      r =>
        `<option value="${r.totalRate}" data-id="${esc(r.id)}" data-cat="${esc(r.taxCategory)}" data-cgst="${r.cgstRate}" data-sgst="${r.sgstRate}" data-igst="${r.igstRate}" ${
          Number(selectedRate) === Number(r.totalRate) ? "selected" : ""
        }>${esc(r.name)} (${r.totalRate}%)</option>`
    )
    .join("");
}

function makeCalcRow(item = {}) {
  const tr = document.createElement("tr");
  const rateVal = item.gstRate !== undefined ? item.gstRate : 18;
  tr.innerHTML = `
    <td><input class="gc-name" placeholder="Item / Amount" value="${esc(item.name || "Item 1")}"></td>
    <td><input class="gc-qty" type="number" min="0" step="0.01" value="${item.qty ?? 1}"></td>
    <td><input class="gc-price" type="number" min="0" step="0.01" placeholder="1000" value="${item.unitPrice ?? ""}"></td>
    <td>
      <div class="gc-inline">
        <input class="gc-disc" type="number" min="0" step="0.01" value="${item.discountValue ?? 0}">
        <select class="gc-disc-u">
          <option value="₹" ${item.discountUnit === "%" ? "" : "selected"}>₹</option>
          <option value="%" ${item.discountUnit === "%" ? "selected" : ""}>%</option>
        </select>
      </div>
    </td>
    <td><select class="gc-rate">${getRateOptionsHTML(rateVal)}</select></td>
    <td class="r gc-line-taxable">₹0.00</td>
    <td class="r"><b class="gc-line-total">₹0.00</b></td>
    <td><button type="button" class="btn small danger gc-del" title="Remove row">×</button></td>
  `;
  return tr;
}

function collectCalcRows() {
  return [...document.querySelectorAll("#gcRows tr")].map(tr => {
    const rateSel = tr.querySelector(".gc-rate");
    const opt = rateSel?.selectedOptions?.[0];
    const totalRate = Number(rateSel?.value || 0);
    const cgstRate = opt?.dataset?.cgst !== undefined ? Number(opt.dataset.cgst) : totalRate / 2;
    const sgstRate = opt?.dataset?.sgst !== undefined ? Number(opt.dataset.sgst) : totalRate / 2;
    const igstRate = opt?.dataset?.igst !== undefined ? Number(opt.dataset.igst) : totalRate;
    const taxCategory = opt?.dataset?.cat || (totalRate === 0 ? "Exempt" : "Taxable");

    return {
      tr,
      payload: {
        name: tr.querySelector(".gc-name")?.value.trim() || "Item",
        qty: Number(tr.querySelector(".gc-qty")?.value || 0),
        unitPrice: Number(tr.querySelector(".gc-price")?.value || 0),
        discountValue: Number(tr.querySelector(".gc-disc")?.value || 0),
        discountUnit: tr.querySelector(".gc-disc-u")?.value || "₹",
        gstRate: totalRate,
        cgstRate,
        sgstRate,
        igstRate,
        taxCategory
      }
    };
  });
}

export function recalcGstCalculator() {
  const rowPairs = collectCalcRows();
  if (!rowPairs.length) return;

  const invDiscVal = Number($("gcInvDisc")?.value || 0);
  const invDiscUnit = $("gcInvDiscUnit")?.value || "₹";
  const roundOffMode = $("gcRoundOff")?.value || "none";

  const res = calculateGstInvoice({
    items: rowPairs.map(r => r.payload),
    pricingMode: gcPricing,
    supplyOverride: gcSupply,
    invoiceDiscount: { value: invDiscVal, unit: invDiscUnit },
    roundOffMode
  });

  if (!res.valid) {
    toast(res.errors[0] || "Invalid input");
    return;
  }

  lastResult = res;

  rowPairs.forEach((pair, idx) => {
    const line = res.lines[idx];
    if (!line) return;
    pair.tr.querySelector(".gc-line-taxable").textContent = rupee(line.taxableValue);
    pair.tr.querySelector(".gc-line-total").textContent = rupee(line.lineTotal);
  });

  const t = res.totals;
  if ($("gcOutGross")) $("gcOutGross").textContent = rupee(t.grossTotal);
  if ($("gcOutDisc")) $("gcOutDisc").textContent = rupee(t.discountTotal);
  if ($("gcOutTaxable")) $("gcOutTaxable").textContent = rupee(t.taxableValue);
  if ($("gcOutCgst")) $("gcOutCgst").textContent = rupee(t.cgstTotal);
  if ($("gcOutSgst")) $("gcOutSgst").textContent = rupee(t.sgstTotal);
  if ($("gcOutIgst")) $("gcOutIgst").textContent = rupee(t.igstTotal);
  if ($("gcOutTax")) $("gcOutTax").textContent = rupee(t.totalTax);
  if ($("gcOutRound")) $("gcOutRound").textContent = rupee(t.roundOff);
  if ($("gcOutGrand")) $("gcOutGrand").textContent = rupee(t.grandTotal);
  if ($("gcOutWords")) $("gcOutWords").textContent = t.amountInWords;

  if ($("gcRowCgst")) $("gcRowCgst").hidden = gcSupply !== "intra";
  if ($("gcRowSgst")) $("gcRowSgst").hidden = gcSupply !== "intra";
  if ($("gcRowIgst")) $("gcRowIgst").hidden = gcSupply !== "inter";

  const sumBody = $("gcRateSummary");
  if (sumBody) {
    sumBody.innerHTML = res.rateSummary
      .map(
        b => `<tr>
          <td><b>${b.gstRate}%</b> <small style="color:var(--muted)">(${esc(b.taxCategory)})</small></td>
          <td class="r">${rupee(b.taxableValue)}</td>
          <td class="r">${rupee(b.cgstAmount)}</td>
          <td class="r">${rupee(b.sgstAmount)}</td>
          <td class="r">${rupee(b.igstAmount)}</td>
          <td class="r"><b>${rupee(b.totalAmount)}</b></td>
        </tr>`
      )
      .join("");
  }
}

export function resetGstCalculator() {
  gcMode = "single";
  gcPricing = state.gstSettings?.defaultPriceType === "inclusive" ? "inclusive" : "exclusive";
  gcSupply = "intra";

  document.querySelectorAll("#gcModeSeg button").forEach(b => b.classList.toggle("on", b.dataset.gcMode === gcMode));
  document.querySelectorAll("#gcPriceSeg button").forEach(b => b.classList.toggle("on", b.dataset.gcPrice === gcPricing));
  document.querySelectorAll("#gcSupplySeg button").forEach(b => b.classList.toggle("on", b.dataset.gcSupply === gcSupply));

  if ($("gcInvDisc")) $("gcInvDisc").value = "0";
  if ($("gcInvDiscUnit")) $("gcInvDiscUnit").value = "₹";
  if ($("gcRoundOff")) $("gcRoundOff").value = "none";
  if ($("gcAddWrap")) $("gcAddWrap").hidden = true;

  const tbody = $("gcRows");
  if (tbody) {
    tbody.innerHTML = "";
    tbody.appendChild(makeCalcRow({ name: "Amount", qty: 1, unitPrice: 1000, gstRate: 18 }));
  }
  recalcGstCalculator();
}

export function initGstCalculatorUI() {
  resetGstCalculator();

  $("gcModeSeg")?.addEventListener("click", e => {
    const b = e.target.closest("[data-gc-mode]");
    if (!b) return;
    gcMode = b.dataset.gcMode;
    document.querySelectorAll("#gcModeSeg button").forEach(x => x.classList.toggle("on", x === b));
    if ($("gcAddWrap")) $("gcAddWrap").hidden = gcMode !== "multi";
    if (gcMode === "single" && $("gcRows").children.length > 1) {
      while ($("gcRows").children.length > 1) $("gcRows").lastElementChild.remove();
    }
    recalcGstCalculator();
  });

  $("gcPriceSeg")?.addEventListener("click", e => {
    const b = e.target.closest("[data-gc-price]");
    if (!b) return;
    gcPricing = b.dataset.gcPrice;
    document.querySelectorAll("#gcPriceSeg button").forEach(x => x.classList.toggle("on", x === b));
    recalcGstCalculator();
  });

  $("gcSupplySeg")?.addEventListener("click", e => {
    const b = e.target.closest("[data-gc-supply]");
    if (!b) return;
    gcSupply = b.dataset.gcSupply;
    document.querySelectorAll("#gcSupplySeg button").forEach(x => x.classList.toggle("on", x === b));
    recalcGstCalculator();
  });

  $("gcAddRowBtn")?.addEventListener("click", () => {
    const idx = ($("gcRows")?.children.length || 0) + 1;
    $("gcRows")?.appendChild(makeCalcRow({ name: `Item ${idx}`, qty: 1, unitPrice: 0, gstRate: 18 }));
    recalcGstCalculator();
  });

  $("gcRows")?.addEventListener("input", recalcGstCalculator);
  $("gcRows")?.addEventListener("change", recalcGstCalculator);
  $("gcRows")?.addEventListener("click", e => {
    const del = e.target.closest(".gc-del");
    if (!del) return;
    if ($("gcRows").children.length <= 1) {
      toast("At least one row is required");
      return;
    }
    del.closest("tr").remove();
    recalcGstCalculator();
  });

  ["gcInvDisc", "gcInvDiscUnit", "gcRoundOff"].forEach(id => {
    $(id)?.addEventListener("input", recalcGstCalculator);
    $(id)?.addEventListener("change", recalcGstCalculator);
  });

  $("gcResetBtn")?.addEventListener("click", () => {
    resetGstCalculator();
    toast("GST Calculator reset");
  });

  $("gcCopyBtn")?.addEventListener("click", async () => {
    if (!lastResult) return;
    const t = lastResult.totals;
    const lines = [
      `DRIFT GST Calculation (${gcPricing.toUpperCase()} • ${gcSupply === "intra" ? "Intra-state" : "Interstate"})`,
      `Gross: ${rupee(t.grossTotal)}`,
      `Discount: ${rupee(t.discountTotal)}`,
      `Taxable Value: ${rupee(t.taxableValue)}`,
      gcSupply === "intra"
        ? `CGST: ${rupee(t.cgstTotal)} | SGST: ${rupee(t.sgstTotal)}`
        : `IGST: ${rupee(t.igstTotal)}`,
      `Total GST: ${rupee(t.totalTax)}`,
      `Round-Off: ${rupee(t.roundOff)}`,
      `Grand Total: ${rupee(t.grandTotal)}`,
      `(${t.amountInWords})`
    ].join("\n");

    try {
      await navigator.clipboard.writeText(lines);
      toast("Calculation copied to clipboard");
    } catch {
      toast("Copy not permitted by browser");
    }
  });

  state.on("gst:rates_updated", () => {
    const selects = [...document.querySelectorAll("#gcRows .gc-rate")];
    selects.forEach(sel => {
      const cur = sel.value;
      sel.innerHTML = getRateOptionsHTML(cur);
    });
    recalcGstCalculator();
  });
}
