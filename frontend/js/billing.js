// billing.js - Domain logic: calculations, currency formatting, stock movements, and voice parser

export const BN = "০১২৩৪৫৬৭৮৯";

export const norm = s => String(s ?? "").replace(/[০-৯]/g, d => BN.indexOf(d));

export const num = v => {
  const n = parseFloat(norm(v).replace(/,/g, ""));
  return isNaN(n) ? 0 : n;
};

export const optNum = v => (String(v ?? "").trim() === "" ? null : num(v));

export const rupee = n =>
  "₹" + (Number(n) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const rupee0 = n =>
  "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");

export const pk = s => String(s || "").trim().toLowerCase();

export const fmtDate = d =>
  d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }).replace(/ /g, "-");

export const fmtTime = d =>
  d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

export const sumPays = a =>
  Math.round((a || []).reduce((s, p) => s + (p.amt || 0), 0) * 100) / 100;

export function mkPay(amt, mode, kind) {
  const d = new Date();
  return {
    amt: Math.round(amt * 100) / 100,
    mode: mode || "Cash",
    kind: kind || "Payment",
    ts: d.getTime(),
    date: fmtDate(d),
    time: fmtTime(d)
  };
}

export function legacyPays(b) {
  const amt = b.paid > 0 ? Math.min(b.paid, b.total) : b.total;
  return amt > 0 ? [{ amt, mode: b.mode, ts: b.ts, date: b.date, time: b.time }] : [];
}

export const billPaid = b =>
  Array.isArray(b.payments) ? sumPays(b.payments) : sumPays(legacyPays(b));

export const billDue = b =>
  Math.max(0, Math.round(((b.total || 0) - billPaid(b)) * 100) / 100);

export function nextBillNo(code, counter) {
  return `${code || "INV"}-${String((counter || 0) + 1).padStart(5, "0")}`;
}

export function buildRatesMap(bills, products = []) {
  const rates = {};
  const names = new Set();
  
  [...(bills || [])].reverse().forEach(b => {
    (b.items || []).forEach(i => {
      if (i.name) {
        rates[i.name.toLowerCase()] = i.rate;
        names.add(i.name);
      }
    });
  });

  (products || []).forEach(p => {
    if (p.name) {
      rates[pk(p.name)] = p.price;
      names.add(p.name);
    }
  });

  return { rates, itemNames: [...names] };
}

export function calculateBillTotals({
  rowsData,
  discountVal = 0,
  discUnit = "₹",
  offerVal = 0,
  taxVal = 0,
  taxUnit = "₹",
  paidRaw = "",
  pays = [],
  editing = false,
  advMode = false
}) {
  let sub = 0;
  let nItems = 0;
  let qtyTot = 0;
  const processedRows = [];

  rowsData.forEach(r => {
    const q = num(r.qty);
    const rt = num(r.rate);
    const a = q * rt;
    sub += a;

    const name = (r.name || "").trim();
    const filled = !!(name || a);
    if (filled) {
      nItems++;
      qtyTot += q;
    }
    processedRows.push({ name, qty: q, rate: rt, amount: a, filled });
  });

  const dv = num(discountVal);
  const discAmt = discUnit === "%" ? (sub * dv) / 100 : dv;
  const offer = num(offerVal);
  const taxable = Math.max(0, sub - discAmt - offer);

  const tv = num(taxVal);
  const taxAmt = taxUnit === "%" ? (taxable * tv) / 100 : tv;
  const total = Math.round((taxable + taxAmt) * 100) / 100;

  const raw = String(paidRaw ?? "").trim();
  const eff = raw === "" ? (editing ? sumPays(pays) : total) : num(raw);
  const due = Math.max(0, Math.round((total - eff) * 100) / 100);

  let balLabel = "Status";
  let balText = "Fully paid ✓";
  let balClass = "ok";

  if (total <= 0) {
    balLabel = "Balance";
    balText = "—";
    balClass = "";
  } else if (due > 0.004) {
    balLabel = "Balance due";
    balText = rupee(due);
    balClass = "due";
  } else if (raw !== "" && num(raw) > total + 0.004) {
    balLabel = "Change to return";
    balText = rupee(num(raw) - total);
    balClass = "";
  }

  const pkChoice = raw === ""
    ? (advMode ? "adv" : "full")
    : num(raw) <= 0
      ? "due"
      : num(raw) < total - 0.004
        ? "adv"
        : "full";

  return {
    sub,
    discAmt,
    offer,
    taxable,
    taxAmt,
    total,
    due,
    eff,
    balLabel,
    balText,
    balClass,
    nItems,
    qtyTot,
    pk: pkChoice,
    processedRows
  };
}

export function prepareBillData({
  billNo,
  billDate,
  billTime,
  customer,
  items,
  calcResult,
  discountRaw,
  taxRaw,
  mode,
  payments,
  promise = "",
  products = []
}) {
  const now = new Date();
  const validItems = [];

  items.forEach(i => {
    const name = (i.name || "").trim();
    const qty = num(i.qty);
    const rate = num(i.rate);
    const amount = qty * rate;
    if (name || amount) {
      validItems.push({ name, qty, rate, amount });
    }
  });

  const bill = {
    billNo,
    date: billDate || fmtDate(now),
    time: billTime || fmtTime(now),
    ts: now.getTime(),
    customer: {
      name: (customer.name || "").trim() || "Walk-in Customer",
      phone: (customer.phone || "").trim(),
      address: (customer.address || "").trim(),
      carNo: (customer.carNo || "").trim().toUpperCase()
    },
    items: validItems,
    subtotal: calcResult.sub,
    discount: calcResult.discAmt,
    offer: calcResult.offer,
    tax: calcResult.taxAmt,
    total: calcResult.total,
    discountRaw: { v: num(discountRaw?.v), u: discountRaw?.u || "₹" },
    taxRaw: { v: num(taxRaw?.v), u: taxRaw?.u || "₹" },
    mode: mode || "Cash",
    paid: sumPays(payments),
    due: calcResult.due,
    payments: payments || [],
    promise: promise || ""
  };

  // Cost & Profit calculations
  let cost = 0;
  let anyCost = false;
  bill.items.forEach(i => {
    const p = products.find(x => pk(x.name) === pk(i.name));
    if (p && p.cost > 0) {
      cost += p.cost * i.qty;
      anyCost = true;
      i.cost = p.cost;
    }
  });

  if (anyCost) {
    bill.hasCost = true;
    bill.cost = cost;
    bill.profit = Math.round((bill.total - bill.tax - cost) * 100) / 100;
  }

  return bill;
}

export const qtyMap = items => {
  const m = {};
  (items || []).forEach(i => {
    const k = pk(i.name);
    if (k) m[k] = (m[k] || 0) + (i.qty || 0);
  });
  return m;
};

export const lowAt = p => p.stock != null && p.stock <= (p.min ?? 3);

export function calculateStockMove(oldItems, newItems, products) {
  const o = qtyMap(oldItems);
  const n = qtyMap(newItems);
  const lowAlerts = [];
  const updatedProducts = products.map(p => ({ ...p }));

  new Set([...Object.keys(o), ...Object.keys(n)]).forEach(k => {
    const p = updatedProducts.find(x => pk(x.name) === k);
    if (!p || p.stock == null) return;
    const diff = (o[k] || 0) - (n[k] || 0);
    p.stock = Math.round((p.stock + diff) * 100) / 100;

    if ((n[k] || 0) > (o[k] || 0) && lowAt(p)) {
      lowAlerts.push(`${p.name} (${p.stock} left)`);
    }
  });

  return { updatedProducts, lowAlerts };
}

export function parseVoice(t, rates = {}) {
  t = norm(t).toLowerCase().replace(/,/g, "");
  const UQ = "(?:পিস|পিছ|টা(?!কা)|টি|খানা|সেট|pcs?|pieces?|nos?|x|sets?)";
  const UR = "(?:টাকা|টাকায়|রুপি|রুপী|rs\\.?|rupees?|taka|₹|inr)";
  const N = "(\\d+(?:\\.\\d+)?)";

  let q = 0;
  let r = 0;
  const m = t.match(new RegExp(N + "\\s*" + UQ));
  if (m) q = +m[1];

  const mr = t.match(new RegExp(N + "\\s*" + UR)) || t.match(new RegExp("(?:₹|rs\\.?|rupees?)\\s*" + N));
  if (mr) r = +mr[1];

  const nums = [...t.matchAll(/\d+(?:\.\d+)?/g)].map(x => +x[0]);
  if (!q && !r) {
    if (nums.length >= 2) {
      q = nums[0];
      r = nums[1];
    } else if (nums.length === 1) {
      q = 1;
      r = nums[0];
    }
  } else if (!q) {
    q = 1;
  } else if (!r) {
    r = nums.find(n => n !== q) || 0;
  }

  let name = t
    .replace(new RegExp(N + "\\s*(?:" + UR + "|" + UQ + ")?", "g"), " ")
    .replace(/₹|\brs\b\.?|\brupees?\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  name = name.charAt(0).toUpperCase() + name.slice(1);
  if (!r && rates[name.toLowerCase()]) {
    r = rates[name.toLowerCase()];
  }

  return { name, q, r };
}
