// backend/config/sheetsDB.js
// Google Sheets database bridge via Google Apps Script Web App

const CACHE_TTL_MS = 15_000;
const sheetCache = new Map();

function getConfig() {
  const url = process.env.GOOGLE_SHEETS_WEBAPP_URL;
  const secret = process.env.GOOGLE_SHEETS_SECRET;
  if (!url || !secret) {
    throw new Error("Missing GOOGLE_SHEETS_WEBAPP_URL or GOOGLE_SHEETS_SECRET in environment variables.");
  }
  return { url, secret };
}

async function callAppsScript(payload) {
  const { url, secret } = getConfig();
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, secret }),
    redirect: "follow",
    signal: AbortSignal.timeout(15000)
  });

  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Invalid response from Google Sheets Web App: ${text.slice(0, 200)}`);
  }

  if (!json.success) {
    throw new Error(json.message || "Google Sheets operation failed");
  }

  return json;
}

export function invalidateCache(sheet) {
  if (sheet) {
    sheetCache.delete(sheet);
  } else {
    sheetCache.clear();
  }
}

export async function initSheets() {
  const res = await callAppsScript({ action: "init" });
  console.log(`✅ Google Sheets Connected: ${res.message}`);
  return true;
}

export async function listRows(sheet, { bypassCache = false } = {}) {
  const cached = sheetCache.get(sheet);
  if (!bypassCache && cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.data;
  }

  const res = await callAppsScript({ action: "list", sheet });
  const rows = Array.isArray(res.data) ? res.data : [];
  sheetCache.set(sheet, { data: rows, ts: Date.now() });
  return rows;
}

function sanitizeForSheet(data) {
  if (!data || typeof data !== "object") return data;
  const clean = { ...data };
  for (const [k, v] of Object.entries(clean)) {
    // Prefix strings starting with '+' or '=' with a leading apostrophe
    // so Google Sheets stores them as literal text instead of evaluating formulas (#ERROR!)
    if (typeof v === "string" && (v.startsWith("+") || v.startsWith("="))) {
      clean[k] = `'${v}`;
    }
  }
  return clean;
}

export async function insertRow(sheet, data) {
  const res = await callAppsScript({ action: "insert", sheet, data: sanitizeForSheet(data) });
  invalidateCache(sheet);
  return res.data;
}

export async function updateRow(sheet, keyField, keyValue, data) {
  const res = await callAppsScript({ action: "update", sheet, keyField, keyValue, data: sanitizeForSheet(data) });
  invalidateCache(sheet);
  return res.data;
}

export async function upsertRow(sheet, keyField, keyValue, data) {
  const res = await callAppsScript({ action: "upsert", sheet, keyField, keyValue, data: sanitizeForSheet(data) });
  invalidateCache(sheet);
  return res.data;
}

export async function deleteRow(sheet, keyField, keyValue) {
  const res = await callAppsScript({ action: "delete", sheet, keyField, keyValue });
  invalidateCache(sheet);
  return res.success;
}

export default {
  initSheets,
  listRows,
  insertRow,
  updateRow,
  upsertRow,
  deleteRow,
  invalidateCache
};
