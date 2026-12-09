// Google Apps Script (Code.gs) for DRIFT Billing Advance
// Paste into Extensions -> Apps Script in your DRIFT Billing Google Sheet,
// set API_SECRET to match GOOGLE_SHEETS_SECRET, and deploy a new Web App version.

const API_SECRET = "DriftSheet@2026";

const SCHEMAS = {
  Bills: [
    "id", "billNo", "date", "time", "ts",
    "customerName", "customerPhone", "customerAddress", "customerCarNo",
    "items", "subtotal", "discount", "offer", "tax", "total",
    "discountRaw", "taxRaw", "mode", "paid", "due", "payments",
    "promise", "hasCost", "cost", "profit", "createdAt", "updatedAt"
  ],
  Products: [
    "id", "name", "price", "cost", "stock", "min", "createdAt", "updatedAt",
    "sku", "unit", "HSN_Code", "Purchase_Price", "GST_Rate_ID", "GST_Rate",
    "GST_Price_Type", "GST_Selling_Price_Override", "Tax_Category",
    "GST_Configured", "GST_Updated_At"
  ],
  Counters: ["name", "seq", "prefix", "createdAt", "updatedAt"],
  Settings: ["key", "value", "createdAt", "updatedAt"],
  ShopProfile: [
    "id", "name", "code", "tagline", "address", "phone", "email",
    "gstin", "upi", "brand", "logo", "notes", "thanks", "createdAt", "updatedAt"
  ],
  Users: ["id", "username", "passwordHash", "role", "isActive", "createdAt", "updatedAt"],
  GST_Settings: ["Setting_Key", "Setting_Value", "Updated_At", "Updated_By"],
  GST_Rates: [
    "Rate_ID", "Rate_Name", "Total_GST_Rate", "CGST_Rate", "SGST_Rate",
    "IGST_Rate", "Tax_Category", "Effective_From", "Effective_To",
    "Is_Active", "Created_At", "Updated_At"
  ],
  Customers: [
    "Customer_ID", "Customer_Name", "Business_Name", "Phone", "Email",
    "Car_Number", "GSTIN", "Registration_Type", "Billing_Address",
    "Shipping_Address", "State", "State_Code", "PIN_Code", "Notes",
    "Is_Active", "Created_At", "Updated_At"
  ],
  Suppliers: [
    "Supplier_ID", "Legal_Name", "Trade_Name", "Contact_Person", "Phone",
    "Email", "GSTIN", "Address", "State", "State_Code", "Bank_Details",
    "Notes", "Is_Active", "Created_At", "Updated_At"
  ],
  Purchases: [
    "Purchase_ID", "Purchase_No", "Supplier_ID", "Supplier_Snapshot",
    "Supplier_Invoice_No", "Invoice_Date", "Place_Of_Supply_State",
    "Place_Of_Supply_Code", "Supply_Nature", "Taxable_Value", "CGST_Total",
    "SGST_Total", "IGST_Total", "Total_GST", "Round_Off", "Grand_Total",
    "Payment_Status", "Paid_Amount", "Due_Amount", "Payments",
    "ITC_Eligibility", "Notes", "Created_At", "Updated_At", "Created_By"
  ],
  Purchase_Items: [
    "Item_ID", "Purchase_ID", "SL", "Product_ID", "Product_Name", "HSN_Code",
    "Quantity", "Unit", "Purchase_Price", "Discount_Value", "Discount_Unit",
    "GST_Rate", "CGST_Amount", "SGST_Amount", "IGST_Amount",
    "Taxable_Value", "Line_Total"
  ],
  GST_Invoices: [
    "Invoice_ID", "Invoice_No", "Idempotency_Key", "Lifecycle_Status",
    "Document_Type", "Billing_Mode", "Invoice_Date", "Financial_Year",
    "Payment_Terms", "Reverse_Charge", "Place_Of_Supply_State",
    "Place_Of_Supply_Code", "Supply_Nature", "Pricing_Mode", "Round_Off_Mode",
    "Seller_Snapshot", "Buyer_Snapshot", "Customer_ID", "Subtotal",
    "Discount_Total", "Taxable_Value", "CGST_Total", "SGST_Total",
    "IGST_Total", "Total_GST", "Additional_Charges", "Round_Off",
    "Grand_Total", "Amount_In_Words", "Payment_Status", "Paid_Amount",
    "Due_Amount", "Payments", "Override_Audit", "Tax_Rate_Snapshot",
    "Review_Required", "Review_Reason", "Notes", "Finalized_At",
    "Cancelled_At", "Cancel_Reason", "Created_At", "Updated_At", "Created_By"
  ],
  GST_Invoice_Items: [
    "Item_ID", "Invoice_ID", "SL", "Product_ID", "Product_Name", "HSN_Code",
    "Quantity", "Unit", "Unit_Price", "Price_Type", "Discount_Value",
    "Discount_Unit", "GST_Rate_ID", "GST_Rate", "Tax_Category",
    "Taxable_Value", "CGST_Rate", "CGST_Amount", "SGST_Rate", "SGST_Amount",
    "IGST_Rate", "IGST_Amount", "Total_Tax", "Line_Total",
    "Rate_Overridden", "Product_Snapshot"
  ]
};

function syncHeadersNonDestructive(sheet, expectedHeaders) {
  if (!expectedHeaders || !expectedHeaders.length) return;
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]).setFontWeight("bold");
    sheet.setFrozenRows(1);
    return;
  }
  const lastCol = sheet.getLastColumn();
  const current = lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0] : [];
  const missing = expectedHeaders.filter(h => current.indexOf(h) === -1);
  if (missing.length > 0) {
    sheet.getRange(1, current.length + 1, 1, missing.length).setValues([missing]).setFontWeight("bold");
  }
}

function getOrCreateSheet(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  syncHeadersNonDestructive(sheet, SCHEMAS[name]);
  return sheet;
}

function initAllSheets() {
  Object.keys(SCHEMAS).forEach(getOrCreateSheet);
}

function readRows(sheetName) {
  const sheet = getOrCreateSheet(sheetName);
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  const headers = data[0];
  return data.slice(1).map(row => {
    const obj = {};
    headers.forEach((h, i) => { obj[h] = row[i]; });
    return obj;
  });
}

function writeRow(sheetName, item) {
  const sheet = getOrCreateSheet(sheetName);
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const row = headers.map(h => (item[h] !== undefined && item[h] !== null ? item[h] : ""));
  sheet.appendRow(row);
  return item;
}

function updateRow(sheetName, keyField, keyValue, updates) {
  const sheet = getOrCreateSheet(sheetName);
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return null;
  const headers = data[0];
  const keyIdx = headers.indexOf(keyField);
  if (keyIdx === -1) return null;

  for (let r = 1; r < data.length; r++) {
    if (String(data[r][keyIdx]) === String(keyValue)) {
      const updatedObj = {};
      headers.forEach((h, c) => {
        const val = updates[h] !== undefined ? updates[h] : data[r][c];
        updatedObj[h] = val;
        data[r][c] = val !== undefined && val !== null ? val : "";
      });
      sheet.getRange(r + 1, 1, 1, headers.length).setValues([data[r]]);
      return updatedObj;
    }
  }
  return null;
}

function deleteRow(sheetName, keyField, keyValue) {
  const sheet = getOrCreateSheet(sheetName);
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return false;
  const keyIdx = data[0].indexOf(keyField);
  if (keyIdx === -1) return false;

  for (let r = data.length - 1; r >= 1; r--) {
    if (String(data[r][keyIdx]) === String(keyValue)) {
      sheet.deleteRow(r + 1);
      return true;
    }
  }
  return false;
}

function nextCounterAtomic(name, prefix) {
  const counterName = String(name || "bill");
  const rows = readRows("Counters");
  const existing = rows.find(r => String(r.name) === counterName);
  const nextSeq = (Number(existing && existing.seq) || 0) + 1;
  const now = new Date().toISOString();
  const payload = {
    name: counterName,
    seq: nextSeq,
    prefix: prefix || (existing && existing.prefix) || "DRF",
    createdAt: (existing && existing.createdAt) || now,
    updatedAt: now
  };
  if (existing) {
    updateRow("Counters", "name", counterName, payload);
  } else {
    writeRow("Counters", payload);
  }
  return payload;
}

function jsonOut(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const body = JSON.parse(e.postData.contents || "{}");
    if (body.secret !== API_SECRET) {
      return jsonOut({ success: false, message: "Unauthorized" });
    }

    const { action, sheet, keyField, keyValue, data, name, prefix } = body;

    if (action === "init") {
      initAllSheets();
      return jsonOut({ success: true, message: "All sheets initialized" });
    }
    if (action === "next_counter") {
      return jsonOut({ success: true, data: nextCounterAtomic(name, prefix) });
    }
    if (!SCHEMAS[sheet]) {
      return jsonOut({ success: false, message: "Invalid sheet name" });
    }
    if (action === "list") {
      return jsonOut({ success: true, data: readRows(sheet) });
    }
    if (action === "insert") {
      return jsonOut({ success: true, data: writeRow(sheet, data) });
    }
    if (action === "batch_insert") {
      const sheetObj = getOrCreateSheet(sheet);
      const headers = sheetObj.getRange(1, 1, 1, sheetObj.getLastColumn()).getValues()[0];
      const rows = (Array.isArray(data) ? data : []).map(item =>
        headers.map(h => (item[h] !== undefined && item[h] !== null ? item[h] : ""))
      );
      if (rows.length > 0) {
        sheetObj.getRange(sheetObj.getLastRow() + 1, 1, rows.length, headers.length).setValues(rows);
      }
      return jsonOut({ success: true, count: rows.length });
    }
    if (action === "update") {
      const updated = updateRow(sheet, keyField, keyValue, data);
      return jsonOut({ success: !!updated, data: updated });
    }
    if (action === "upsert") {
      const updated = updateRow(sheet, keyField, keyValue, data);
      if (updated) return jsonOut({ success: true, data: updated });
      return jsonOut({ success: true, data: writeRow(sheet, data) });
    }
    if (action === "delete") {
      const deleted = deleteRow(sheet, keyField, keyValue);
      return jsonOut({ success: deleted });
    }

    return jsonOut({ success: false, message: "Unknown action" });
  } catch (err) {
    return jsonOut({ success: false, message: err.message });
  } finally {
    lock.releaseLock();
  }
}
