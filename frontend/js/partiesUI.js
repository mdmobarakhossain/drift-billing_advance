// frontend/js/partiesUI.js - Customers, Suppliers, Purchase Invoices & Billing Customer Picker

import { $, esc, toast } from "./ui.js";
import { rupee, billDue, num } from "./billing.js";
import { state } from "./state.js";
import { INDIAN_STATES } from "./gstConfigUI.js";
import { calculateGstInvoice } from "./gstEngine.js";

function populateStateSelect(selectId, defaultState = "West Bengal") {
  const sel = $(selectId);
  if (!sel) return;
  if (sel.options.length === 0) {
    sel.innerHTML =
      `<option value="">— Select state —</option>` +
      INDIAN_STATES.map(([code, name]) => `<option value="${esc(name)}" data-code="${code}">${esc(name)} (${code})</option>`).join("");
  }
  if (defaultState && !sel.value) {
    sel.value = defaultState;
  }
}

function bindStateAndGstinSync(stateId, codeId, gstinId) {
  $(stateId)?.addEventListener("change", e => {
    const code = e.target.selectedOptions?.[0]?.dataset?.code;
    if (code && $(codeId)) $(codeId).value = code;
  });
  if (gstinId) {
    $(gstinId)?.addEventListener("input", e => {
      const val = e.target.value.toUpperCase();
      e.target.value = val;
      if (val.length >= 2 && /^[0-9]{2}/.test(val)) {
        const code = val.slice(0, 2);
        if ($(codeId)) $(codeId).value = code;
        const match = INDIAN_STATES.find(([c]) => c === code);
        if (match && $(stateId)) $(stateId).value = match[1];
      }
    });
  }
}

function customerStats(c) {
  const matches = (state.bills || []).filter(b => {
    const bp = (b.customer?.phone || "").replace(/\D/g, "");
    const cp = (c.phone || "").replace(/\D/g, "");
    if (cp && bp && bp === cp) return true;
    if (c.name && (b.customer?.name || "").trim().toLowerCase() === c.name.toLowerCase()) return true;
    return false;
  });
  const totalDue = matches.reduce((s, b) => s + billDue(b), 0);
  return { count: matches.length, totalDue, bills: matches };
}

export function populateRegularCustomerPicker() {
  const sel = $("cCustomerPick");
  if (!sel) return;
  const active = (state.customers || []).filter(c => c.isActive);
  sel.innerHTML =
    `<option value="">Quick pick saved customer…</option>` +
    active
      .map(c => `<option value="${esc(c.id)}">${esc(c.name)}${c.phone ? ` (${esc(c.phone)})` : ""}${c.carNo ? ` • ${esc(c.carNo)}` : ""}</option>`)
      .join("");
}

export function renderCustomersTable() {
  const tbody = $("cuList");
  if (!tbody) return;
  const q = ($("cuSearch")?.value || "").trim().toLowerCase();
  const list = (state.customers || []).filter(c => {
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.businessName.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      c.carNo.toLowerCase().includes(q) ||
      c.gstin.toLowerCase().includes(q)
    );
  });

  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:16px">No customers found.</td></tr>`;
    return;
  }

  tbody.innerHTML = list
    .map(c => {
      const st = customerStats(c);
      return `<tr>
        <td><b>${esc(c.name)}</b>${c.businessName ? `<div style="font-size:11px;color:var(--muted)">${esc(c.businessName)}</div>` : ""}</td>
        <td>${esc(c.phone || "—")}${c.carNo ? `<div style="font-size:11px;color:var(--muted)">${esc(c.carNo)}</div>` : ""}</td>
        <td>${esc(c.gstin || c.registrationType)}${c.state ? `<div style="font-size:11px;color:var(--muted)">${esc(c.state)} (${esc(c.stateCode || "—")})</div>` : ""}</td>
        <td class="r">${st.count}</td>
        <td class="r">${st.totalDue > 0.004 ? `<b style="color:var(--danger)">${rupee(st.totalDue)}</b>` : "₹0.00"}</td>
        <td><span class="gst-status-pill ${c.isActive ? "on" : "off"}">${c.isActive ? "Active" : "Inactive"}</span></td>
        <td class="gst-rate-actions">
          <button type="button" class="btn soft small" data-cu-hist="${esc(c.id)}">History</button>
          <button type="button" class="btn soft small" data-cu-edit="${esc(c.id)}">Edit</button>
          <button type="button" class="btn soft small" data-cu-toggle="${esc(c.id)}" data-next="${!c.isActive}">${c.isActive ? "Deactivate" : "Activate"}</button>
        </td>
      </tr>`;
    })
    .join("");
}

export function renderSuppliersTable() {
  const tbody = $("suList");
  if (!tbody) return;
  const q = ($("suSearch")?.value || "").trim().toLowerCase();
  const list = (state.suppliers || []).filter(s => {
    if (!q) return true;
    return (
      s.legalName.toLowerCase().includes(q) ||
      s.tradeName.toLowerCase().includes(q) ||
      s.phone.toLowerCase().includes(q) ||
      s.gstin.toLowerCase().includes(q)
    );
  });

  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:16px">No suppliers found.</td></tr>`;
    return;
  }

  tbody.innerHTML = list
    .map(s => `<tr>
      <td><b>${esc(s.legalName)}</b>${s.tradeName ? `<div style="font-size:11px;color:var(--muted)">${esc(s.tradeName)}</div>` : ""}</td>
      <td>${esc(s.contactPerson || "—")}${s.phone ? `<div style="font-size:11px;color:var(--muted)">${esc(s.phone)}</div>` : ""}</td>
      <td>${esc(s.gstin || "Unregistered")}${s.state ? `<div style="font-size:11px;color:var(--muted)">${esc(s.state)} (${esc(s.stateCode || "—")})</div>` : ""}</td>
      <td><span class="gst-status-pill ${s.isActive ? "on" : "off"}">${s.isActive ? "Active" : "Inactive"}</span></td>
      <td class="gst-rate-actions">
        <button type="button" class="btn soft small" data-su-edit="${esc(s.id)}">Edit</button>
        <button type="button" class="btn soft small" data-su-toggle="${esc(s.id)}" data-next="${!s.isActive}">${s.isActive ? "Deactivate" : "Activate"}</button>
      </td>
    </tr>`)
    .join("");
}

function populatePurchaseSuppliers() {
  const sel = $("puSupplier");
  if (!sel) return;
  const active = (state.suppliers || []).filter(s => s.isActive);
  sel.innerHTML =
    `<option value="">— Select active supplier —</option>` +
    active.map(s => `<option value="${esc(s.id)}">${esc(s.legalName)}${s.gstin ? ` (${esc(s.gstin)})` : ""}</option>`).join("");
}

function makePurchaseRow() {
  const tr = document.createElement("tr");
  tr.innerHTML = `
    <td><input class="pu-name" list="prods" placeholder="Purchased product"></td>
    <td><input class="pu-hsn" maxlength="8" placeholder="HSN"></td>
    <td><input class="pu-qty" type="number" min="0" step="0.01" value="1"></td>
    <td><input class="pu-price" type="number" min="0" step="0.01" placeholder="0"></td>
    <td>
      <div class="gc-inline">
        <input class="pu-disc" type="number" min="0" step="0.01" value="0">
        <select class="pu-disc-u"><option value="₹">₹</option><option value="%">%</option></select>
      </div>
    </td>
    <td><input class="pu-gst" type="number" min="0" max="100" step="0.01" value="18"></td>
    <td class="r"><b class="pu-line-tot">₹0.00</b></td>
    <td><button type="button" class="btn small danger pu-del">×</button></td>
  `;
  return tr;
}

function recalcPurchasePreview() {
  const rows = [...document.querySelectorAll("#puRows tr")];
  if (!rows.length) return;
  const items = rows.map(tr => ({
    name: tr.querySelector(".pu-name")?.value.trim() || "Item",
    hsnCode: tr.querySelector(".pu-hsn")?.value.trim() || "",
    qty: Number(tr.querySelector(".pu-qty")?.value || 0),
    unitPrice: Number(tr.querySelector(".pu-price")?.value || 0),
    discountValue: Number(tr.querySelector(".pu-disc")?.value || 0),
    discountUnit: tr.querySelector(".pu-disc-u")?.value || "₹",
    gstRate: Number(tr.querySelector(".pu-gst")?.value || 0),
    taxCategory: Number(tr.querySelector(".pu-gst")?.value || 0) === 0 ? "Exempt" : "Taxable"
  }));

  const supId = $("puSupplier")?.value;
  const sup = (state.suppliers || []).find(s => s.id === supId);
  const sellerStateCode = sup?.stateCode || "19";
  const posCode = ($("puPosCode")?.value || state.gstSettings?.stateCode || "19").trim().padStart(2, "0");
  const pricingMode = $("puPricing")?.value || "exclusive";

  const res = calculateGstInvoice({
    items,
    pricingMode,
    sellerStateCode,
    placeOfSupplyCode: posCode,
    roundOffMode: "nearest"
  });

  if (!res.valid) return;
  rows.forEach((tr, i) => {
    if (res.lines[i]) tr.querySelector(".pu-line-tot").textContent = rupee(res.lines[i].lineTotal);
  });
  const t = res.totals;
  if ($("puTotalsPreview")) {
    $("puTotalsPreview").textContent = `Taxable: ${rupee(t.taxableValue)} • GST (${res.supplyNature === "intra" ? "CGST+SGST" : "IGST"}): ${rupee(t.totalTax)} • Grand Total: ${rupee(t.grandTotal)}`;
  }
}

export function renderPurchasesTable() {
  const tbody = $("puList");
  if (!tbody) return;
  const list = state.purchases || [];
  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:16px">No purchase invoices recorded yet.</td></tr>`;
    return;
  }

  tbody.innerHTML = list
    .map(p => `<tr>
      <td><b>${esc(p.purchaseNo)}</b></td>
      <td>${esc(p.invoiceDate)}</td>
      <td><b>${esc(p.supplierSnapshot?.legalName || "Supplier")}</b><div style="font-size:11px;color:var(--muted)">Inv: ${esc(p.supplierInvoiceNo)}</div></td>
      <td>${rupee(p.taxableValue)}</td>
      <td>${rupee(p.totalGst)}</td>
      <td class="r"><b>${rupee(p.grandTotal)}</b></td>
      <td><span class="gst-status-pill ${p.paymentStatus === "Paid" ? "on" : "off"}">${esc(p.paymentStatus)}</span></td>
      <td>${esc(p.itcEligibility)}</td>
    </tr>`)
    .join("");
}

function clearCustomerForm() {
  $("cuEditId").value = "";
  $("cuFormTitle").textContent = "Add Customer";
  ["cuName", "cuBiz", "cuPhone", "cuEmail", "cuCar", "cuGstin", "cuBillAddr", "cuShipAddr", "cuPin", "cuNotes"].forEach(id => {
    if ($(id)) $(id).value = "";
  });
  if ($("cuRegType")) $("cuRegType").value = "Unregistered";
  if ($("cuState")) $("cuState").value = state.gstSettings?.state || "West Bengal";
  if ($("cuStateCode")) $("cuStateCode").value = state.gstSettings?.stateCode || "19";
}

function clearSupplierForm() {
  $("suEditId").value = "";
  $("suFormTitle").textContent = "Add Supplier";
  ["suLegal", "suTrade", "suContact", "suPhone", "suEmail", "suGstin", "suAddr", "suBank", "suNotes"].forEach(id => {
    if ($(id)) $(id).value = "";
  });
  if ($("suState")) $("suState").value = state.gstSettings?.state || "West Bengal";
  if ($("suStateCode")) $("suStateCode").value = state.gstSettings?.stateCode || "19";
}

export function initPartiesUI() {
  populateStateSelect("cuState", state.gstSettings?.state || "West Bengal");
  populateStateSelect("suState", state.gstSettings?.state || "West Bengal");
  populateStateSelect("puPosState", state.gstSettings?.state || "West Bengal");
  if ($("cuStateCode")) $("cuStateCode").value = state.gstSettings?.stateCode || "19";
  if ($("suStateCode")) $("suStateCode").value = state.gstSettings?.stateCode || "19";
  if ($("puPosCode")) $("puPosCode").value = state.gstSettings?.stateCode || "19";
  if ($("puDate")) $("puDate").value = new Date().toISOString().slice(0, 10);

  bindStateAndGstinSync("cuState", "cuStateCode", "cuGstin");
  bindStateAndGstinSync("suState", "suStateCode", "suGstin");
  bindStateAndGstinSync("puPosState", "puPosCode", null);

  // Regular Billing Customer Picker integration (non-breaking)
  populateRegularCustomerPicker();
  $("cCustomerPick")?.addEventListener("change", e => {
    const c = (state.customers || []).find(x => x.id === e.target.value);
    if (!c) return;
    $("cName").value = c.name || "";
    $("cPhone").value = c.phone || "";
    $("cAddr").value = c.billingAddress || c.state || "";
    $("cCar").value = c.carNo || "";
    $("cPhone").dispatchEvent(new Event("input", { bubbles: true }));
    state.setDirty(true);
    toast(`Selected customer: ${c.name}`);
  });

  // Sub-tabs inside Parties
  $("ptabs")?.addEventListener("click", e => {
    const b = e.target.closest("[data-pt]");
    if (!b) return;
    const pt = b.dataset.pt;
    document.querySelectorAll("#ptabs button").forEach(x => x.classList.toggle("on", x === b));
    $("subCust").hidden = pt !== "cust";
    $("subSup").hidden = pt !== "sup";
    $("subPur").hidden = pt !== "pur";
    if (pt === "pur") populatePurchaseSuppliers();
  });

  // Customer Save / Edit / History / Toggle
  $("cuSaveBtn")?.addEventListener("click", async () => {
    const editId = $("cuEditId")?.value || null;
    const payload = {
      name: $("cuName")?.value.trim() || "",
      businessName: $("cuBiz")?.value.trim() || "",
      phone: $("cuPhone")?.value.trim() || "",
      email: $("cuEmail")?.value.trim() || "",
      carNo: $("cuCar")?.value.trim().toUpperCase() || "",
      gstin: $("cuGstin")?.value.trim().toUpperCase() || "",
      registrationType: $("cuRegType")?.value || "Unregistered",
      state: $("cuState")?.value || "",
      stateCode: $("cuStateCode")?.value.trim() || "",
      pinCode: $("cuPin")?.value.trim() || "",
      billingAddress: $("cuBillAddr")?.value.trim() || "",
      shippingAddress: $("cuShipAddr")?.value.trim() || "",
      notes: $("cuNotes")?.value.trim() || ""
    };
    try {
      $("cuSaveBtn").disabled = true;
      await state.saveCustomer(payload, editId);
      clearCustomerForm();
      renderCustomersTable();
      populateRegularCustomerPicker();
      toast(editId ? "Customer updated" : "Customer added");
    } catch (err) {
      toast(err.message || "Could not save customer");
    } finally {
      $("cuSaveBtn").disabled = false;
    }
  });
  $("cuClearBtn")?.addEventListener("click", clearCustomerForm);
  $("cuSearch")?.addEventListener("input", renderCustomersTable);

  $("cuList")?.addEventListener("click", async e => {
    const histBtn = e.target.closest("[data-cu-hist]");
    const editBtn = e.target.closest("[data-cu-edit]");
    const togBtn = e.target.closest("[data-cu-toggle]");

    if (histBtn) {
      const c = state.customers.find(x => x.id === histBtn.dataset.cuHist);
      if (!c) return;
      const st = customerStats(c);
      const box = $("cuHistoryBox");
      box.hidden = false;
      box.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
          <b>Billing History: ${esc(c.name)} (${st.count} bill${st.count === 1 ? "" : "s"} • Due: ${rupee(st.totalDue)})</b>
          <button type="button" class="btn soft small" onclick="this.closest('#cuHistoryBox').hidden=true">Close</button>
        </div>
        ${
          st.bills.length
            ? st.bills
                .map(b => `<div style="font-size:12px;padding:3px 0;border-top:1px solid var(--line)"><b>${esc(b.billNo)}</b> • ${esc(b.date)} • Total ${rupee(b.total)} • Due ${rupee(billDue(b))}</div>`)
                .join("")
            : `<div style="font-size:12px;color:var(--muted)">No bills found for this customer yet.</div>`
        }
      `;
    }

    if (editBtn) {
      const c = state.customers.find(x => x.id === editBtn.dataset.cuEdit);
      if (!c) return;
      $("cuEditId").value = c.id;
      $("cuFormTitle").textContent = `Edit Customer: ${c.name}`;
      $("cuName").value = c.name;
      $("cuBiz").value = c.businessName;
      $("cuPhone").value = c.phone;
      $("cuEmail").value = c.email;
      $("cuCar").value = c.carNo;
      $("cuGstin").value = c.gstin;
      $("cuRegType").value = c.registrationType;
      $("cuState").value = c.state;
      $("cuStateCode").value = c.stateCode;
      $("cuPin").value = c.pinCode;
      $("cuBillAddr").value = c.billingAddress;
      $("cuShipAddr").value = c.shippingAddress;
      $("cuNotes").value = c.notes;
    }

    if (togBtn) {
      try {
        await state.toggleCustomerStatus(togBtn.dataset.cuToggle, togBtn.dataset.next === "true");
        renderCustomersTable();
        populateRegularCustomerPicker();
        toast("Customer status updated");
      } catch (err) {
        toast(err.message || "Update failed");
      }
    }
  });

  // Supplier Save / Edit / Toggle
  $("suSaveBtn")?.addEventListener("click", async () => {
    const editId = $("suEditId")?.value || null;
    const payload = {
      legalName: $("suLegal")?.value.trim() || "",
      tradeName: $("suTrade")?.value.trim() || "",
      contactPerson: $("suContact")?.value.trim() || "",
      phone: $("suPhone")?.value.trim() || "",
      email: $("suEmail")?.value.trim() || "",
      gstin: $("suGstin")?.value.trim().toUpperCase() || "",
      state: $("suState")?.value || "",
      stateCode: $("suStateCode")?.value.trim() || "",
      address: $("suAddr")?.value.trim() || "",
      bankDetails: $("suBank")?.value.trim() || "",
      notes: $("suNotes")?.value.trim() || ""
    };
    try {
      $("suSaveBtn").disabled = true;
      await state.saveSupplier(payload, editId);
      clearSupplierForm();
      renderSuppliersTable();
      populatePurchaseSuppliers();
      toast(editId ? "Supplier updated" : "Supplier added");
    } catch (err) {
      toast(err.message || "Could not save supplier");
    } finally {
      $("suSaveBtn").disabled = false;
    }
  });
  $("suClearBtn")?.addEventListener("click", clearSupplierForm);
  $("suSearch")?.addEventListener("input", renderSuppliersTable);

  $("suList")?.addEventListener("click", async e => {
    const editBtn = e.target.closest("[data-su-edit]");
    const togBtn = e.target.closest("[data-su-toggle]");
    if (editBtn) {
      const s = state.suppliers.find(x => x.id === editBtn.dataset.suEdit);
      if (!s) return;
      $("suEditId").value = s.id;
      $("suFormTitle").textContent = `Edit Supplier: ${s.legalName}`;
      $("suLegal").value = s.legalName;
      $("suTrade").value = s.tradeName;
      $("suContact").value = s.contactPerson;
      $("suPhone").value = s.phone;
      $("suEmail").value = s.email;
      $("suGstin").value = s.gstin;
      $("suState").value = s.state;
      $("suStateCode").value = s.stateCode;
      $("suAddr").value = s.address;
      $("suBank").value = s.bankDetails;
      $("suNotes").value = s.notes;
    }
    if (togBtn) {
      try {
        await state.toggleSupplierStatus(togBtn.dataset.suToggle, togBtn.dataset.next === "true");
        renderSuppliersTable();
        populatePurchaseSuppliers();
        toast("Supplier status updated");
      } catch (err) {
        toast(err.message || "Update failed");
      }
    }
  });

  // Purchase Invoice Form
  if ($("puRows") && $("puRows").children.length === 0) {
    $("puRows").appendChild(makePurchaseRow());
  }
  $("puAddRowBtn")?.addEventListener("click", () => {
    $("puRows")?.appendChild(makePurchaseRow());
    recalcPurchasePreview();
  });
  $("puRows")?.addEventListener("input", recalcPurchasePreview);
  $("puRows")?.addEventListener("change", e => {
    if (e.target.classList.contains("pu-name")) {
      const p = (state.products || []).find(x => x.name.toLowerCase() === e.target.value.trim().toLowerCase());
      if (p) {
        const tr = e.target.closest("tr");
        if (p.hsnCode) tr.querySelector(".pu-hsn").value = p.hsnCode;
        if (p.purchasePrice ?? p.cost) tr.querySelector(".pu-price").value = p.purchasePrice ?? p.cost;
        if (p.gstConfigured) tr.querySelector(".pu-gst").value = p.gstRate;
      }
    }
    recalcPurchasePreview();
  });
  $("puRows")?.addEventListener("click", e => {
    const del = e.target.closest(".pu-del");
    if (!del) return;
    if ($("puRows").children.length <= 1) return;
    del.closest("tr").remove();
    recalcPurchasePreview();
  });
  ["puSupplier", "puPosCode", "puPricing"].forEach(id => $(id)?.addEventListener("change", recalcPurchasePreview));

  $("puSaveBtn")?.addEventListener("click", async () => {
    const items = [...document.querySelectorAll("#puRows tr")].map(tr => {
      const name = tr.querySelector(".pu-name")?.value.trim() || "";
      const prod = (state.products || []).find(x => x.name.toLowerCase() === name.toLowerCase());
      return {
        productId: prod?.id || "",
        name,
        hsnCode: tr.querySelector(".pu-hsn")?.value.trim() || "",
        qty: num(tr.querySelector(".pu-qty")?.value),
        unit: prod?.unit || "PCS",
        purchasePrice: num(tr.querySelector(".pu-price")?.value),
        discountValue: num(tr.querySelector(".pu-disc")?.value),
        discountUnit: tr.querySelector(".pu-disc-u")?.value || "₹",
        gstRate: num(tr.querySelector(".pu-gst")?.value)
      };
    });

    const payload = {
      supplierId: $("puSupplier")?.value || "",
      supplierInvoiceNo: $("puInvNo")?.value.trim() || "",
      invoiceDate: $("puDate")?.value || "",
      placeOfSupplyState: $("puPosState")?.value || "",
      placeOfSupplyCode: $("puPosCode")?.value.trim() || "",
      pricingMode: $("puPricing")?.value || "exclusive",
      paymentStatus: $("puPayStatus")?.value || "Paid",
      paidAmount: $("puPaid")?.value !== "" ? num($("puPaid").value) : undefined,
      itcEligibility: $("puItc")?.value || "Under Review",
      items
    };

    try {
      $("puSaveBtn").disabled = true;
      await state.createPurchase(payload);
      $("puInvNo").value = "";
      $("puPaid").value = "";
      $("puRows").innerHTML = "";
      $("puRows").appendChild(makePurchaseRow());
      recalcPurchasePreview();
      renderPurchasesTable();
      toast("Purchase invoice recorded");
    } catch (err) {
      toast(err.message || "Could not record purchase");
    } finally {
      $("puSaveBtn").disabled = false;
    }
  });

  renderCustomersTable();
  renderSuppliersTable();
  renderPurchasesTable();
  populatePurchaseSuppliers();
}
