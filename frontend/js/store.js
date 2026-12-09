// store.js - MongoDB Atlas REST API client, defaults, and data export/import

export const DEFAULT_SHOP = {
  name: "DRIFT",
  code: "DRF",
  tagline: "Car Accessories • Premium Quality • Style Your Ride",
  address: "Jodthbhim, Newtown, Baligari, West Bengal - 700160",
  phone: "+91 81588 66716",
  email: "",
  gstin: "",
  upi: "",
  brand: "#ff4d2e",
  logo: "",
  notes: "Thank you for shopping with Drift!\nGoods once sold are subject to store policy.\nWarranty, if any, is as per the manufacturer's terms.\nPlease keep this bill for future reference.",
  thanks: "Thank you • Drive safe • Visit again"
};

export const PAY_MODES = ["Cash", "UPI", "Card", "Bank Transfer", "Online"];
export const ROWS = 12;

const API_BASE = "/api";

/**
 * Universal JSON fetch helper for backend REST APIs
 * Includes credentials: "include" for HttpOnly cookie exchange
 */
export async function apiFetch(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint.startsWith("/") ? endpoint : "/" + endpoint}`;
  const config = {
    credentials: "include", // Ensure HttpOnly authentication cookies are sent and received
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    },
    ...options
  };

  if (config.body && typeof config.body === "object" && !(config.body instanceof FormData)) {
    config.body = JSON.stringify(config.body);
  }

  const res = await fetch(url, config);
  const data = await res.json().catch(() => null);

  if (!res.ok) {
    const errorMsg = data?.message || `Request failed with status ${res.status}`;
    const err = new Error(errorMsg);
    err.status = res.status;
    err.data = data;

    // Dispatch global unauthorized event on protected API 401 failures
    if (res.status === 401 && !endpoint.includes("/auth/")) {
      window.dispatchEvent(new CustomEvent("drift:unauthorized", { detail: { endpoint, data } }));
    }

    throw err;
  }

  return data;
}

// ==========================================
// Authentication APIs
// ==========================================

export async function apiLogin(username, password) {
  return apiFetch("/auth/login", {
    method: "POST",
    body: { username, password }
  });
}

export async function apiLogout() {
  return apiFetch("/auth/logout", {
    method: "POST"
  });
}

export async function apiGetMe() {
  return apiFetch("/auth/me");
}

// ==========================================
// REST API Services for MongoDB Atlas
// ==========================================

// Bills API
export async function apiGetBills(params = {}) {
  const qs = new URLSearchParams(params).toString();
  return apiFetch(`/bills${qs ? `?${qs}` : ""}`);
}

export async function apiGetBillById(id) {
  return apiFetch(`/bills/${encodeURIComponent(id)}`);
}

export async function apiCreateBill(billData) {
  return apiFetch("/bills", {
    method: "POST",
    body: billData
  });
}

export async function apiUpdateBill(id, billData) {
  return apiFetch(`/bills/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: billData
  });
}

export async function apiDeleteBill(id) {
  return apiFetch(`/bills/${encodeURIComponent(id)}`, {
    method: "DELETE"
  });
}

// Products API
export async function apiGetProducts() {
  return apiFetch("/products");
}

export async function apiGetProductById(id) {
  return apiFetch(`/products/${encodeURIComponent(id)}`);
}

export async function apiCreateProduct(productData) {
  return apiFetch("/products", {
    method: "POST",
    body: productData
  });
}

export async function apiUpdateProduct(id, productData) {
  return apiFetch(`/products/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: productData
  });
}

export async function apiDeleteProduct(id) {
  return apiFetch(`/products/${encodeURIComponent(id)}`, {
    method: "DELETE"
  });
}

export async function apiBulkUpdateProductsGst(payload) {
  return apiFetch("/products/bulk-gst", {
    method: "POST",
    body: payload
  });
}

// Shop Profile API
export async function apiGetShopProfile() {
  return apiFetch("/shop-profile");
}

export async function apiUpdateShopProfile(profileData) {
  return apiFetch("/shop-profile", {
    method: "PUT",
    body: profileData
  });
}

// Counter API
export async function apiGetCounter() {
  return apiFetch("/counters");
}

export async function apiGetNextBillNo(prefix) {
  return apiFetch("/counters/next", {
    method: "POST",
    body: prefix ? { prefix } : {}
  });
}

// Settings API
export async function apiGetSettings() {
  return apiFetch("/settings");
}

export async function apiUpdateSetting(key, value) {
  return apiFetch("/settings", {
    method: "PUT",
    body: { key, value }
  });
}

export async function apiUpdateSettings(settingsObj) {
  return apiFetch("/settings", {
    method: "PUT",
    body: settingsObj
  });
}

// GST Configuration & Rate Presets API
export async function apiGetGstSettings() {
  return apiFetch("/gst/settings");
}

export async function apiUpdateGstSettings(data) {
  return apiFetch("/gst/settings", {
    method: "PUT",
    body: data
  });
}

export async function apiGetGstRates() {
  return apiFetch("/gst/rates");
}

export async function apiCreateGstRate(data) {
  return apiFetch("/gst/rates", {
    method: "POST",
    body: data
  });
}

export async function apiUpdateGstRate(id, data) {
  return apiFetch(`/gst/rates/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: data
  });
}

export async function apiToggleGstRateStatus(id, isActive) {
  return apiFetch(`/gst/rates/${encodeURIComponent(id)}/status`, {
    method: "PATCH",
    body: { isActive }
  });
}

export async function apiCalculateGst(payload) {
  return apiFetch("/gst/calculate", {
    method: "POST",
    body: payload
  });
}

// Customers, Suppliers & Purchases API
export async function apiGetCustomers() {
  return apiFetch("/customers");
}
export async function apiCreateCustomer(data) {
  return apiFetch("/customers", { method: "POST", body: data });
}
export async function apiUpdateCustomer(id, data) {
  return apiFetch(`/customers/${encodeURIComponent(id)}`, { method: "PUT", body: data });
}
export async function apiToggleCustomerStatus(id, isActive) {
  return apiFetch(`/customers/${encodeURIComponent(id)}/status`, { method: "PATCH", body: { isActive } });
}

export async function apiGetSuppliers() {
  return apiFetch("/suppliers");
}
export async function apiCreateSupplier(data) {
  return apiFetch("/suppliers", { method: "POST", body: data });
}
export async function apiUpdateSupplier(id, data) {
  return apiFetch(`/suppliers/${encodeURIComponent(id)}`, { method: "PUT", body: data });
}
export async function apiToggleSupplierStatus(id, isActive) {
  return apiFetch(`/suppliers/${encodeURIComponent(id)}/status`, { method: "PATCH", body: { isActive } });
}

export async function apiGetPurchases() {
  return apiFetch("/purchases");
}
export async function apiCreatePurchase(data) {
  return apiFetch("/purchases", { method: "POST", body: data });
}

// GST Invoices API
export async function apiGetGstInvoices() {
  return apiFetch("/gst/invoices");
}
export async function apiCreateGstInvoice(data) {
  return apiFetch("/gst/invoices", { method: "POST", body: data });
}
export async function apiUpdateGstInvoice(id, data) {
  return apiFetch(`/gst/invoices/${encodeURIComponent(id)}`, { method: "PUT", body: data });
}
export async function apiFinalizeGstInvoice(id, data) {
  return apiFetch(`/gst/invoices/${encodeURIComponent(id)}/finalize`, { method: "POST", body: data });
}
export async function apiRecordGstPayment(id, data) {
  return apiFetch(`/gst/invoices/${encodeURIComponent(id)}/payments`, { method: "POST", body: data });
}
export async function apiCancelGstInvoice(id, reason) {
  return apiFetch(`/gst/invoices/${encodeURIComponent(id)}/cancel`, { method: "POST", body: { reason } });
}

export async function apiGetGstReports(params = {}) {
  const qs = new URLSearchParams(params).toString();
  return apiFetch(`/gst/reports${qs ? `?${qs}` : ""}`);
}

// ==========================================
// Initialization & Backward Compatible API
// ==========================================

export async function loadInitialData() {
  let shop = { ...DEFAULT_SHOP };
  let bills = [];
  let counter = 0;
  let products = [];
  let soundOn = true;
  let darkMode = false;
  let cMode = "comb";
  let toured = false;
  let gstSettings = null;
  let gstRates = [];
  let customers = [];
  let suppliers = [];
  let purchases = [];
  let gstInvoices = [];

  try {
    const [shopRes, billsRes, counterRes, prodsRes, setsRes, gstSetRes, gstRatesRes, custRes, supRes, purRes, gstInvRes] = await Promise.allSettled([
      apiGetShopProfile(),
      apiGetBills(),
      apiGetCounter(),
      apiGetProducts(),
      apiGetSettings(),
      apiGetGstSettings(),
      apiGetGstRates(),
      apiGetCustomers(),
      apiGetSuppliers(),
      apiGetPurchases(),
      apiGetGstInvoices()
    ]);

    if (shopRes.status === "fulfilled" && shopRes.value?.data) {
      shop = { ...DEFAULT_SHOP, ...shopRes.value.data };
    }

    if (billsRes.status === "fulfilled" && Array.isArray(billsRes.value?.data)) {
      bills = billsRes.value.data;
    }

    if (counterRes.status === "fulfilled" && counterRes.value?.data) {
      counter = Number(counterRes.value.data.seq) || 0;
    }

    if (prodsRes.status === "fulfilled" && Array.isArray(prodsRes.value?.data)) {
      products = prodsRes.value.data;
    }

    if (setsRes.status === "fulfilled" && setsRes.value?.data) {
      const s = setsRes.value.data;
      if (s.sound !== undefined) soundOn = !!s.sound;
      if (s.dark !== undefined) darkMode = !!s.dark;
      if (s.cmode !== undefined) cMode = s.cmode;
      if (s.toured !== undefined) toured = !!s.toured;
    }

    if (gstSetRes.status === "fulfilled" && gstSetRes.value?.data) {
      gstSettings = gstSetRes.value.data;
    }

    if (gstRatesRes.status === "fulfilled" && Array.isArray(gstRatesRes.value?.data)) {
      gstRates = gstRatesRes.value.data;
    }

    if (custRes.status === "fulfilled" && Array.isArray(custRes.value?.data)) {
      customers = custRes.value.data;
    }

    if (supRes.status === "fulfilled" && Array.isArray(supRes.value?.data)) {
      suppliers = supRes.value.data;
    }

    if (purRes.status === "fulfilled" && Array.isArray(purRes.value?.data)) {
      purchases = purRes.value.data;
    }

    if (gstInvRes.status === "fulfilled" && Array.isArray(gstInvRes.value?.data)) {
      gstInvoices = gstInvRes.value.data;
    }
  } catch (err) {
    console.warn("Could not connect to backend, using default initial data:", err);
  }

  return { shop, bills, counter, products, soundOn, darkMode, cMode, toured, gstSettings, gstRates, customers, suppliers, purchases, gstInvoices };
}

export function downloadFile(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export const stamp = () => new Date().toISOString().slice(0, 10);

export function exportBackupJSON(shop, bills, counter) {
  const data = JSON.stringify({ version: 1, shop, bills, counter }, null, 1);
  downloadFile(`billing-backup-${stamp()}.json`, data, "application/json");
}

export function exportBillsCSV(bills, getBillPaid, getBillDue) {
  const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = ["Bill No", "Date", "Time", "Customer", "Phone", "Items", "Subtotal", "Discount", "Offer", "Tax", "Total", "Payment", "Paid", "Due"];
  const rows = bills.map(b => [
    b.billNo,
    b.date,
    b.time,
    b.customer?.name || "",
    b.customer?.phone || "",
    (b.items || []).map(i => `${i.name} x${i.qty}`).join("; "),
    b.subtotal,
    b.discount,
    b.offer,
    b.tax,
    b.total,
    b.mode,
    getBillPaid(b),
    getBillDue(b)
  ].map(q).join(","));

  downloadFile(`bills-${stamp()}.csv`, "\uFEFF" + [head.map(q).join(","), ...rows].join("\r\n"), "text/csv;charset=utf-8");
}

export function parseBackupFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const d = JSON.parse(reader.result);
        if (!Array.isArray(d.bills)) {
          throw new Error("Invalid bills array");
        }
        resolve(d);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}
