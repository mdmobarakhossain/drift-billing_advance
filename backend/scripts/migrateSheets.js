// backend/scripts/migrateSheets.js
// Idempotent, non-destructive Google Sheets schema initialization & verification script.
// Safe to run repeatedly: appends missing tabs/headers without modifying existing rows.

import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "..", ".env") });
dotenv.config();

import { initSheets, listRows } from "../config/sheetsDB.js";

const EXPECTED_SHEETS = [
  "Bills",
  "Products",
  "Counters",
  "Settings",
  "ShopProfile",
  "Users",
  "GST_Settings",
  "GST_Rates",
  "Customers",
  "Suppliers",
  "Purchases",
  "Purchase_Items",
  "GST_Invoices",
  "GST_Invoice_Items"
];

async function runMigration() {
  console.log("=======================================================");
  console.log("DRIFT BILLING ADVANCE - IDEMPOTENT SHEETS MIGRATION");
  console.log("=======================================================");

  await initSheets();

  const report = [];
  for (const sheet of EXPECTED_SHEETS) {
    try {
      const rows = await listRows(sheet, { bypassCache: true });
      report.push({ sheet, status: "READY", existingRows: rows.length });
      console.log(`✅ ${sheet.padEnd(20)} READY (${rows.length} rows preserved)`);
    } catch (err) {
      report.push({ sheet, status: "PENDING_APPS_SCRIPT_UPDATE", error: err.message });
      console.log(`⚠️ ${sheet.padEnd(20)} ${err.message}`);
    }
  }

  const pending = report.filter(r => r.status !== "READY");
  console.log(`\nSummary: ${report.length - pending.length} / ${report.length} sheets ready.`);
  if (pending.length > 0) {
    console.log("Action needed: Redeploy backend/scripts/appsScript.gs in Extensions -> Apps Script.");
    process.exitCode = 2;
  }
}

runMigration().catch(err => {
  console.error("Migration check failed:", err.message);
  process.exit(1);
});
