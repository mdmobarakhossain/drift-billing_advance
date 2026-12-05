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

export const PAY_MODES = ["Cash", "UPI", "Card", "Online"];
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

  try {
    const [shopRes, billsRes, counterRes, prodsRes, setsRes] = await Promise.allSettled([
      apiGetShopProfile(),
      apiGetBills(),
      apiGetCounter(),
      apiGetProducts(),
      apiGetSettings()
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
  } catch (err) {
    console.warn("Could not connect to MongoDB Atlas backend, using default initial data:", err);
  }

  return { shop, bills, counter, products, soundOn, darkMode, cMode, toured };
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
