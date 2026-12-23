// script.js - Application coordinator and entry point (ES Module)

import { auth } from "./auth.js";
import { preparePrintPages, cleanupPrintPages } from "./print.js";
import { initGstConfigUI, renderGstWorkspaceSummary, switchDlgTab } from "./gstConfigUI.js";
import { initGstCalculatorUI } from "./gstCalcUI.js";
import { initPartiesUI, renderCustomersTable, renderSuppliersTable, renderPurchasesTable } from "./partiesUI.js";
import { initGstBillingUI, loadGstInvoice, getCurrentGstInvoiceForPrint } from "./gstBillingUI.js";
import { prepareGstPrint, cleanupGstPrint } from "./gstPrint.js";
import { initGstReportsUI, refreshReportsDashboard } from "./gstReportsUI.js";

import {
  $,
  esc,
  reduced,
  toast,
  setLogo,
  applyShop,
  ding,
  SFX,
  SFX_MAP,
  celebrate,
  buildRows,
  addRow,
  animateTotal,
  totalNow,
  makeSplit,
  mini,
  pdlg,
  miniUpdate,
  openPreview,
  qrUpdate,
  renderProducts,
  renderQuick,
  statExtras,
  countUp,
  dueChip,
  profitLine,
  extraCards,
  tour,
  tourShow,
  tourStart,
  tourNext,
  tourEnd,
  openHelpGuide
} from "./ui.js";

import {
  norm,
  num,
  optNum,
  rupee,
  rupee0,
  fmtDate,
  fmtTime,
  sumPays,
  mkPay,
  legacyPays,
  billPaid,
  billDue,
  nextBillNo,
  calculateBillTotals,
  prepareBillData,
  parseVoice,
  pk
} from "./billing.js";

import {
  ROWS,
  PAY_MODES,
  exportBackupJSON,
  exportBillsCSV,
  parseBackupFile
} from "./store.js";

import { state } from "./state.js";

// Active drag handle
let drag = null;
let lastTot = null;
let lastDue = 0;
let editProdId = null;
let tmpLogo = "";

// Split payment instances
const splitA = makeSplit(
  $("splitBox"),
  () => Math.max(0, lastTot || 0),
  () => {
    $("paid").value = String(splitA.sum() || 0);
    calc();
  },
  false
);

const splitB = makeSplit(
  $("rcvSplit"),
  () => lastDue,
  () => {
    $("rcv").value = String(splitB.sum() || 0);
    calc();
  },
  true
);

// Tab and view indicators
function moveInd() {
  const b = document.querySelector(".tabs button.on");
  if (b && $("ind")) {
    $("ind").style.left = b.offsetLeft + "px";
    $("ind").style.width = b.offsetWidth + "px";
  }
}

function setTab(name) {
  state.setTab(name);
}

// Status text
function updateStatus() {
  const s = $("status");
  if (!s) return;
  if (state.editing && !state.dirty) {
    s.textContent = "Saved ✓";
    s.className = "saved";
  } else if (state.editing) {
    s.textContent = "Unsaved changes";
    s.className = "";
  } else {
    s.textContent = "Draft";
    s.className = "";
  }
}

// Clock ticker
function tick() {
  if (state.editing) return;
  const d = new Date();
  $("billDate").textContent = fmtDate(d);
  $("billTime").textContent = fmtTime(d);
}
setInterval(tick, 1000);

// Get current payment allocations
function resolvePayments(total) {
  if (!state.editing && state.splitMode) {
    const parts = splitA.alloc(total);
    const sum = sumPays(parts);
    const kind = sum < total - 0.004 ? "Advance" : "Payment";
    return parts.map(p => mkPay(p.amt, p.mode, kind));
  }

  const raw = $("paid").value.trim();
  if (!state.editing) {
    const amt = raw === "" ? total : Math.min(num(raw), total);
    return amt > 0 ? [mkPay(amt, $("mode").value, amt < total - 0.004 ? "Advance" : "Payment")] : [];
  }

  if (raw === "") return state.pays;
  const v = Math.min(num(raw), total);
  if (Math.abs(v - sumPays(state.pays)) < 0.005) return state.pays;
  return v > 0 ? [mkPay(v, $("mode").value, v < total - 0.004 ? "Advance" : "Payment")] : [];
}

// Central calculate function (no monkey patching!)
export function calc() {
  const rowsData = [...document.querySelectorAll("#rows tr")].map(tr => ({
    name: tr.querySelector(".name")?.value || "",
    qty: tr.querySelector(".qty")?.value || "",
    rate: tr.querySelector(".rate")?.value || ""
  }));

  const calcResult = calculateBillTotals({
    rowsData,
    discountVal: $("discount").value,
    discUnit: $("discUnit").value,
    offerVal: $("offer").value,
    taxVal: $("tax").value,
    taxUnit: $("taxUnit").value,
    paidRaw: $("paid").value,
    pays: state.pays,
    editing: state.editing,
    advMode: state.advMode
  });

  // Update row amounts and empty classes
  document.querySelectorAll("#rows tr").forEach((tr, i) => {
    const pr = calcResult.processedRows[i];
    if (!pr) return;
    tr.querySelector(".amt").textContent = pr.amount
      ? pr.amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : "";
    tr.classList.toggle("empty", !pr.filled);
  });

  // Item summary
  $("itemSum").innerHTML = calcResult.nItems
    ? `<b>${calcResult.nItems}</b> item${calcResult.nItems > 1 ? "s" : ""} &nbsp;•&nbsp; Total qty <b>${+calcResult.qtyTot.toFixed(2)}</b>`
    : "";

  // Discount / Tax hints
  const dv = num($("discount").value);
  const du = $("discUnit").value;
  $("discount").closest(".row").classList.toggle("zero", !dv);
  $("offer").closest(".row").classList.toggle("zero", !num($("offer").value));
  $("tax").closest(".row").classList.toggle("zero", !num($("tax").value));

  $("subtotal").textContent = rupee(calcResult.sub);
  $("discHint").textContent = du === "%" && dv ? "− " + rupee(calcResult.discAmt) : "";
  const tv = num($("tax").value);
  const tu = $("taxUnit").value;
  $("taxHint").textContent = tu === "%" && tv ? "+ " + rupee(calcResult.taxAmt) : "";

  if (calcResult.total !== totalNow || !$("total").textContent.trim()) {
    animateTotal(calcResult.total);
  }

  // Balance and status
  const bal = $("balance");
  $("balLabel").textContent = calcResult.balLabel;
  bal.textContent = calcResult.balText;
  bal.className = calcResult.balClass;

  // Due box
  const showPay = state.editing && calcResult.due > 0.004;
  $("dueBox").hidden = !showPay;
  if (showPay) {
    $("dueAmt").textContent = rupee(calcResult.due);
    const r = $("rcv").value.trim();
    $("payBtn").textContent = "Pay " + rupee(r === "" ? calcResult.due : Math.min(num(r), calcResult.due));
  }

  // Payment history
  $("payHist").innerHTML =
    state.editing && state.pays.length
      ? "<b>Payment history</b><br>" +
        state.pays
          .map(p => `${esc(p.date)} &nbsp;•&nbsp; <b>${esc(p.kind || "Payment")}</b> ${rupee(p.amt)} (${esc(p.mode)})`)
          .join("<br>") +
        (calcResult.due > 0.004
          ? `<br><b style="color:var(--danger)">Remaining due ${rupee(calcResult.due)}</b>`
          : `<br><b style="color:var(--green)">Bill cleared ✓</b>`)
      : "";

  // Payment type buttons
  $("ptype").hidden = state.editing;
  document.querySelectorAll("#ptype button").forEach(b => {
    b.classList.toggle("on", state.splitMode ? b.dataset.k === "split" : b.dataset.k === calcResult.pk);
  });

  // Promise row
  $("promiseRow").hidden = !(calcResult.due > 0.004);
  $("promiseRow").classList.toggle("nodate", !$("promise").value);

  // Split calculations
  lastDue = calcResult.due;
  splitA.foot();
  splitB.foot();

  // Mini preview & QR code
  miniUpdate(calcResult);
  qrUpdate(calcResult, state.shop);

  if (state.editing || !$("cPhone").value) {
    $("ledger").hidden = true;
  }

  if (lastTot !== null && calcResult.total !== lastTot) {
    const t = $("total");
    t.classList.remove("pop");
    void t.offsetWidth;
    t.classList.add("pop");
  }
  lastTot = calcResult.total;

  state.emit("bill:calculated", calcResult);

  return calcResult;
}

// Split payment controls
function setSplit(on, recalc = true) {
  state.splitMode = on;
  $("splitBox").hidden = !on;
  $("modeRow").hidden = on;
  $("paid").readOnly = on;
  if (on) {
    $("paid").value = String(splitA.sum() || 0);
    splitA.render();
  }
  if (recalc) calc();
}

function rcvReset() {
  state.rcvOn = false;
  $("rcvSplit").hidden = true;
  $("rcv").readOnly = false;
  $("rcv").value = "";
  $("rcvMode").closest(".row").hidden = false;
  $("rcvSplitBtn").textContent = "＋ Split into multiple ways";
  splitB.reset();
}

// Collect bill data
function collect() {
  const c = calc();
  const payments = resolvePayments(c.total);

  const rows = [...document.querySelectorAll("#rows tr")].map(tr => ({
    name: tr.querySelector(".name")?.value || "",
    qty: tr.querySelector(".qty")?.value || "",
    rate: tr.querySelector(".rate")?.value || ""
  }));

  let mode = $("mode").value;
  const ms = [...new Set((payments || []).map(p => p.mode))];
  if (ms.length > 1) {
    mode = ms.join(" + ");
  }

  return prepareBillData({
    billNo: $("billNo").textContent,
    billDate: $("billDate").textContent,
    billTime: $("billTime").textContent,
    customer: {
      name: $("cName").value,
      phone: $("cPhone").value,
      address: $("cAddr").value,
      carNo: $("cCar").value
    },
    items: rows,
    calcResult: c,
    discountRaw: { v: $("discount").value, u: $("discUnit").value },
    taxRaw: { v: $("tax").value, u: $("taxUnit").value },
    mode,
    payments,
    promise: $("promise").value || "",
    products: state.products
  });
}

// Save bill
let isSavingBill = false;

async function save(silent = false) {
  if (isSavingBill) return false;
  if (state.editing && !state.dirty) {
    if (!silent) toast("Already saved");
    return true;
  }

  const b = collect();
  isSavingBill = true;
  const saveBtn = $("saveBtn");
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.classList.add("loading");
  }

  try {
    const res = await state.saveBill(b, silent);

    if (!res.success) {
      if (res.reason === "NO_ITEMS") {
        toast("Add at least one item first");
      } else if (res.reason === "SERVER_ERROR") {
        toast(`Could not save: ${res.message || "Database error"}`);
      } else {
        toast("Could not save bill — check database connection");
      }
      return false;
    }

    if (!silent) {
      toast("Bill saved to MongoDB Atlas ✓");
    }
    return true;
  } catch (err) {
    toast(`Save error: ${err.message || "Network error"}`);
    return false;
  } finally {
    isSavingBill = false;
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.classList.remove("loading");
    }
  }
}

// Dashboard rendering
const MODE_COL = { Cash: "#12a06b", UPI: "#7b4dff", Card: "#12b5e5", Online: "#ff4d2e" };

function renderDash() {
  const el = $("dash");
  if (!el) return;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dRange = state.dRange;
  const days = Array.from({ length: dRange }, (_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (dRange - 1 - i));
    return { d, k: d.toDateString(), v: 0 };
  });

  const idx = Object.fromEntries(days.map((x, i) => [x.k, i]));
  const items = {};
  const modes = {};

  state.bills.forEach(b => {
    const k = new Date(b.ts).toDateString();
    if (k in idx) {
      days[idx[k]].v += b.total;
    }
    (b.items || []).forEach(i => {
      const n = (i.name || "").trim();
      if (n) items[n] = (items[n] || 0) + (i.amount || i.qty * i.rate || 0);
    });
    (Array.isArray(b.payments) ? b.payments : legacyPays(b)).forEach(p => {
      modes[p.mode] = (modes[p.mode] || 0) + p.amt;
    });
  });

  const tot = days.reduce((s, x) => s + x.v, 0);
  const W = 600;
  const H = 170;
  const bw = W / dRange;
  const max = Math.max(...days.map(x => x.v), 1);

  const bars = days
    .map((x, i) => {
      const h = (x.v / max) * (H - 44);
      const lbl =
        dRange === 7
          ? x.d.toLocaleDateString("en-GB", { weekday: "short" })
          : i % 5 === 0
            ? x.d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" })
            : "";
      return `<rect class="bar" x="${i * bw + bw * 0.15}" y="${H - 24 - h}" width="${bw * 0.7}" height="${Math.max(
        h,
        x.v ? 3 : 0
      )}" rx="4" fill="${x.k === today.toDateString() ? "#ff4d2e" : "#12b5e5"}" style="animation-delay:${
        i * 40
      }ms"/>${
        dRange === 7 && x.v
          ? `<text x="${i * bw + bw / 2}" y="${H - 29 - h}" text-anchor="middle" font-size="11" fill="currentColor" font-weight="700">${rupee0(x.v)}</text>`
          : ""
      }<text x="${i * bw + bw / 2}" y="${H - 7}" text-anchor="middle" font-size="11" fill="currentColor" opacity=".6">${lbl}</text>`;
    })
    .join("");

  const top = Object.entries(items).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const tm = top.length ? top[0][1] : 1;
  const topH = top.length
    ? top
        .map(
          ([n, v], i) =>
            `<div class="hb"><span title="${esc(n)}">${esc(n)}</span><em style="width:${Math.max(
              6,
              (v / tm) * 100
            )}%;animation-delay:${i * 80}ms"></em><b>${rupee0(v)}</b></div>`
        )
        .join("")
    : `<div class="dmuted">No data yet</div>`;

  const mt = Object.values(modes).reduce((s, v) => s + v, 0);
  const C = 2 * Math.PI * 38;
  let acc = 0;
  const donut = mt
    ? `<div class="dn-wrap"><svg viewBox="0 0 100 100"><g transform="rotate(-90 50 50)">${Object.entries(modes)
        .map(([m, v]) => {
          const L = (v / mt) * C;
          const s = `<circle cx="50" cy="50" r="38" fill="none" stroke="${MODE_COL[m] || "#999"}" stroke-width="16" stroke-dasharray="${L} ${C - L}" stroke-dashoffset="${-acc}"/>`;
          acc += L;
          return s;
        })
        .join(
          ""
        )}</g></svg><div class="lgd">${Object.entries(modes)
        .map(
          ([m, v]) =>
            `<div><i style="background:${MODE_COL[m] || "#999"}"></i>${esc(m)} ${Math.round((v / mt) * 100)}%</div>`
        )
        .join("")}</div></div>`
    : `<div class="dmuted">No payments yet</div>`;

  el.innerHTML = `<div class="dhead"><span>📊 Sales <small>শেষ ${dRange} দিন: ${rupee0(tot)}</small></span><span class="dseg"><button data-r="7" class="${
    dRange === 7 ? "on" : ""
  }">7 days</button> <button data-r="30" class="${dRange === 30 ? "on" : ""}">30 days</button></span></div>
    <div class="dgrid bento"><div class="dcard c-sales"><h4>DAILY SALES</h4><svg viewBox="0 0 ${W} ${H}">${bars}</svg></div><div class="dcard c-top"><h4>TOP ITEMS</h4>${topH}</div><div class="dcard c-pay"><h4>PAYMENT MODE</h4>${donut}</div>${extraCards(
    state.bills,
    state.products
  )}</div>`;
}

// Render Collection
function renderCollect() {
  const el = $("collect");
  if (!el) return;
  const now = new Date();
  const T = {};
  const M = {};
  state.bills.forEach(b =>
    (Array.isArray(b.payments) ? b.payments : legacyPays(b)).forEach(p => {
      const d = new Date(p.ts);
      const m = PAY_MODES.includes(p.mode) ? p.mode : "Cash";
      if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) {
        M[m] = (M[m] || 0) + p.amt;
        if (d.getDate() === now.getDate()) T[m] = (T[m] || 0) + p.amt;
      }
    })
  );

  const COL = { Cash: "#12a06b", Digital: "#7b4dff", UPI: "#7b4dff", Card: "#12b5e5", Online: "#ff4d2e" };
  const rowsOf = o =>
    state.cMode === "comb"
      ? [["Cash", o.Cash || 0], ["Digital", (o.UPI || 0) + (o.Card || 0) + (o.Online || 0), "UPI + Card + Online"]]
      : PAY_MODES.map(m => [m, o[m] || 0]);

  const card = (title, o) => {
    const rows = rowsOf(o);
    const tot = rows.reduce((s, r) => s + r[1], 0) || 1;
    const all = Object.values(o).reduce((s, v) => s + v, 0);
    return `<div class="ccard"><h4>${title}</h4><div class="cbig">${rupee0(all)}</div>${rows
      .map(
        ([n, v, sub]) =>
          `<div class="crow"><i style="background:${COL[n]}"></i><span>${n}${
            sub ? `<small>${sub}</small>` : ""
          }</span><em style="width:${Math.max(v ? 4 : 0, (v / tot) * 100)}%;background:${COL[n]}"></em><b>${rupee0(
            v
          )}</b></div>`
      )
      .join("")}</div>`;
  };

  el.innerHTML = `<div class="dhead"><span>💰 Collection <small>(টাকা কোন মাধ্যমে এসেছে)</small></span><span class="dseg"><button data-c="comb" class="${
    state.cMode === "comb" ? "on" : ""
  }">Combined</button> <button data-c="sep" class="${state.cMode === "sep" ? "on" : ""}">Separate</button></span></div>
    <div class="cgrid">${card("TODAY'S COLLECTION", T)}${card("THIS MONTH'S COLLECTION", M)}</div>`;
}

// Render View Tab
function renderView() {
  renderCollect();
  renderDash();

  const q = norm($("q").value).trim().toLowerCase();
  const by = $("qBy").value;
  const docTypeFilter = $("qDocType")?.value || "all";
  const lifecycleFilter = $("qLifecycle")?.value || "all";
  const fromDate = $("qFrom")?.value || "";
  const toDate = $("qTo")?.value || "";

  // Combine Regular Bills & GST Invoices for unified Saved Documents view
  const regularDocs = state.bills.map(b => ({
    kind: "regular",
    docNo: b.billNo,
    date: b.date,
    time: b.time,
    isoDate: b.ts ? new Date(b.ts).toISOString().slice(0, 10) : "",
    customerName: b.customer?.name || "Walk-in Customer",
    phone: b.customer?.phone || "",
    carNo: b.customer?.carNo || "",
    total: Number(b.total) || 0,
    due: billDue(b),
    paid: billPaid(b),
    lifecycleStatus: "Finalized",
    raw: b
  }));

  const gstDocs = (state.gstInvoices || []).map(g => ({
    kind: "gst",
    docNo: g.invoiceNo,
    date: g.invoiceDate,
    time: g.documentType || "Tax Invoice",
    isoDate: g.invoiceDate || (g.createdAt ? g.createdAt.slice(0, 10) : ""),
    customerName: g.buyerSnapshot?.name || "Walk-in Customer",
    phone: g.buyerSnapshot?.phone || "",
    carNo: g.buyerSnapshot?.carNo || "",
    total: Number(g.grandTotal) || 0,
    due: Number(g.dueAmount) || 0,
    paid: Number(g.paidAmount) || 0,
    lifecycleStatus: g.lifecycleStatus || "Draft",
    raw: g
  }));

  const allDocs = [...regularDocs, ...gstDocs];
  const match = d => {
    if (docTypeFilter !== "all" && d.kind !== docTypeFilter) return false;
    if (lifecycleFilter !== "all" && d.lifecycleStatus !== lifecycleFilter) return false;
    if (fromDate && d.isoDate && d.isoDate < fromDate) return false;
    if (toDate && d.isoDate && d.isoDate > toDate) return false;
    if (state.filter === "due" && d.due <= 0.004) return false;
    if (state.filter === "paid" && d.due > 0.004) return false;
    if (!q) return true;
    if (by === "no") return (d.docNo || "").toLowerCase().includes(q);
    if (by === "name") return (d.customerName || "").toLowerCase().includes(q);
    const digits = q.replace(/\D/g, "");
    return digits !== "" && String(d.phone || "").replace(/\D/g, "").includes(digits);
  };

  const list = allDocs.filter(match);

  const now = new Date();
  let tS = 0;
  let tN = 0;
  let mS = 0;
  let mN = 0;
  let aS = 0;

  state.bills.forEach(b => {
    const d = new Date(b.ts);
    aS += b.total;
    if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) {
      mS += b.total;
      mN++;
      if (d.getDate() === now.getDate()) {
        tS += b.total;
        tN++;
      }
    }
  });

  $("stToday").textContent = rupee0(tS);
  $("stTodayN").textContent = tN + (tN === 1 ? " bill" : " bills");
  $("stMonth").textContent = rupee0(mS);
  $("stMonthN").textContent = mN + (mN === 1 ? " bill" : " bills");

  let dS = 0;
  let dN = 0;
  state.bills.forEach(b => {
    const d = billDue(b);
    if (d > 0.004) {
      dS += d;
      dN++;
    }
  });

  $("stDue").textContent = rupee0(dS);
  $("stDueN").textContent = dN + (dN === 1 ? " bill pending" : " bills pending");
  $("fAll").textContent = state.bills.length;
  $("fDue").textContent = dN;
  $("fPaid").textContent = state.bills.length - dN;
  $("stAll").textContent = rupee0(aS);
  $("stAllN").textContent = state.bills.length + (state.bills.length === 1 ? " bill" : " bills");

  statExtras(state.bills);

  $("billList").innerHTML = list
    .map((doc, i) => {
      if (doc.kind === "gst") {
        const g = doc.raw;
        const due = doc.due;
        const isDue = due > 0.004;
        const badge = `<span class="gst-def-badge">GST • ${esc(doc.lifecycleStatus)}</span>`;
        const status =
          doc.lifecycleStatus === "Cancelled"
            ? `<span class="chip due">CANCELLED</span>`
            : isDue
              ? `<span class="chip due">DUE ${rupee(due)}</span><br><small style="color:var(--muted)">Paid ${rupee(doc.paid)} of ${rupee(doc.total)}</small>`
              : `<span class="chip ok">PAID ✓</span><br><small style="color:var(--muted)">GST ${rupee(g.totalGst)}</small>`;

        return `
        <tr class="${isDue ? "due" : "paid"}" style="animation-delay:${Math.min(i, 12) * 30}ms">
          <td class="no">${esc(doc.docNo)}<br>${badge}</td>
          <td>${esc(doc.date)}<br><small style="color:var(--muted)">${esc(doc.time)}</small></td>
          <td>${esc(doc.customerName)}${
            doc.carNo ? `<br><span class="plate-chip"><i>IND</i><b>${esc(doc.carNo)}</b></span>` : ""
          }<br><small style="color:var(--muted)">${g.items?.length || 0} item${g.items?.length === 1 ? "" : "s"}${
            doc.phone ? " • " + esc(doc.phone) : ""
          }</small></td>
          <td>${status}</td>
          <td class="r">${rupee(doc.total)}<br><small style="color:var(--muted)">Tax ${rupee(g.totalGst)}</small></td>
          <td style="white-space:nowrap;text-align:right">
            <button class="btn small ${isDue ? "green" : ""}" data-open-gst="${esc(g.id)}">${
              doc.lifecycleStatus === "Draft" ? "Edit Draft" : isDue ? "Open &amp; Pay" : "View GST"
            }</button>
            <button class="btn small amber" data-print-gst="${esc(g.id)}" title="Reprint GST Invoice">🖨 Print</button>
          </td>
        </tr>`;
      }

      const b = doc.raw;
      const due = doc.due;
      const paid = doc.paid;
      const isDue = due > 0.004;
      const digits = String(b.customer?.phone || "").replace(/\D/g, "");
      const wa = digits.length >= 10 ? "91" + digits.slice(-10) : "";
      const who = b.customer?.name === "Walk-in Customer" ? "Hello" : "Hello " + (b.customer?.name || "");
      const msg = `${who}, a gentle reminder from ${state.shop.name}: your due amount for bill ${b.billNo} is ${rupee(
        due
      )}. Please pay at your convenience. Thank you! ${state.shop.phone || ""}`;
      const status = isDue
        ? `${dueChip(b, due)}<br><small style="color:var(--muted)">Paid ${rupee(paid)} of ${rupee(b.total)}</small>`
        : `<span class="chip ok">PAID ✓</span><br><small style="color:var(--muted)">${esc(b.mode)}</small>`;

      return `
      <tr class="${isDue ? "due" : "paid"}" style="animation-delay:${Math.min(i, 12) * 30}ms">
        <td class="no">${esc(b.billNo)}</td>
        <td>${esc(b.date)}<br><small style="color:var(--muted)">${esc(b.time)}</small></td>
        <td>${esc(b.customer?.name || "")}${
          b.customer?.carNo ? `<br><span class="plate-chip"><i>IND</i><b>${esc(b.customer.carNo)}</b></span>` : ""
        }<br><small style="color:var(--muted)">${b.items?.length || 0} item${
          b.items?.length === 1 ? "" : "s"
        }${b.customer?.phone ? " • " + esc(b.customer.phone) : ""}</small></td>
        <td>${status}</td>
        <td class="r">${rupee(b.total)}${profitLine(b)}</td>
        <td style="white-space:nowrap;text-align:right">
          <button class="btn small ${isDue ? "green" : ""}" data-open="${esc(b.billNo)}">${
            isDue ? "Open &amp; Pay" : "Open"
          }</button>
          <button class="btn small amber" data-print="${esc(b.billNo)}" title="Print this bill">🖨 Print</button>
          ${
            isDue && wa
              ? `<a class="btn small wa" target="_blank" rel="noopener" href="https://wa.me/${wa}?text=${encodeURIComponent(
                  msg
                )}">Remind</a>`
              : ""
          }
          <button class="btn small danger" data-del="${esc(b.billNo)}">Delete</button>
        </td>
      </tr>`;
    })
    .join("");

  $("emptyMsg").hidden = list.length > 0;
  $("emptyMsg").textContent = state.bills.length
    ? state.filter === "due" && !q
      ? "No pending dues 🎉"
      : "No bill matches your search."
    : "No bills yet. Save your first bill and it will show up here.";
}

// Customer ledger lookup
let lgCust = null;
function lookup() {
  const box = $("ledger");
  const d = $("cPhone").value.replace(/\D/g, "").slice(-10);
  if (state.editing || d.length < 6) {
    box.hidden = true;
    return;
  }
  const m = state.bills.filter(b => String(b.customer?.phone || "").replace(/\D/g, "").includes(d));
  if (!m.length) {
    box.hidden = true;
    return;
  }
  lgCust = m[0].customer;
  const sum = m.reduce((s, b) => s + b.total, 0);
  const due = m.reduce((s, b) => s + billDue(b), 0);
  box.innerHTML = `<span style="font-size:22px">👤</span><div class="lg-t"><b>${esc(
    lgCust.name
  )}</b> — আগে <b>${m.length}</b> বার কিনেছেন • মোট <b>${rupee0(sum)}</b>${
    due > 0.004 ? ` • <span class="dn">বাকি ${rupee0(due)}</span>` : " • কোনো বাকি নেই ✓"
  }</div><button class="btn small" id="lgUse" type="button">Use details</button>`;
  box.hidden = false;
}

// Voice Recognition
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;

function voiceFill(text) {
  const v = parseVoice(text, state.rates);
  if (!v.name && !v.r) {
    toast("বুঝতে পারিনি: " + text);
    return;
  }
  let tr = document.querySelector("#rows tr.empty") || addRow(false);
  tr.querySelector(".name").value = v.name;
  tr.querySelector(".qty").value = v.q || 1;
  tr.querySelector(".rate").value = v.r || "";
  state.setDirty(true);
  calc();
  toast(`✓ ${v.name} × ${v.q || 1}${v.r ? " @ ₹" + v.r : ""}`);
}

let selectedProdIds = new Set();

function populateProductGstDropdowns() {
  const rates = state.gstRates || [];
  const activeRates = rates.filter(r => r.isActive);
  const rateOpts = activeRates
    .map(r => `<option value="${esc(r.id)}" data-rate="${r.totalRate}" data-cat="${esc(r.taxCategory)}">${esc(r.name)} (${r.totalRate}% • ${esc(r.taxCategory)})</option>`)
    .join("");

  if ($("pGstRateId")) {
    $("pGstRateId").innerHTML = `<option value="">— Not configured —</option>${rateOpts}`;
  }
  if ($("pBulkRateId")) {
    $("pBulkRateId").innerHTML = `<option value="">Select GST rate…</option>${rateOpts}`;
  }
  if ($("pFilterRate")) {
    const distinctRates = [...new Set(rates.map(r => r.totalRate))].sort((a, b) => a - b);
    $("pFilterRate").innerHTML =
      `<option value="">All GST rates</option>` +
      distinctRates.map(r => `<option value="${r}">${r}% GST</option>`).join("");
  }
}

function updateProductGstPreview() {
  const box = $("pGstPreview");
  const badge = $("pGstStatusBadge");
  if (!box || !badge) return;

  const taxCat = $("pTaxCat")?.value || "";
  const priceType = $("pGstPriceType")?.value || "";
  const rateSel = $("pGstRateId");
  const opt = rateSel?.selectedOptions?.[0];
  const rateVal = opt?.dataset?.rate !== undefined ? Number(opt.dataset.rate) : 0;

  const isConfigured = Boolean((rateSel?.value || taxCat) && taxCat && priceType);
  badge.textContent = isConfigured ? `Configured (${rateVal}% ${priceType})` : "Needs GST Setup";
  badge.className = `gst-status-pill ${isConfigured ? "on" : "off"}`;

  const ovr = optNum($("pGstPriceOverride")?.value);
  const baseInputPrice = ovr !== null ? ovr : num($("pPrice")?.value);

  if (!isConfigured || baseInputPrice <= 0) {
    box.hidden = true;
    return;
  }

  let base = baseInputPrice;
  let tax = 0;
  let total = baseInputPrice;

  if (taxCat === "Taxable" && rateVal > 0) {
    if (priceType === "inclusive") {
      base = Math.round((baseInputPrice / (1 + rateVal / 100)) * 100) / 100;
      tax = Math.round((baseInputPrice - base) * 100) / 100;
      total = baseInputPrice;
    } else {
      base = baseInputPrice;
      tax = Math.round(((base * rateVal) / 100) * 100) / 100;
      total = Math.round((base + tax) * 100) / 100;
    }
  }
  const halfTax = Math.round((tax / 2) * 100) / 100;

  box.hidden = false;
  box.innerHTML = `GST Preview (${priceType === "inclusive" ? "Inclusive" : "Exclusive"}): <b>Base ${rupee(base)}</b> + <b>Tax ${rupee(tax)}</b> (CGST ${rupee(halfTax)} + SGST ${rupee(halfTax)} / IGST ${rupee(tax)}) = <b>Invoice Total ${rupee(total)}</b>`;
}

function updateBulkBar() {
  const bar = $("pBulkBar");
  if (!bar) return;
  const count = selectedProdIds.size;
  bar.hidden = count === 0;
  if ($("pBulkCount")) $("pBulkCount").textContent = `${count} product${count === 1 ? "" : "s"} selected`;
  if (count === 0 && $("pBulkPreviewBox")) $("pBulkPreviewBox").hidden = true;
}

// Product Form Fill
function pForm(p) {
  populateProductGstDropdowns();
  $("pName").value = p ? p.name : "";
  $("pPrice").value = p ? p.price : "";
  $("pCost").value = p && (p.purchasePrice ?? p.cost) ? (p.purchasePrice ?? p.cost) : "";
  $("pStock").value = p && p.stock != null ? p.stock : "";
  $("pMin").value = p && p.min != null ? p.min : "";
  if ($("pSku")) $("pSku").value = p?.sku || "";
  if ($("pUnit")) $("pUnit").value = p?.unit || "PCS";
  if ($("pHsn")) $("pHsn").value = p?.hsnCode || "";
  if ($("pGstRateId")) $("pGstRateId").value = p?.gstRateId || "";
  if ($("pTaxCat")) $("pTaxCat").value = p?.taxCategory || "";
  if ($("pGstPriceType")) $("pGstPriceType").value = p?.gstPriceType || "";
  if ($("pGstPriceOverride")) $("pGstPriceOverride").value = p?.gstSellingPriceOverride != null ? p.gstSellingPriceOverride : "";

  editProdId = p ? p.id : null;
  $("pAdd").textContent = p ? "Update product" : "Add product";
  updateProductGstPreview();
}

// Subtab switcher
function showSub(v) {
  state.setSubTab(v);
}

// ==========================================
// Event Bus Subscriptions (Pub/Sub pattern)
// ==========================================

state.on("rates:updated", ({ rates, itemNames }) => {
  $("prods").innerHTML = itemNames.map(n => `<option value="${esc(n)}">`).join("");
});

state.on("shop:updated", shop => {
  applyShop(shop);
});

state.on("dirty:changed", () => {
  updateStatus();
});

state.on("tab:changed", tab => {
  document.querySelectorAll(".tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === tab));
  $("tab-bill").hidden = tab !== "bill";
  if ($("tab-gst")) $("tab-gst").hidden = tab !== "gst";
  if ($("tab-calc")) $("tab-calc").hidden = tab !== "calc";
  if ($("tab-parties")) $("tab-parties").hidden = tab !== "parties";
  if ($("tab-reports")) $("tab-reports").hidden = tab !== "reports";
  $("tab-view").hidden = tab !== "view";
  $("saveBtn").hidden = $("printBtn").hidden = $("size").hidden = $("shareBtn").hidden = mini.hidden = tab !== "bill";
  moveInd();

  const routeMap = { bill: "#/regular", gst: "#/gst", calc: "#/gst-calculator", parties: "#/parties", reports: "#/reports", view: "#/saved" };
  if (routeMap[tab] && window.location.hash !== routeMap[tab]) {
    history.replaceState(null, "", routeMap[tab]);
  }

  if (tab === "reports") {
    refreshReportsDashboard();
  }

  if (tab === "parties") {
    renderCustomersTable();
    renderSuppliersTable();
    renderPurchasesTable();
  }

  if (tab === "gst") {
    renderGstWorkspaceSummary();
  }

  if (tab === "view") {
    state.refreshBills().catch(() => {});
    if (!reduced) {
      const p = document.querySelector(".panel");
      p.classList.add("loading");
      setTimeout(() => p.classList.remove("loading"), 380);
      countUp();
    }
    renderView();
  }
});

state.on("subtab:changed", sub => {
  $("subDash").hidden = sub !== "dash";
  $("subList").hidden = sub !== "list";
  document.querySelectorAll("#vtabs button").forEach(b => b.classList.toggle("on", b.dataset.v === sub));
});

state.on("filter:changed", filter => {
  document.querySelectorAll(".filters button").forEach(x => x.classList.toggle("on", x.dataset.f === filter));
  renderView();
});

state.on("sound:changed", on => {
  $("soundBtn").textContent = on ? "🔊" : "🔇";
  if (on) ding(true);
});

state.on("theme:changed", on => {
  document.documentElement.classList.toggle("dark", on);
  $("themeBtn").textContent = on ? "☀️" : "🌙";
});

state.on("dash:range_changed", () => {
  renderDash();
});

state.on("collect:mode_changed", () => {
  renderCollect();
});

state.on("bill:new", () => {
  buildRows(ROWS);
  ["cName", "cPhone", "cAddr", "cCar", "discount", "offer", "tax", "paid", "promise"].forEach(id => ($(id).value = ""));
  $("mode").value = "Cash";
  $("discUnit").value = "₹";
  $("taxUnit").value = "₹";
  $("billNo").textContent = nextBillNo(state.shop.code, state.counter);
  $("rcv").value = "";

  setSplit(false, false);
  rcvReset();
  splitA.reset();

  lastTot = -1;
  tick();
  calc();
  updateStatus();
});

state.on("bill:loaded", b => {
  const n = Math.max(ROWS, b.items.length);
  buildRows(n);
  [...$("rows").children].forEach((tr, i) => {
    const it = b.items[i];
    if (!it) return;
    tr.querySelector(".name").value = it.name;
    tr.querySelector(".qty").value = it.qty || "";
    tr.querySelector(".rate").value = it.rate || "";
  });

  $("cName").value = b.customer?.name === "Walk-in Customer" ? "" : b.customer?.name || "";
  $("cPhone").value = b.customer?.phone || "";
  $("cAddr").value = b.customer?.address || "";
  $("cCar").value = b.customer?.carNo || "";
  $("discount").value = b.discountRaw?.v || "";
  $("discUnit").value = b.discountRaw?.u || "₹";
  $("offer").value = b.offer || "";
  $("tax").value = b.taxRaw?.v || "";
  $("taxUnit").value = b.taxRaw?.u || "₹";
  $("mode").value = b.mode || "Cash";
  $("rcvMode").value = b.mode || "Cash";
  $("rcv").value = "";
  $("promise").value = b.promise || "";
  $("paid").value = String(sumPays(state.pays));
  $("billNo").textContent = b.billNo;
  $("billDate").textContent = b.date;
  $("billTime").textContent = b.time;

  setSplit(false, false);
  rcvReset();
  splitA.reset();

  lastTot = -1;
  calc();
  updateStatus();
});

state.on("bill:saved", ({ bill, isCleared, lowAlerts, silent }) => {
  $("paid").value = String(bill.paid);
  tick();
  calc();
  updateStatus();
  $("cnt").textContent = state.bills.length;
  if ($("vCnt")) $("vCnt").textContent = state.bills.length;

  const st = $("stamp");
  const isDue = bill.due > 0.004;
  st.textContent = isDue ? "DUE" : "PAID";
  st.classList.toggle("due", isDue);
  st.classList.remove("go");
  void st.offsetWidth;
  st.classList.add("go");

  if (!silent) {
    toast(isDue ? `Saved ${bill.billNo} • Due ${rupee(bill.due)}` : `Saved ${bill.billNo} ✓ Fully paid`);
  }

  if (isCleared) {
    celebrate(state.soundOn);
  }

  if (lowAlerts && lowAlerts.length) {
    setTimeout(() => toast("⚠ Low stock: " + lowAlerts.join(", ")), 1400);
  }

  renderQuick(state.products, state.bills);
  renderProducts(state.products);
});

state.on("bill:deleted", () => {
  $("cnt").textContent = state.bills.length;
  if ($("vCnt")) $("vCnt").textContent = state.bills.length;
  renderQuick(state.products, state.bills);
  renderProducts(state.products);
  renderView();
  toast("Bill deleted");
});

state.on("products:updated", products => {
  renderProducts(products);
  renderQuick(products, state.bills);
});

state.on("backup:restored", () => {
  $("cnt").textContent = state.bills.length;
  if ($("vCnt")) $("vCnt").textContent = state.bills.length;
  if (!state.editing) $("billNo").textContent = nextBillNo(state.shop.code, state.counter);
  renderQuick(state.products, state.bills);
  renderProducts(state.products);
  renderView();
});

state.on("bills:refreshed", () => {
  $("cnt").textContent = state.bills.length;
  if ($("vCnt")) $("vCnt").textContent = state.bills.length;
  renderQuick(state.products, state.bills);
  renderView();
});

// ==========================================
// DOM Event Listeners
// ==========================================

// Paper form edits
function onPaperEdit(e) {
  const el = e.target;
  if (el.classList && el.classList.contains("n") && /[০-৯]/.test(el.value)) {
    el.value = norm(el.value);
  }
  if (el.id === "cCar") {
    const p = el.selectionStart;
    el.value = el.value.toUpperCase();
    el.setSelectionRange(p, p);
  }
  if (e.isTrusted && el.id !== "rcv" && el.id !== "rcvMode") {
    state.setDirty(true);
  }
  calc();
}
["input", "change", "keyup"].forEach(ev => $("paper").addEventListener(ev, onPaperEdit));

// Table Rows Event Listeners
$("addRow").onclick = () => addRow();

$("rows").addEventListener("click", e => {
  const b = e.target.closest(".x");
  if (!b) return;
  const tr = b.closest("tr");
  if ($("rows").children.length <= 1) {
    tr.querySelectorAll("input").forEach(i => (i.value = ""));
  } else {
    tr.classList.add("gone");
    setTimeout(() => {
      tr.remove();
      calc();
    }, reduced ? 0 : 180);
  }
  state.setDirty(true);
  calc();
});

$("rows").addEventListener("keydown", e => {
  if (e.key !== "Enter" || e.target.tagName !== "INPUT") return;
  e.preventDefault();
  const all = [...$("rows").querySelectorAll("input")];
  const i = all.indexOf(e.target);
  if (all[i + 1]) all[i + 1].focus();
  else addRow();
});

$("rows").addEventListener("change", e => {
  if (!e.target.classList.contains("name")) return;
  const key = e.target.value.trim().toLowerCase();
  if (key in state.rates) {
    const tr = e.target.closest("tr");
    if (!tr.querySelector(".rate").value) tr.querySelector(".rate").value = state.rates[key];
    if (!tr.querySelector(".qty").value) tr.querySelector(".qty").value = 1;
    calc();
  }
});

// Drag and drop reordering
$("rows").addEventListener("pointerdown", e => {
  const h = e.target.closest(".dg");
  if (!h) return;
  e.preventDefault();
  drag = h.closest("tr");
  drag.classList.add("lift");
  h.setPointerCapture(e.pointerId);
});

$("rows").addEventListener("pointermove", e => {
  if (!drag) return;
  const el = document.elementFromPoint(e.clientX, e.clientY);
  const over = el && el.closest("#rows tr");
  if (over && over !== drag) {
    const r = over.getBoundingClientRect();
    $("rows").insertBefore(drag, e.clientY > r.top + r.height / 2 ? over.nextSibling : over);
  }
});

const endDrag = () => {
  if (!drag) return;
  drag.classList.remove("lift");
  drag = null;
  state.setDirty(true);
  calc();
};
$("rows").addEventListener("pointerup", endDrag);
$("rows").addEventListener("pointercancel", endDrag);

// Customer phone ledger lookup
$("cPhone").addEventListener("input", lookup);
$("ledger").addEventListener("click", e => {
  if (!e.target.closest("#lgUse") || !lgCust) return;
  if (lgCust.name !== "Walk-in Customer") $("cName").value = lgCust.name;
  $("cAddr").value = lgCust.address || "";
  $("cCar").value = lgCust.carNo || "";
  state.setDirty(true);
  $("ledger").hidden = true;
  toast("কাস্টমারের তথ্য বসানো হয়েছে");
});

// ==========================================
// Smart Auto-collapsible Navbar Controller
// ==========================================
function initNavbarScroll() {
  const header = document.querySelector("header.app");
  const sensor = $("navSensor");
  if (!header) return;

  let lastScrollY = Math.max(0, window.scrollY);
  let isTicking = false;
  let isNavHidden = false;
  let isMouseOverHeader = false;

  const SCROLL_DELTA_THRESHOLD = 8;
  const TOP_THRESHOLD = 15;

  function updateNavbar() {
    const currentScrollY = Math.max(0, window.scrollY);
    const scrollDelta = currentScrollY - lastScrollY;
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

    // Safeguards: active tour, open modal dialog, active focus inside header, or mouse hovering over header
    const isTourActive = typeof tour !== "undefined" && tour && !tour.hidden;
    const isDialogOpen = document.querySelector("dialog[open]") !== null;
    const isFocusWithin = header.contains(document.activeElement);

    // 1. Always reveal at the top of the page
    if (currentScrollY <= TOP_THRESHOLD) {
      if (isNavHidden) {
        header.classList.remove("nav-hidden");
        isNavHidden = false;
      }
    }
    // 2. Safeguards prevent hiding while interacting
    else if (isTourActive || isDialogOpen || isFocusWithin || isMouseOverHeader) {
      if (isNavHidden) {
        header.classList.remove("nav-hidden");
        isNavHidden = false;
      }
    }
    // 3. Scroll down -> smoothly hide (only after scrolling past header height and delta threshold)
    else if (scrollDelta > SCROLL_DELTA_THRESHOLD && currentScrollY > (header.offsetHeight || 60)) {
      // Avoid hiding on bottom overscroll / rubber-banding
      if (currentScrollY < maxScroll - 12) {
        if (!isNavHidden) {
          header.classList.add("nav-hidden");
          isNavHidden = true;
        }
      }
    }
    // 4. Scroll up -> smoothly reveal
    else if (scrollDelta < -SCROLL_DELTA_THRESHOLD) {
      if (isNavHidden) {
        header.classList.remove("nav-hidden");
        isNavHidden = false;
      }
    }

    lastScrollY = currentScrollY;
    isTicking = false;
  }

  function onScroll() {
    if (!isTicking) {
      requestAnimationFrame(updateNavbar);
      isTicking = true;
    }
  }

  function revealNavbar() {
    if (isNavHidden) {
      header.classList.remove("nav-hidden");
      isNavHidden = false;
    }
    lastScrollY = Math.max(0, window.scrollY);
  }

  // Passive scroll listener for smooth 60fps performance
  window.addEventListener("scroll", onScroll, { passive: true });

  // Hover detection on header to keep it revealed while user interacts
  header.addEventListener("mouseenter", () => {
    isMouseOverHeader = true;
    revealNavbar();
  });

  header.addEventListener("mouseleave", () => {
    isMouseOverHeader = false;
  });

  // Reveal when cursor is moved near top viewport area (<= 28px)
  window.addEventListener("mousemove", e => {
    if (e.clientY <= 28) {
      revealNavbar();
    }
  }, { passive: true });

  // Reveal on top sensor hover or touch
  if (sensor) {
    sensor.addEventListener("mouseenter", revealNavbar);
    sensor.addEventListener("touchstart", revealNavbar, { passive: true });
  }

  // Touch screen top interaction
  window.addEventListener("touchmove", e => {
    if (e.touches && e.touches[0] && e.touches[0].clientY <= 36) {
      revealNavbar();
    }
  }, { passive: true });

  // Reset/reveal on navigation state changes
  state.on("tab:changed", revealNavbar);
  state.on("bill:new", revealNavbar);
  state.on("bill:loaded", revealNavbar);
}

// Header and Action buttons
$("saveBtn").onclick = () => save();

$("newBtn").onclick = async () => {
  if (state.dirty && !confirm("This bill has unsaved changes. Start a new bill anyway?")) return;
  await state.newBill();
  setTab("bill");
  toast("New bill ready");
};

$("printBtn").onclick = async () => {
  if (await save(true)) {
    $("total").textContent = rupee(totalNow);
    setTimeout(() => window.print(), 60);
  }
};

window.addEventListener("beforeprint", () => {
  $("total").textContent = rupee(totalNow);
});

$("size").onchange = e => {
  const v = e.target.value;
  $("pageSize").textContent = v === "80mm" ? "@page{size:80mm auto;margin:2mm}" : `@page{size:${v};margin:8mm}`;
  $("paper").style.maxWidth = v === "80mm" ? "340px" : "860px";
  $("paper").classList.toggle("narrow", v === "80mm");
};

// Tabs navigation
document.querySelectorAll(".tabs button").forEach(b => (b.onclick = () => setTab(b.dataset.tab)));
window.addEventListener("resize", moveInd);
if (document.fonts) document.fonts.ready.then(moveInd);

// Saved bills actions
$("billList").addEventListener("click", async e => {
  const o = e.target.closest("[data-open]");
  const og = e.target.closest("[data-open-gst]");
  const pg = e.target.closest("[data-print-gst]");
  const d = e.target.closest("[data-del]");
  const pr = e.target.closest("[data-print]");

  if (og) {
    const g = (state.gstInvoices || []).find(x => x.id === og.dataset.openGst);
    if (g) {
      loadGstInvoice(g);
      setTab("gst");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  if (pg) {
    const g = (state.gstInvoices || []).find(x => x.id === pg.dataset.printGst);
    if (g) {
      loadGstInvoice(g);
      setTab("gst");
      window.scrollTo(0, 0);
      setTimeout(() => {
        addEventListener(
          "afterprint",
          () => {
            setTab("view");
            showSub("list");
          },
          { once: true }
        );
        window.print();
      }, 250);
    }
  }

  if (o) {
    const b = state.bills.find(x => x.billNo === o.dataset.open);
    if (b) {
      state.loadBill(b);
      setTab("bill");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  if (pr) {
    const b = state.bills.find(x => x.billNo === pr.dataset.print);
    if (b) {
      state.loadBill(b);
      setTab("bill");
      window.scrollTo(0, 0);
      setTimeout(() => {
        addEventListener(
          "afterprint",
          () => {
            setTab("view");
            showSub("list");
          },
          { once: true }
        );
        window.print();
      }, 550);
    }
  }

  if (d && confirm("Delete bill " + d.dataset.del + "? This cannot be undone.")) {
    await state.deleteBill(d.dataset.del);
  }
});

// Search & filters
$("q").addEventListener("input", renderView);
["qDocType", "qLifecycle", "qFrom", "qTo"].forEach(id => $(id)?.addEventListener("change", renderView));
$("qBy").addEventListener("change", () => {
  $("q").placeholder = {
    no: "Search by bill no…",
    name: "Search by customer name…",
    phone: "Search by phone number…"
  }[$("qBy").value];
  renderView();
});

document.querySelectorAll(".filters button").forEach(btn => {
  btn.onclick = () => state.setFilter(btn.dataset.f);
});

$("vtabs").addEventListener("click", e => {
  const b = e.target.closest("[data-v]");
  if (b) showSub(b.dataset.v);
});

$("dash").addEventListener("click", e => {
  const b = e.target.closest("[data-r]");
  if (b) state.setDRange(+b.dataset.r);
});

$("collect").addEventListener("click", e => {
  const b = e.target.closest("[data-c]");
  if (b) state.setCMode(b.dataset.c);
});

// Pay due button
$("payBtn").onclick = async () => {
  const c = calc();
  if (state.rcvOn) {
    const parts = splitB.alloc(c.due);
    if (!parts.length) {
      toast("Enter the amount received");
      return;
    }
    const sum = sumPays(parts);
    const kind = sum >= c.due - 0.004 ? "Final payment" : "Part payment";
    state.pays = [...state.pays, ...parts.map(p => mkPay(p.amt, p.mode, kind))];
    $("paid").value = String(sumPays(state.pays));
    state.setDirty(true);
    rcvReset();
    if (await save(true)) {
      const after = calc();
      toast(after.due > 0.004 ? `${rupee(sum)} received • ${rupee(after.due)} still due` : `${rupee(sum)} received • Bill fully paid ✓`);
    }
  } else {
    const raw = $("rcv").value.trim();
    const amt = raw === "" ? c.due : Math.min(num(raw), c.due);
    if (!(amt > 0)) {
      toast("Enter the amount received");
      return;
    }
    state.pays = [...state.pays, mkPay(amt, $("rcvMode").value, amt >= c.due - 0.004 ? "Final payment" : "Part payment")];
    $("paid").value = String(sumPays(state.pays));
    $("rcv").value = "";
    state.setDirty(true);
    if (await save(true)) {
      const after = calc();
      toast(after.due > 0.004 ? `${rupee(amt)} received • ${rupee(after.due)} still due` : `${rupee(amt)} received • Bill fully paid ✓`);
    }
  }
};

// Split toggle
document.querySelectorAll("#ptype button").forEach(b => {
  b.addEventListener("click", () => {
    const k = b.dataset.k;
    state.advMode = k === "adv";
    $("paid").value = k === "due" ? "0" : "";
    setSplit(k === "split");
    state.setDirty(true);
    calc();
    if (state.advMode) $("paid").focus();
  });
});

$("rcvSplitBtn").onclick = () => {
  state.rcvOn = !state.rcvOn;
  $("rcvSplit").hidden = !state.rcvOn;
  $("rcv").readOnly = state.rcvOn;
  $("rcvMode").closest(".row").hidden = state.rcvOn;
  $("rcvSplitBtn").textContent = state.rcvOn ? "✕ Single payment" : "＋ Split into multiple ways";
  splitB.reset();
  $("rcv").value = state.rcvOn ? "0" : "";
  calc();
};

// Mini preview receipt
mini.onclick = () => openPreview(calc(), state.shop, state.editing, state.pays);
mini.onkeydown = e => {
  if (e.key === "Enter") openPreview(calc(), state.shop, state.editing, state.pays);
};
$("prevClose").onclick = () => pdlg.close();
pdlg.addEventListener("click", e => {
  if (e.target === pdlg) pdlg.close();
});

// Theme and Sound toggles
$("themeBtn").onclick = () => state.setDarkMode(!document.documentElement.classList.contains("dark"));
$("soundBtn").onclick = () => state.setSound(!state.soundOn);

let wasDark = false;
window.addEventListener("beforeprint", () => {
  wasDark = document.documentElement.classList.contains("dark");
  document.documentElement.classList.remove("dark");
  if (state.activeTab === "gst") {
    prepareGstPrint(getCurrentGstInvoiceForPrint());
  } else {
    preparePrintPages();
  }
});
window.addEventListener("afterprint", () => {
  cleanupGstPrint();
  cleanupPrintPages();
  if (wasDark) document.documentElement.classList.add("dark");
});

// Products modal & Quick Add
$("prodBtn").onclick = () => {
  selectedProdIds.clear();
  updateBulkBar();
  pForm(null);
  renderProducts(state.products, { selectedIds: selectedProdIds });
  prodDlg.showModal();
};
$("pClose").onclick = () => prodDlg.close();
$("pClear").onclick = () => pForm(null);

$("pGstRateId")?.addEventListener("change", () => {
  const opt = $("pGstRateId")?.selectedOptions?.[0];
  if (opt?.dataset?.cat && $("pTaxCat")) {
    $("pTaxCat").value = opt.dataset.cat;
  }
  if ($("pGstRateId").value && $("pGstPriceType") && !$("pGstPriceType").value) {
    $("pGstPriceType").value = state.gstSettings?.defaultPriceType || "exclusive";
  }
  updateProductGstPreview();
});

["pPrice", "pTaxCat", "pGstPriceType", "pGstPriceOverride"].forEach(id => {
  $(id)?.addEventListener("input", updateProductGstPreview);
  $(id)?.addEventListener("change", updateProductGstPreview);
});

const refreshProductTable = () => renderProducts(state.products, { selectedIds: selectedProdIds });
$("pSearch")?.addEventListener("input", refreshProductTable);
$("pFilterRate")?.addEventListener("change", refreshProductTable);
$("pFilterStatus")?.addEventListener("change", refreshProductTable);

$("pAdd").onclick = async () => {
  const name = $("pName").value.trim();
  if (!name) {
    toast("Enter a product name");
    return;
  }
  const opt = $("pGstRateId")?.selectedOptions?.[0];
  const gstRateId = $("pGstRateId")?.value || "";
  const gstRate = opt?.dataset?.rate !== undefined ? Number(opt.dataset.rate) : 0;

  const prodData = {
    name,
    price: num($("pPrice").value),
    cost: num($("pCost").value),
    purchasePrice: num($("pCost").value),
    stock: optNum($("pStock").value),
    min: optNum($("pMin").value),
    sku: ($("pSku")?.value || "").trim().toUpperCase(),
    unit: $("pUnit")?.value || "PCS",
    hsnCode: ($("pHsn")?.value || "").trim(),
    gstRateId,
    gstRate,
    taxCategory: $("pTaxCat")?.value || "",
    gstPriceType: $("pGstPriceType")?.value || "",
    gstSellingPriceOverride: optNum($("pGstPriceOverride")?.value)
  };

  try {
    $("pAdd").disabled = true;
    await state.saveProduct(prodData, editProdId);
    pForm(null);
    refreshProductTable();
    toast("Product saved");
  } catch (err) {
    toast(err.message || "Could not save product");
  } finally {
    $("pAdd").disabled = false;
  }
};

$("pList").addEventListener("change", e => {
  if (e.target.id === "pSelectAll") {
    const chks = [...$("pList").querySelectorAll(".p-chk")];
    chks.forEach(c => {
      c.checked = e.target.checked;
      if (e.target.checked) selectedProdIds.add(c.dataset.pid);
      else selectedProdIds.delete(c.dataset.pid);
    });
    updateBulkBar();
    return;
  }
  const chk = e.target.closest(".p-chk");
  if (chk) {
    if (chk.checked) selectedProdIds.add(chk.dataset.pid);
    else selectedProdIds.delete(chk.dataset.pid);
    updateBulkBar();
  }
});

$("pBulkPreviewBtn")?.addEventListener("click", () => {
  const box = $("pBulkPreviewBox");
  const rateOpt = $("pBulkRateId")?.selectedOptions?.[0];
  if (!rateOpt || !$("pBulkRateId").value) {
    toast("Select a GST rate preset first");
    return;
  }
  const names = state.products.filter(p => selectedProdIds.has(p.id)).map(p => esc(p.name));
  const priceType = $("pBulkPriceType")?.value || "exclusive";
  const hsn = ($("pBulkHsn")?.value || "").trim();
  box.hidden = false;
  box.innerHTML = `<b>Preview (${names.length} selected):</b> Will apply <b>${esc(rateOpt.textContent)}</b> (${priceType}${hsn ? `, HSN ${esc(hsn)}` : ""}) to: ${names.join(", ")}`;
});

$("pBulkApplyBtn")?.addEventListener("click", async () => {
  const gstRateId = $("pBulkRateId")?.value;
  if (!gstRateId) {
    toast("Select a GST rate preset first");
    return;
  }
  const productIds = [...selectedProdIds];
  if (!productIds.length) {
    toast("Select at least one product");
    return;
  }
  try {
    $("pBulkApplyBtn").disabled = true;
    await state.bulkUpdateProductsGst({
      productIds,
      gstRateId,
      gstPriceType: $("pBulkPriceType")?.value || "exclusive",
      hsnCode: ($("pBulkHsn")?.value || "").trim() || undefined
    });
    selectedProdIds.clear();
    updateBulkBar();
    refreshProductTable();
    toast(`Updated GST config for ${productIds.length} product(s)`);
  } catch (err) {
    toast(err.message || "Bulk GST update failed");
  } finally {
    $("pBulkApplyBtn").disabled = false;
  }
});

$("pList").addEventListener("click", async e => {
  const ed = e.target.closest("[data-pe]");
  const dl = e.target.closest("[data-pd]");
  if (ed) pForm(state.products.find(p => p.id === ed.dataset.pe));
  if (dl && confirm("Delete this product?")) {
    selectedProdIds.delete(dl.dataset.pd);
    updateBulkBar();
    await state.deleteProduct(dl.dataset.pd);
  }
});

$("quick").addEventListener("click", e => {
  if (e.target.closest("[data-open]")) {
    $("prodBtn").click();
    return;
  }
  const c = e.target.closest("[data-p]");
  if (!c) return;
  const p = state.products.find(x => x.id === c.dataset.p);
  if (!p) return;

  let tr = [...document.querySelectorAll("#rows tr")].find(r => pk(r.querySelector(".name").value) === pk(p.name));
  if (tr) {
    const q = tr.querySelector(".qty");
    q.value = (num(q.value) || 0) + 1;
  } else {
    tr = document.querySelector("#rows tr.empty") || addRow(false);
    tr.querySelector(".name").value = p.name;
    tr.querySelector(".qty").value = 1;
    tr.querySelector(".rate").value = p.price;
  }
  tr.classList.remove("added");
  void tr.offsetWidth;
  tr.classList.add("added");
  state.setDirty(true);
  calc();

  const need = num(tr.querySelector(".qty").value);
  if (p.stock != null && need > p.stock) {
    toast(`Only ${p.stock} of ${p.name} in stock`);
  }
});

// Shop details settings modal
const shopFields = {
  sName: "name",
  sCode: "code",
  sTag: "tagline",
  sAddr: "address",
  sPhone: "phone",
  sEmail: "email",
  sGst: "gstin",
  sUpi: "upi",
  sBrand: "brand",
  sNotes: "notes",
  sThanks: "thanks"
};

$("setBtn").onclick = () => {
  Object.entries(shopFields).forEach(([id, k]) => ($(id).value = state.shop[k] || ""));
  tmpLogo = state.shop.logo;
  setLogo($("sLogoPrev"), tmpLogo);
  switchDlgTab("store");
  $("dlg").showModal();
};

$("sCancel").onclick = () => $("dlg").close();
$("sLogoDel").onclick = () => {
  tmpLogo = "";
  setLogo($("sLogoPrev"), "");
};

$("sLogoFile").onchange = e => {
  const f = e.target.files[0];
  if (!f) return;
  const img = new Image();
  img.onload = () => {
    const s = Math.min(1, 300 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = img.width * s;
    c.height = img.height * s;
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    tmpLogo = c.toDataURL("image/png");
    setLogo($("sLogoPrev"), tmpLogo);
  };
  img.src = URL.createObjectURL(f);
};

$("sSave").onclick = async () => {
  const updated = {};
  Object.entries(shopFields).forEach(([id, k]) => (updated[k] = $(id).value.trim()));
  updated.code = (updated.code || "INV").toUpperCase().replace(/[^A-Z0-9]/g, "");
  updated.logo = tmpLogo;
  await state.setShop(updated);
  if (!state.editing) $("billNo").textContent = nextBillNo(state.shop.code, state.counter);
  $("dlg").close();
  toast("Shop details saved");
};

// Swatches for Brand Color
$("swatches").innerHTML = ["#ff4d2e", "#7b4dff", "#12a06b", "#0a8fb5", "#e0268f", "#f59e0b", "#1d4ed8"]
  .map(c => `<button type="button" class="sw" data-c="${c}" style="background:${c}" title="${c}"></button>`)
  .join("");

$("swatches").addEventListener("click", e => {
  const b = e.target.closest("[data-c]");
  if (b) {
    $("sBrand").value = b.dataset.c;
    state.shop.brand = b.dataset.c;
    applyShop(state.shop);
  }
});
$("sBrand").addEventListener("input", e => {
  state.shop.brand = e.target.value;
  applyShop(state.shop);
});
$("dlg").addEventListener("close", () => applyShop(state.shop));

// Backup and Restore
$("bkBtn").onclick = () => exportBackupJSON(state.shop, state.bills, state.counter);
$("csvBtn").onclick = () => exportBillsCSV(state.bills, billPaid, billDue);
$("rsBtn").onclick = () => $("rsFile").click();

$("rsFile").onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const d = await parseBackupFile(f);
    state.restoreBackup(d);
    toast("Restored " + d.bills.length + " bills");
  } catch (err) {
    toast("This is not a valid backup file");
  }
  e.target.value = "";
};

// Share WhatsApp & PNG
$("shareBtn").onclick = async () => {
  if (!await save(true)) return;
  if (!window.html2canvas) {
    toast("Share করতে প্রথমবার ইন্টারনেট লাগবে");
    return;
  }
  const root = document.documentElement;
  const dark = root.classList.contains("dark");
  root.classList.remove("dark");
  document.body.classList.add("cap");

  try {
    const canvas = await html2canvas($("paper"), { scale: 2, backgroundColor: "#fff", useCORS: true });
    const blob = await new Promise(res => canvas.toBlob(res, "image/png"));
    const no = $("billNo").textContent;
    const b = state.bills.find(x => x.billNo === no);
    const due = b ? billDue(b) : 0;
    const text = `${state.shop.name} • Bill ${no} • Total ${rupee(b ? b.total : 0)}${
      due > 0.004 ? " • Due " + rupee(due) : " • Paid ✓"
    }`;
    const file = new File([blob], no + ".png", { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], text, title: no });
    } else {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = no + ".png";
      document.body.appendChild(a);
      a.click();
      a.remove();
      const d = $("cPhone").value.replace(/\D/g, "");
      window.open(`https://wa.me/${d.length >= 10 ? "91" + d.slice(-10) : ""}?text=${encodeURIComponent(text)}`, "_blank");
      toast("ছবি সেভ হয়েছে — WhatsApp-এ অ্যাটাচ করুন");
    }
  } catch (e) {
    if (e.name !== "AbortError") toast("Share করা গেল না");
  } finally {
    document.body.classList.remove("cap");
    if (dark) root.classList.add("dark");
  }
};

// Speech Recognition (Voice)
if (!SR) {
  $("micBtn").hidden = $("micLang").hidden = true;
} else {
  $("micLang").onclick = () => {
    state.setVLang(state.vLang === "bn-IN" ? "en-IN" : "bn-IN");
    $("micLang").textContent = state.vLang === "bn-IN" ? "বাংলা" : "English";
  };
  $("micBtn").onclick = () => {
    if (rec) {
      rec.stop();
      return;
    }
    rec = new SR();
    rec.lang = state.vLang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onstart = () => {
      $("micBtn").classList.add("on");
      toast("বলুন… যেমন: ব্রেক প্যাড ২ পিস ৫০০ টাকা");
    };
    rec.onresult = e => voiceFill(e.results[0][0].transcript);
    rec.onerror = e => toast(e.error === "not-allowed" ? "মাইক্রোফোনের অনুমতি দিন" : "শুনতে পাইনি, আবার চেষ্টা করুন");
    rec.onend = () => {
      $("micBtn").classList.remove("on");
      rec = null;
    };
    rec.start();
  };
}

// Guided Tour
$("tNext").onclick = () => tourNext(() => state.setToured(true));
$("tSkip").onclick = () => tourEnd(() => state.setToured(true));
$("tourBtn").onclick = () => openHelpGuide(tab => setTab(tab));
window.addEventListener("resize", () => {
  if (!tour.hidden) tourShow();
});

// Sound synthesizer effects on click
document.addEventListener(
  "click",
  e => {
    if (!state.soundOn) return;
    for (const [s, n] of SFX_MAP) {
      if (e.target.closest(s)) {
        SFX[n]();
        return;
      }
    }
  },
  true
);

// Ripple effect on buttons
document.addEventListener("pointerdown", e => {
  const b = e.target.closest(".btn,.ptype button,.filters button,.addrow button,.dseg button,.vtabs button");
  if (!b || reduced) return;
  const r = b.getBoundingClientRect();
  const s = Math.max(r.width, r.height);
  const sp = document.createElement("span");
  sp.className = "rip";
  sp.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
  b.appendChild(sp);
  setTimeout(() => sp.remove(), 650);
});

// 3D Card tilt
document.addEventListener("pointermove", e => {
  if (reduced || e.pointerType === "touch") return;
  const c = e.target.closest(".stat,.ccard,.dcard,.qc");
  if (!c) return;
  const r = c.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width - 0.5;
  const y = (e.clientY - r.top) / r.height - 0.5;
  c.style.transform = `perspective(700px) rotateX(${(-y * 7).toFixed(1)}deg) rotateY(${(x * 9).toFixed(1)}deg) translateY(-3px)`;
});

document.addEventListener("pointerout", e => {
  const c = e.target.closest(".stat,.ccard,.dcard,.qc");
  if (c && !c.contains(e.relatedTarget)) c.style.transform = "";
});

// ==========================================
// Authentication & Application Gatekeeper
// ==========================================
let appInitialized = false;

function showLoginScreen(errorMessage = "") {
  const authLoader = $("authLoader");
  const authScreen = $("authScreen");
  const appContainer = $("appContainer");
  const userBadge = $("userBadge");
  const authErr = $("authError");
  const authPass = $("authPassword");
  const authUser = $("authUsername");

  if (authLoader) authLoader.hidden = true;
  if (authScreen) authScreen.hidden = false;
  if (appContainer) appContainer.hidden = true;
  if (userBadge) userBadge.hidden = true;

  if (authErr) {
    if (errorMessage) {
      authErr.textContent = errorMessage;
      authErr.hidden = false;
    } else {
      authErr.hidden = true;
      authErr.textContent = "";
    }
  }

  if (authPass) authPass.value = "";
  if (authUser) authUser.focus();
}

function showAppWorkspace(user) {
  const authLoader = $("authLoader");
  const authScreen = $("authScreen");
  const appContainer = $("appContainer");
  const userBadge = $("userBadge");
  const userName = $("userName");

  if (authLoader) authLoader.hidden = true;
  if (authScreen) authScreen.hidden = true;
  if (appContainer) appContainer.hidden = false;
  if (userBadge) {
    userBadge.hidden = false;
    if (userName && user?.username) {
      userName.textContent = user.username + (user.role ? ` (${user.role})` : "");
    }
  }
}

async function initializeBillingApp() {
  if (appInitialized) return;
  appInitialized = true;

  await state.init();
  state.setDarkMode(state.darkMode);
  state.setSound(state.soundOn);
  applyShop(state.shop);
  renderQuick(state.products, state.bills);
  renderProducts(state.products);
  await state.newBill();
  initGstConfigUI(setTab);
  initGstCalculatorUI();
  initPartiesUI();
  initGstBillingUI();
  initGstReportsUI();
  renderGstWorkspaceSummary();
  const initialHash = window.location.hash;
  setTab(
    initialHash === "#/gst"
      ? "gst"
      : initialHash === "#/gst-calculator"
        ? "calc"
        : initialHash === "#/parties"
          ? "parties"
          : initialHash === "#/reports"
            ? "reports"
            : initialHash === "#/saved"
              ? "view"
              : "bill"
  );
  initNavbarScroll();

  try {
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persist();
    }
  } catch (e) {}

  if (!state.toured) {
    setTimeout(() => tourStart(tab => setTab(tab)), 900);
  }
}

function setupAuthUI() {
  const authForm = $("authForm");
  const authUser = $("authUsername");
  const authPass = $("authPassword");
  const authToggle = $("authTogglePass");
  const authErr = $("authError");
  const authSubmit = $("authSubmit");
  const authBtnText = $("authBtnText");
  const logoutBtn = $("logoutBtn");

  if (authToggle && authPass) {
    authToggle.onclick = () => {
      const isPass = authPass.type === "password";
      authPass.type = isPass ? "text" : "password";
      authToggle.textContent = isPass ? "🙈" : "👁️";
    };
  }

  if (authForm) {
    authForm.onsubmit = async e => {
      e.preventDefault();
      if (authErr) {
        authErr.hidden = true;
        authErr.textContent = "";
      }

      const username = authUser?.value.trim() || "";
      const password = authPass?.value || "";

      if (!username || !password) {
        if (authErr) {
          authErr.textContent = "Please enter both username and password.";
          authErr.hidden = false;
        }
        return;
      }

      if (authSubmit) authSubmit.disabled = true;
      if (authBtnText) authBtnText.textContent = "Signing In...";

      try {
        const user = await auth.login(username, password);
        if (authPass) authPass.value = "";
        showAppWorkspace(user);
        await initializeBillingApp();
        toast("Welcome, " + user.username + "!");
      } catch (err) {
        if (authErr) {
          authErr.textContent = err.message || "Invalid username or password.";
          authErr.hidden = false;
        }
        if (authPass) {
          authPass.value = "";
          authPass.focus();
        }
      } finally {
        if (authSubmit) authSubmit.disabled = false;
        if (authBtnText) authBtnText.textContent = "Sign In";
      }
    };
  }

  if (logoutBtn) {
    logoutBtn.onclick = async () => {
      try {
        await auth.logout();
      } catch (err) {
        console.error("Logout error:", err);
      } finally {
        appInitialized = false;
        showLoginScreen();
        toast("Signed out successfully");
      }
    };
  }

  window.addEventListener("drift:unauthorized", () => {
    appInitialized = false;
    showLoginScreen("Your session has expired. Please sign in again.");
    toast("Session expired. Please sign in.");
  });
}

// ==========================================
// Initial Boot Sequence
// ==========================================
async function boot() {
  setupAuthUI();

  // Validate authentication status before fetching any billing or product data
  try {
    const user = await auth.checkAuth();
    if (user) {
      showAppWorkspace(user);
      await initializeBillingApp();
    } else {
      showLoginScreen();
    }
  } catch (err) {
    showLoginScreen();
  }
}

boot();
