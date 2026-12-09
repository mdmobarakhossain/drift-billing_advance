// frontend/js/gstConfigUI.js - Phase 1 Dual-Mode GST Workspace & Settings UI

import { $, esc, toast } from "./ui.js";
import { state } from "./state.js";
import { auth } from "./auth.js";

export const INDIAN_STATES = [
  ["01", "Jammu & Kashmir"],
  ["02", "Himachal Pradesh"],
  ["03", "Punjab"],
  ["04", "Chandigarh"],
  ["05", "Uttarakhand"],
  ["06", "Haryana"],
  ["07", "Delhi"],
  ["08", "Rajasthan"],
  ["09", "Uttar Pradesh"],
  ["10", "Bihar"],
  ["11", "Sikkim"],
  ["12", "Arunachal Pradesh"],
  ["13", "Nagaland"],
  ["14", "Manipur"],
  ["15", "Mizoram"],
  ["16", "Tripura"],
  ["17", "Meghalaya"],
  ["18", "Assam"],
  ["19", "West Bengal"],
  ["20", "Jharkhand"],
  ["21", "Odisha"],
  ["22", "Chhattisgarh"],
  ["23", "Madhya Pradesh"],
  ["24", "Gujarat"],
  ["26", "Dadra & Nagar Haveli and Daman & Diu"],
  ["27", "Maharashtra"],
  ["29", "Karnataka"],
  ["30", "Goa"],
  ["31", "Lakshadweep"],
  ["32", "Kerala"],
  ["33", "Tamil Nadu"],
  ["34", "Puducherry"],
  ["35", "Andaman & Nicobar Islands"],
  ["36", "Telangana"],
  ["37", "Andhra Pradesh"],
  ["38", "Ladakh"],
  ["97", "Other Territory"]
];

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function isAdminUser() {
  return (auth.user?.role || "Admin") === "Admin";
}

function populateStateDropdown() {
  const sel = $("gState");
  if (!sel || sel.options.length > 0) return;
  sel.innerHTML = INDIAN_STATES.map(
    ([code, name]) => `<option value="${esc(name)}" data-code="${code}">${esc(name)} (${code})</option>`
  ).join("");
}

function populateDefaultRateDropdown() {
  const sel = $("gDefaultRate");
  if (!sel) return;
  const activeRates = (state.gstRates || []).filter(r => r.isActive);
  sel.innerHTML =
    `<option value="">— Select default rate —</option>` +
    activeRates
      .map(r => `<option value="${esc(r.id)}">${esc(r.name)} (${r.totalRate}% • ${esc(r.taxCategory)})</option>`)
      .join("");
  if (state.gstSettings?.defaultGstRateId) {
    sel.value = state.gstSettings.defaultGstRateId;
  }
}

function updateNextGstPreview() {
  const prefix = ($("gPrefix")?.value || state.gstSettings?.gstInvoicePrefix || "GST").trim().toUpperCase();
  const fy = ($("gFy")?.value || state.gstSettings?.financialYear || "26-27").trim();
  const seq = (Number(state.gstSettings?.currentSeq) || 0) + 1;
  const preview = `${prefix}/${fy}/${String(seq).padStart(4, "0")}`;
  if ($("gNextPreview")) $("gNextPreview").textContent = preview;
}

export function renderGstWorkspaceSummary() {
  const gs = state.gstSettings || {};
  const activeRates = (state.gstRates || []).filter(r => r.isActive);
  const seq = (Number(gs.currentSeq) || 0) + 1;
  const prefix = gs.gstInvoicePrefix || "GST";
  const fy = gs.financialYear || "26-27";

  if ($("gwEnabled")) {
    $("gwEnabled").textContent = gs.gstEnabled ? "Enabled ✓" : "Disabled";
    $("gwEnabled").style.color = gs.gstEnabled ? "var(--green)" : "var(--muted)";
  }
  if ($("gwNextSeries")) {
    $("gwNextSeries").textContent = gs.nextInvoicePreview || `${prefix}/${fy}/${String(seq).padStart(4, "0")}`;
  }
  if ($("gwGstin")) {
    $("gwGstin").textContent = gs.gstin || "Not configured";
  }
  if ($("gwState")) {
    $("gwState").textContent = gs.state ? `${gs.state} (${gs.stateCode || "—"})` : "Not set";
  }
  if ($("gwRegPrice")) {
    const reg = gs.registrationType || "Regular";
    const price = gs.defaultPriceType === "inclusive" ? "Inclusive" : "Exclusive";
    $("gwRegPrice").textContent = `${reg} • ${price}`;
  }
  if ($("gwRatesCount")) {
    $("gwRatesCount").textContent = `${activeRates.length} active (${(state.gstRates || []).length} total)`;
  }
}

export function populateGstSettingsForm() {
  populateStateDropdown();
  populateDefaultRateDropdown();

  const gs = state.gstSettings || {};
  if ($("gEnabled")) $("gEnabled").checked = Boolean(gs.gstEnabled);
  if ($("gLegalName")) $("gLegalName").value = gs.legalName || "";
  if ($("gTradeName")) $("gTradeName").value = gs.tradeName || state.shop?.name || "DRIFT";
  if ($("gGstin")) $("gGstin").value = gs.gstin || state.shop?.gstin || "";
  if ($("gRegType")) $("gRegType").value = gs.registrationType || "Regular";
  if ($("gAddress")) $("gAddress").value = gs.businessAddress || state.shop?.address || "";
  if ($("gState")) $("gState").value = gs.state || "West Bengal";
  if ($("gStateCode")) $("gStateCode").value = gs.stateCode || "19";
  if ($("gPriceType")) $("gPriceType").value = gs.defaultPriceType || "exclusive";
  if ($("gPrefix")) $("gPrefix").value = gs.gstInvoicePrefix || "GST";
  if ($("gFy")) $("gFy").value = gs.financialYear || "26-27";
  if ($("gPayTerms")) $("gPayTerms").value = gs.defaultPaymentTerms || "Due on Receipt";
  if ($("gRoundOff")) $("gRoundOff").value = gs.roundOffMode || "nearest";
  if ($("gDefaultRate")) $("gDefaultRate").value = gs.defaultGstRateId || "";

  updateNextGstPreview();

  const admin = isAdminUser();
  if ($("gAdminNotice")) $("gAdminNotice").hidden = admin;
  if ($("gSaveBtn")) $("gSaveBtn").disabled = !admin;
  if ($("gRateFormBox")) $("gRateFormBox").hidden = !admin;
}

export function renderGstRatesTable() {
  const tbody = $("grList");
  if (!tbody) return;
  const rates = state.gstRates || [];
  const defaultId = state.gstSettings?.defaultGstRateId || "";
  const today = todayISO();
  const admin = isAdminUser();

  if (!rates.length) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:14px">No GST rate presets found.</td></tr>`;
    return;
  }

  tbody.innerHTML = rates
    .map(r => {
      const isDefault = defaultId && r.id === defaultId;
      const isFuture = r.effectiveFrom > today;
      const effText = r.effectiveTo ? `${r.effectiveFrom} → ${r.effectiveTo}` : `${r.effectiveFrom} → Ongoing`;
      return `
        <tr>
          <td>
            <b>${esc(r.name)}</b>
            ${isDefault ? `<span class="gst-def-badge">Default</span>` : ""}
          </td>
          <td>${esc(r.taxCategory)}</td>
          <td><b>${r.totalRate}%</b></td>
          <td>${r.cgstRate}% / ${r.sgstRate}%</td>
          <td>${r.igstRate}%</td>
          <td style="font-size:11px">${esc(effText)}</td>
          <td>
            <span class="gst-status-pill ${r.isActive ? "on" : "off"}">
              ${r.isActive ? "Active" : "Inactive"}
            </span>
          </td>
          <td class="gst-rate-actions">
            ${
              admin
                ? `
              ${r.isActive && !isDefault ? `<button type="button" class="btn soft small" data-gr-default="${esc(r.id)}">Set Default</button>` : ""}
              ${isFuture ? `<button type="button" class="btn soft small" data-gr-edit="${esc(r.id)}">Edit</button>` : ""}
              <button type="button" class="btn soft small" data-gr-toggle="${esc(r.id)}" data-gr-next="${!r.isActive}">
                ${r.isActive ? "Deactivate" : "Activate"}
              </button>
            `
                : `<span style="font-size:11px;color:var(--muted)">View only</span>`
            }
          </td>
        </tr>
      `;
    })
    .join("");
}

function resetRateForm() {
  if ($("grEditId")) $("grEditId").value = "";
  if ($("grName")) $("grName").value = "";
  if ($("grCategory")) $("grCategory").value = "Taxable";
  if ($("grTotal")) $("grTotal").value = "";
  if ($("grCgst")) $("grCgst").value = "";
  if ($("grSgst")) $("grSgst").value = "";
  if ($("grIgst")) $("grIgst").value = "";
  if ($("grFrom")) $("grFrom").value = todayISO();
  if ($("grTo")) $("grTo").value = "";
  if ($("grSaveBtn")) $("grSaveBtn").textContent = "+ Add Rate Preset";
  if ($("grCancelEditBtn")) $("grCancelEditBtn").hidden = true;
}

export function switchDlgTab(tabName) {
  document.querySelectorAll("#dlgTabs button").forEach(b => b.classList.toggle("on", b.dataset.dtab === tabName));
  ["store", "gst", "rates"].forEach(k => {
    const pane = $(`dlgPane-${k}`);
    if (pane) pane.hidden = k !== tabName;
  });
  if ($("sSave")) $("sSave").hidden = tabName !== "store";
  if ($("gSaveBtn")) $("gSaveBtn").hidden = tabName !== "gst";

  if (tabName === "gst") populateGstSettingsForm();
  if (tabName === "rates") {
    populateGstSettingsForm();
    renderGstRatesTable();
  }
}

export function initGstConfigUI(setTabFn) {
  // Tab switching inside #dlg
  $("dlgTabs")?.addEventListener("click", e => {
    const btn = e.target.closest("[data-dtab]");
    if (btn) switchDlgTab(btn.dataset.dtab);
  });

  // Quick buttons in #tab-gst
  $("openGstConfigBtn")?.addEventListener("click", () => {
    $("setBtn")?.click();
    switchDlgTab("gst");
  });
  $("openGstCalcBtn")?.addEventListener("click", () => {
    setTabFn("calc");
  });
  $("backToRegularBtn")?.addEventListener("click", () => {
    setTabFn("bill");
  });

  // State <-> State Code sync
  $("gState")?.addEventListener("change", e => {
    const opt = e.target.selectedOptions?.[0];
    const code = opt?.dataset?.code;
    if (code && $("gStateCode")) $("gStateCode").value = code;
  });

  $("gGstin")?.addEventListener("input", e => {
    const val = e.target.value.toUpperCase();
    e.target.value = val;
    if (val.length >= 2 && /^[0-9]{2}/.test(val)) {
      const code = val.slice(0, 2);
      if ($("gStateCode")) $("gStateCode").value = code;
      const match = INDIAN_STATES.find(([c]) => c === code);
      if (match && $("gState")) $("gState").value = match[1];
    }
  });

  $("gPrefix")?.addEventListener("input", updateNextGstPreview);
  $("gFy")?.addEventListener("input", updateNextGstPreview);

  // Save GST Settings
  $("gSaveBtn")?.addEventListener("click", async () => {
    const payload = {
      gstEnabled: Boolean($("gEnabled")?.checked),
      legalName: $("gLegalName")?.value.trim() || "",
      tradeName: $("gTradeName")?.value.trim() || "",
      gstin: ($("gGstin")?.value || "").trim().toUpperCase(),
      registrationType: $("gRegType")?.value || "Regular",
      businessAddress: $("gAddress")?.value.trim() || "",
      state: $("gState")?.value || "",
      stateCode: ($("gStateCode")?.value || "").trim(),
      defaultGstRateId: $("gDefaultRate")?.value || "",
      defaultPriceType: $("gPriceType")?.value || "exclusive",
      gstInvoicePrefix: ($("gPrefix")?.value || "GST").trim().toUpperCase(),
      financialYear: ($("gFy")?.value || "26-27").trim(),
      defaultPaymentTerms: $("gPayTerms")?.value.trim() || "",
      roundOffMode: $("gRoundOff")?.value || "nearest"
    };

    try {
      $("gSaveBtn").disabled = true;
      await state.saveGstSettings(payload);
      renderGstWorkspaceSummary();
      toast("GST settings saved");
    } catch (err) {
      toast(err.message || "Failed to save GST settings");
    } finally {
      $("gSaveBtn").disabled = !isAdminUser();
    }
  });

  // Auto-derive CGST/SGST/IGST when Total GST or Category changes
  const syncDerivedComponents = () => {
    const cat = $("grCategory")?.value || "Taxable";
    if (cat !== "Taxable") {
      if ($("grTotal")) $("grTotal").value = "0";
      if ($("grCgst")) $("grCgst").value = "0";
      if ($("grSgst")) $("grSgst").value = "0";
      if ($("grIgst")) $("grIgst").value = "0";
      return;
    }
    const tot = parseFloat($("grTotal")?.value);
    if (!isNaN(tot) && tot >= 0 && tot <= 100) {
      const half = Math.round((tot / 2) * 100) / 100;
      if ($("grCgst")) $("grCgst").value = String(half);
      if ($("grSgst")) $("grSgst").value = String(half);
      if ($("grIgst")) $("grIgst").value = String(tot);
    }
  };
  $("grTotal")?.addEventListener("input", syncDerivedComponents);
  $("grCategory")?.addEventListener("change", syncDerivedComponents);

  if ($("grFrom") && !$("grFrom").value) $("grFrom").value = todayISO();

  // Save / Add Rate Preset
  $("grSaveBtn")?.addEventListener("click", async () => {
    const editId = $("grEditId")?.value || "";
    const payload = {
      name: $("grName")?.value.trim() || "",
      taxCategory: $("grCategory")?.value || "Taxable",
      totalRate: Number($("grTotal")?.value),
      cgstRate: Number($("grCgst")?.value),
      sgstRate: Number($("grSgst")?.value),
      igstRate: Number($("grIgst")?.value),
      effectiveFrom: $("grFrom")?.value || "",
      effectiveTo: $("grTo")?.value || ""
    };

    try {
      $("grSaveBtn").disabled = true;
      if (editId) {
        await state.updateGstRate(editId, payload);
        toast("Future-effective rate preset updated");
      } else {
        await state.createGstRate(payload);
        toast("GST rate preset created");
      }
      resetRateForm();
      populateDefaultRateDropdown();
      renderGstRatesTable();
      renderGstWorkspaceSummary();
    } catch (err) {
      toast(err.message || "Invalid GST rate preset");
    } finally {
      $("grSaveBtn").disabled = false;
    }
  });

  $("grCancelEditBtn")?.addEventListener("click", resetRateForm);

  // Rate table actions (Set Default, Edit future-effective, Activate/Deactivate)
  $("grList")?.addEventListener("click", async e => {
    const defBtn = e.target.closest("[data-gr-default]");
    const editBtn = e.target.closest("[data-gr-edit]");
    const togBtn = e.target.closest("[data-gr-toggle]");

    if (defBtn) {
      try {
        await state.saveGstSettings({ defaultGstRateId: defBtn.dataset.grDefault });
        populateGstSettingsForm();
        renderGstRatesTable();
        renderGstWorkspaceSummary();
        toast("Default GST rate updated");
      } catch (err) {
        toast(err.message || "Could not set default rate");
      }
    }

    if (editBtn) {
      const r = (state.gstRates || []).find(x => x.id === editBtn.dataset.grEdit);
      if (!r) return;
      $("grEditId").value = r.id;
      $("grName").value = r.name;
      $("grCategory").value = r.taxCategory;
      $("grTotal").value = String(r.totalRate);
      $("grCgst").value = String(r.cgstRate);
      $("grSgst").value = String(r.sgstRate);
      $("grIgst").value = String(r.igstRate);
      $("grFrom").value = r.effectiveFrom;
      $("grTo").value = r.effectiveTo || "";
      $("grSaveBtn").textContent = "Update Future Preset";
      $("grCancelEditBtn").hidden = false;
    }

    if (togBtn) {
      const nextActive = togBtn.dataset.grNext === "true";
      try {
        await state.toggleGstRateStatus(togBtn.dataset.grToggle, nextActive);
        populateDefaultRateDropdown();
        renderGstRatesTable();
        renderGstWorkspaceSummary();
        toast(nextActive ? "Rate preset activated" : "Rate preset deactivated");
      } catch (err) {
        toast(err.message || "Could not update preset status");
      }
    }
  });

  state.on("gst:settings_updated", renderGstWorkspaceSummary);
  state.on("gst:rates_updated", () => {
    renderGstRatesTable();
    renderGstWorkspaceSummary();
  });
}
